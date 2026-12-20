import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { inspectTarget } from '../../utils/urlSafety.js';
import { Monitor } from './monitor.model.js';
import { Check } from '../checks/check.model.js';
import { Incident } from '../incidents/incident.model.js';
import { resolveOpenIncident } from '../incidents/incident.service.js';
import { MONITOR_LIMIT_PER_USER, timeoutFitsInterval } from './monitor.schemas.js';

async function assertSafeTarget(url) {
  const result = await inspectTarget(url, { allowPrivate: env.ALLOW_PRIVATE_TARGETS });
  if (!result.ok) {
    const code = result.code === 'PRIVATE_ADDRESS' ? 'UNSAFE_URL' : 'UNREACHABLE_URL';
    throw AppError.badRequest(result.message, [{ path: 'url', message: result.message }], code);
  }
}

export function listMonitors(ownerId) {
  return Monitor.find({ owner: ownerId }).sort({ createdAt: -1 });
}

/** Ownership is part of the query: someone else's monitor is simply "not found". */
export async function getMonitor(ownerId, id) {
  const monitor = await Monitor.findOne({ _id: id, owner: ownerId });
  if (!monitor) throw AppError.notFound('Monitor not found', 'MONITOR_NOT_FOUND');
  return monitor;
}

export async function createMonitor(ownerId, data) {
  const count = await Monitor.countDocuments({ owner: ownerId });
  if (count >= MONITOR_LIMIT_PER_USER) {
    throw AppError.conflict(
      `You can have at most ${MONITOR_LIMIT_PER_USER} monitors`,
      'MONITOR_LIMIT_REACHED',
    );
  }
  await assertSafeTarget(data.url);
  return Monitor.create({ ...data, owner: ownerId, nextCheckAt: new Date() });
}

export async function updateMonitor(ownerId, id, changes) {
  const monitor = await getMonitor(ownerId, id);

  const merged = {
    timeoutMs: changes.timeoutMs ?? monitor.timeoutMs,
    intervalSec: changes.intervalSec ?? monitor.intervalSec,
  };
  if (!timeoutFitsInterval(merged)) {
    const message = 'Timeout must be shorter than the check interval';
    throw AppError.badRequest(
      'Invalid request',
      [{ path: 'timeoutMs', message }],
      'VALIDATION_ERROR',
    );
  }

  const targetChanged = ['url', 'method', 'expectedStatus'].some((key) => key in changes);
  if (changes.url && changes.url !== monitor.url) await assertSafeTarget(changes.url);

  monitor.set(changes);
  if (targetChanged) {
    // what we check changed, so old state no longer describes it
    monitor.set({ status: 'unknown', consecutiveFailures: 0, nextCheckAt: new Date() });
    await resolveOpenIncident(monitor._id, new Date(), 'monitor_changed');
  }
  return monitor.save();
}

export async function deleteMonitor(ownerId, id) {
  const monitor = await getMonitor(ownerId, id);
  await monitor.deleteOne();
  await Promise.all([
    Check.deleteMany({ monitor: monitor._id }),
    Incident.deleteMany({ monitor: monitor._id }),
  ]);
  return monitor;
}

export async function setPaused(ownerId, id, isPaused) {
  const monitor = await getMonitor(ownerId, id);
  monitor.isPaused = isPaused;
  if (!isPaused) monitor.nextCheckAt = new Date();
  return monitor.save();
}
