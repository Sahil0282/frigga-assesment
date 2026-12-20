import { useState } from 'react';
import { EmptyState, ErrorState, Spinner } from '../components/ui/States.jsx';
import { IncidentList } from '../components/incidents/IncidentList.jsx';
import { useIncidents } from '../hooks/queries.js';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Ongoing' },
  { key: 'resolved', label: 'Resolved' },
];

export function IncidentsPage() {
  const [status, setStatus] = useState('all');
  const incidents = useIncidents({ status, limit: 100 });

  let content;
  if (incidents.isPending) content = <Spinner label="Loading incidents" />;
  else if (incidents.isError)
    content = <ErrorState error={incidents.error} onRetry={incidents.refetch} />;
  else if (!incidents.data.length) {
    content = (
      <EmptyState
        title={status === 'open' ? 'No ongoing incidents' : 'No incidents yet'}
        description="An incident opens when a monitor fails several checks in a row, and closes when it recovers."
      />
    );
  } else content = <IncidentList incidents={incidents.data} />;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Incidents</h1>
          <p className="mt-1 text-sm text-muted">
            Every outage PulseCheck has detected, newest first.
          </p>
        </div>
        <div
          className="inline-flex rounded-lg bg-slate-200/70 p-0.5"
          role="tablist"
          aria-label="Filter incidents"
        >
          {FILTERS.map((filter) => (
            <button
              key={filter.key}
              type="button"
              role="tab"
              aria-selected={status === filter.key}
              onClick={() => setStatus(filter.key)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                status === filter.key ? 'bg-white text-ink shadow-xs' : 'text-muted hover:text-ink'
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>
      {content}
    </>
  );
}
