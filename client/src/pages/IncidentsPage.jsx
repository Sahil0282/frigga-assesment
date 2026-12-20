import { useState } from 'react';
import { SegmentedControl } from '../components/ui/SegmentedControl.jsx';
import { EmptyState, ErrorState, Spinner } from '../components/ui/States.jsx';
import { IncidentList } from '../components/incidents/IncidentList.jsx';
import { useIncidents } from '../hooks/queries.js';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Ongoing' },
  { value: 'resolved', label: 'Resolved' },
];

/** Every incident across the user's monitors, filterable by status. */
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
        <SegmentedControl
          options={FILTERS}
          value={status}
          onChange={setStatus}
          label="Filter incidents"
          size="md"
        />
      </div>
      {content}
    </>
  );
}
