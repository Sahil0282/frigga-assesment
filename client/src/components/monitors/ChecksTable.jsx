import { Button } from '../ui/Button.jsx';
import { ErrorState, Spinner } from '../ui/States.jsx';
import { useChecks } from '../../hooks/queries.js';
import { describeError, formatDateTime, formatMs } from '../../utils/format.js';

export function ChecksTable({ monitorId }) {
  const checks = useChecks(monitorId);

  if (checks.isPending) return <Spinner label="Loading checks" />;
  if (checks.isError) return <ErrorState error={checks.error} onRetry={checks.refetch} />;

  const rows = checks.data.pages.flatMap((page) => page.checks);
  if (!rows.length) {
    return (
      <p className="px-5 py-10 text-center text-sm text-muted">
        No checks yet — the first one runs shortly.
      </p>
    );
  }

  return (
    <div>
      <table className="w-full text-sm">
        <thead className="border-b border-line bg-slate-50 text-left text-xs tracking-wide text-muted uppercase">
          <tr>
            <th className="px-5 py-2.5 font-medium">Result</th>
            <th className="px-5 py-2.5 font-medium">Time</th>
            <th className="px-5 py-2.5 text-right font-medium">Status</th>
            <th className="px-5 py-2.5 text-right font-medium">Response</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((check) => (
            <tr key={check.id}>
              <td className="px-5 py-2.5">
                <span
                  className={`inline-flex items-center gap-2 ${check.ok ? 'text-up' : 'text-down'}`}
                >
                  <span
                    className={`size-2 rounded-full ${check.ok ? 'bg-up' : 'bg-down'}`}
                    aria-hidden
                  />
                  {check.ok ? 'OK' : describeError(check.error, check.statusCode)}
                </span>
              </td>
              <td className="px-5 py-2.5 text-muted">{formatDateTime(check.checkedAt)}</td>
              <td className="tabular px-5 py-2.5 text-right font-mono text-xs">
                {check.statusCode ?? '—'}
              </td>
              <td className="tabular px-5 py-2.5 text-right">{formatMs(check.responseMs)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {checks.hasNextPage && (
        <div className="border-t border-line p-3 text-center">
          <Button
            variant="ghost"
            size="sm"
            loading={checks.isFetchingNextPage}
            onClick={() => checks.fetchNextPage()}
          >
            Load older checks
          </Button>
        </div>
      )}
    </div>
  );
}
