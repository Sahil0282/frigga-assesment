/**
 * Pure state machine for a monitor, applied after every check.
 *
 *   up / unknown ──fail──▶ degraded (failures < threshold)
 *   degraded ──fail, failures reach threshold──▶ down  + OPEN incident
 *   down ──fail──▶ down (incident stays open, counts the failure)
 *   any ──success──▶ up  (+ RESOLVE incident if it was down)
 *
 * Returns the monitor's next { status, consecutiveFailures } and what to do
 * with incidents: 'open' | 'update' | 'resolve' | null.
 */
export function decideTransition(previous, ok, failureThreshold) {
  const { status, consecutiveFailures } = previous;

  if (ok) {
    return {
      status: 'up',
      consecutiveFailures: 0,
      incident: status === 'down' ? 'resolve' : null,
    };
  }

  const failures = consecutiveFailures + 1;
  if (status === 'down') {
    return { status: 'down', consecutiveFailures: failures, incident: 'update' };
  }
  if (failures >= failureThreshold) {
    return { status: 'down', consecutiveFailures: failures, incident: 'open' };
  }
  return { status: 'degraded', consecutiveFailures: failures, incident: null };
}
