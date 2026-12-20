import { describeError, formatMs } from '../../utils/format.js';

/** Shows the outcome of a manual "Check now". */
export function CheckResultBanner({ check }) {
  if (!check) return null;
  return (
    <p
      role="status"
      className={`rounded-lg px-4 py-2.5 text-sm ${check.ok ? 'bg-up-soft text-up' : 'bg-down-soft text-down'}`}
    >
      {check.ok
        ? `Check passed: HTTP ${check.statusCode} in ${formatMs(check.responseMs)}.`
        : `Check failed: ${describeError(check.error, check.statusCode)}.`}
    </p>
  );
}
