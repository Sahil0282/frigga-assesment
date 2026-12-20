import { Check } from '../checks/check.model.js';
import { Incident } from './incident.model.js';

async function openIncident(monitor, transition, result) {
  // the outage began at the first failure of the current streak, not when the threshold was hit
  const streak = await Check.find({ monitor: monitor._id, ok: false })
    .sort({ checkedAt: -1 })
    .limit(transition.consecutiveFailures)
    .select('checkedAt error');
  const first = streak.at(-1);

  try {
    return await Incident.create({
      monitor: monitor._id,
      owner: monitor.owner,
      startedAt: first?.checkedAt ?? result.checkedAt,
      cause: first?.error ?? result.error,
      lastError: result.error,
      failedChecks: transition.consecutiveFailures,
    });
  } catch (err) {
    // an open incident already exists (unique partial index): count this failure on it instead
    if (err?.code === 11000) return recordFailure(monitor, result);
    throw err;
  }
}

function recordFailure(monitor, result) {
  return Incident.findOneAndUpdate(
    { monitor: monitor._id, isOpen: true },
    { $inc: { failedChecks: 1 }, $set: { lastError: result.error } },
    { returnDocument: 'after' },
  );
}

export async function resolveOpenIncident(monitorId, resolvedAt, resolution) {
  const incident = await Incident.findOne({ monitor: monitorId, isOpen: true });
  if (!incident) return null;
  incident.set({
    isOpen: false,
    resolvedAt,
    durationMs: Math.max(0, resolvedAt - incident.startedAt),
    resolution,
  });
  return incident.save();
}

/** Applies the incident part of a state transition (see incident.logic.js). */
export function applyTransition(monitor, transition, result) {
  switch (transition.incident) {
    case 'open':
      return openIncident(monitor, transition, result);
    case 'update':
      return recordFailure(monitor, result);
    case 'resolve':
      return resolveOpenIncident(monitor._id, result.checkedAt, 'recovered');
    default:
      return null;
  }
}

export async function listIncidents(ownerId, { status, monitor, limit }) {
  const filter = { owner: ownerId };
  if (status === 'open') filter.isOpen = true;
  if (status === 'resolved') filter.isOpen = false;
  if (monitor) filter.monitor = monitor;

  const incidents = await Incident.find(filter)
    .sort({ startedAt: -1 })
    .limit(limit)
    .populate('monitor', 'name url');

  return incidents.map((incident) => {
    const json = incident.toJSON();
    // populated monitor may be null if it was deleted between queries
    json.monitor = incident.monitor
      ? {
          id: incident.monitor._id.toString(),
          name: incident.monitor.name,
          url: incident.monitor.url,
        }
      : null;
    return json;
  });
}
