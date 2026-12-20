import { Section } from '../ui/Section.jsx';
import { ErrorState, Spinner } from '../ui/States.jsx';
import { IncidentList } from '../incidents/IncidentList.jsx';
import { useIncidents } from '../../hooks/queries.js';

/** The latest incidents of one monitor. */
export function MonitorIncidents({ monitorId }) {
  const incidents = useIncidents({ monitor: monitorId, limit: 10 });

  let body;
  if (incidents.isPending) body = <Spinner label="Loading incidents" />;
  else if (incidents.isError) {
    body = (
      <div className="p-5">
        <ErrorState error={incidents.error} onRetry={incidents.refetch} />
      </div>
    );
  } else if (!incidents.data.length) {
    body = <p className="px-5 py-10 text-center text-sm text-muted">No incidents. Nice.</p>;
  } else {
    body = (
      <div className="[&>ul]:rounded-none [&>ul]:border-0">
        <IncidentList incidents={incidents.data} showMonitor={false} />
      </div>
    );
  }

  return (
    <Section title="Incidents" flush>
      {body}
    </Section>
  );
}
