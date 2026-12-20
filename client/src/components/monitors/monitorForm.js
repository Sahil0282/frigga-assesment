/** Pure helpers for the monitor form: defaults, client-side validation, API payloads. */

export const INTERVAL_OPTIONS = [30, 60, 300, 600, 1800, 3600];

export function initialValues(monitor) {
  return {
    name: monitor?.name ?? '',
    url: monitor?.url ?? 'https://',
    method: monitor?.method ?? 'GET',
    intervalSec: String(monitor?.intervalSec ?? 60),
    timeoutSec: String((monitor?.timeoutMs ?? 10000) / 1000),
    statusMin: String(monitor?.expectedStatus?.min ?? 200),
    statusMax: String(monitor?.expectedStatus?.max ?? 399),
    failureThreshold: String(monitor?.failureThreshold ?? 2),
  };
}

/**
 * Catches obvious mistakes before a round trip. The server validates
 * everything again; its errors are shown the same way.
 */
export function validate(values) {
  const errors = {};
  if (!values.name.trim()) errors.name = 'Name is required';

  const url = values.url.trim();
  if (!URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol)) {
    errors.url = 'Enter a full http:// or https:// URL';
  }

  const timeout = Number(values.timeoutSec);
  if (!Number.isFinite(timeout) || timeout < 1 || timeout > 30) {
    errors.timeoutSec = 'Timeout must be between 1 and 30 seconds';
  } else if (timeout >= Number(values.intervalSec)) {
    errors.timeoutSec = 'Timeout must be shorter than the check interval';
  }

  const min = Number(values.statusMin);
  const max = Number(values.statusMax);
  const isCode = (n) => Number.isInteger(n) && n >= 100 && n <= 599;
  if (!isCode(min) || !isCode(max)) errors.statusMin = 'Status codes are between 100 and 599';
  else if (min > max) errors.statusMin = 'Minimum must not be above maximum';

  return errors;
}

export function toPayload(values) {
  return {
    name: values.name.trim(),
    url: values.url.trim(),
    method: values.method,
    intervalSec: Number(values.intervalSec),
    timeoutMs: Math.round(Number(values.timeoutSec) * 1000),
    expectedStatus: { min: Number(values.statusMin), max: Number(values.statusMax) },
    failureThreshold: Number(values.failureThreshold),
  };
}

/** For edits, send only what changed (PATCH semantics). */
export function changedFields(monitor, payload) {
  const changes = {};
  for (const [key, value] of Object.entries(payload)) {
    if (JSON.stringify(value) !== JSON.stringify(monitor[key])) changes[key] = value;
  }
  return changes;
}

/** Maps server field paths (timeoutMs, expectedStatus.min) to form field names. */
export function mapServerErrors(fieldErrors) {
  const map = {
    timeoutMs: 'timeoutSec',
    'expectedStatus.min': 'statusMin',
    'expectedStatus.max': 'statusMin',
    expectedStatus: 'statusMin',
  };
  return Object.fromEntries(
    Object.entries(fieldErrors).map(([path, msg]) => [map[path] ?? path, msg]),
  );
}
