import { AppError } from '../../utils/AppError.js';
import { Monitor } from '../monitors/monitor.model.js';
import { getMonitor } from '../monitors/monitor.service.js';
import { decideTransition } from '../incidents/incident.logic.js';
import { applyTransition } from '../incidents/incident.service.js';
import { Check } from './check.model.js';
import { runCheck } from './checker.js';

const LEASE_GRACE_MS = 5000;

/**
 * Atomically takes the lease on one monitor (`filter` decides which) and
 * schedules its next run, in a single findOneAndUpdate. Two workers, or a
 * scheduled run and a "check now", can never check the same monitor at once.
 */
async function claim(filter, { reschedule }) {
  const now = new Date();
  const set = {
    lockedUntil: { $add: [now, { $add: ['$timeoutMs', LEASE_GRACE_MS] }] },
  };
  if (reschedule) set.nextCheckAt = { $add: [now, { $multiply: ['$intervalSec', 1000] }] };

  return Monitor.findOneAndUpdate({ ...filter, lockedUntil: { $lte: now } }, [{ $set: set }], {
    sort: { nextCheckAt: 1 },
    returnDocument: 'after',
    updatePipeline: true,
  });
}

/** The next active monitor whose check is due, or null. */
export function claimDueMonitor() {
  return claim({ isPaused: false, nextCheckAt: { $lte: new Date() } }, { reschedule: true });
}

/**
 * Saves a check result: updates the monitor's live state and releases its
 * lease, then stores the check. Returns null if the monitor was deleted
 * while the check was running (nothing is stored then).
 */
export async function recordResult(monitor, result) {
  const transition = decideTransition(monitor, result.ok, monitor.failureThreshold);

  const updated = await Monitor.findOneAndUpdate(
    { _id: monitor._id },
    {
      $set: {
        status: transition.status,
        consecutiveFailures: transition.consecutiveFailures,
        lastCheckedAt: result.checkedAt,
        lastResponseMs: result.responseMs,
        lastStatusCode: result.statusCode,
        lastError: result.error,
        lockedUntil: new Date(0),
      },
    },
    { returnDocument: 'after' },
  );
  if (!updated) return null;

  const check = await Check.create({
    monitor: monitor._id,
    owner: monitor.owner,
    checkedAt: result.checkedAt,
    ok: result.ok,
    statusCode: result.statusCode,
    responseMs: result.responseMs,
    error: result.error,
  });

  const incident = await applyTransition(monitor, transition, result);
  return { check, monitor: updated, transition, incident };
}

/** Runs a check on a claimed monitor and records it. */
export async function checkAndRecord(monitor, options) {
  const result = await runCheck(monitor, options);
  return recordResult(monitor, result);
}

/** "Check now" from the API: same code path as the scheduler. */
export async function checkNow(ownerId, monitorId) {
  await getMonitor(ownerId, monitorId); // 404 if missing or not yours
  const claimed = await claim({ _id: monitorId, owner: ownerId }, { reschedule: true });
  if (!claimed) {
    throw AppError.conflict('A check for this monitor is already running', 'CHECK_IN_PROGRESS');
  }
  const recorded = await checkAndRecord(claimed);
  if (!recorded) throw AppError.notFound('Monitor not found', 'MONITOR_NOT_FOUND');
  return recorded;
}

export async function listChecks(ownerId, monitorId, { limit, before }) {
  await getMonitor(ownerId, monitorId);
  const filter = { monitor: monitorId };
  if (before) filter.checkedAt = { $lt: before };
  const checks = await Check.find(filter)
    .sort({ checkedAt: -1 })
    .limit(limit + 1);
  const hasMore = checks.length > limit;
  return { checks: checks.slice(0, limit), hasMore };
}
