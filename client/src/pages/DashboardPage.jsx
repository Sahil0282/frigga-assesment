import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState, ErrorState, Spinner } from '../components/ui/States.jsx';
import { MonitorFormModal } from '../components/monitors/MonitorFormModal.jsx';
import { MonitorList } from '../components/monitors/MonitorList.jsx';
import { SummaryTiles } from '../components/monitors/SummaryTiles.jsx';
import { useDashboard, useMonitors } from '../hooks/queries.js';

export function DashboardPage() {
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const monitors = useMonitors();
  const dashboard = useDashboard();

  const addButton = <Button onClick={() => setCreating(true)}>Add monitor</Button>;

  let content;
  if (monitors.isPending) content = <Spinner label="Loading monitors" />;
  else if (monitors.isError)
    content = <ErrorState error={monitors.error} onRetry={monitors.refetch} />;
  else if (!monitors.data.length) {
    content = (
      <EmptyState
        title="No monitors yet"
        description="Add the first URL you want to keep an eye on. PulseCheck will check it on a schedule and tell you when it goes down."
        action={addButton}
      />
    );
  } else {
    content = (
      <div className="space-y-6">
        {dashboard.data && <SummaryTiles summary={dashboard.data} />}
        <MonitorList monitors={monitors.data} uptime={dashboard.data?.monitorUptime24h} />
      </div>
    );
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Monitors</h1>
          <p className="mt-1 text-sm text-muted">
            Live status of everything you watch. Refreshes every 10 seconds.
          </p>
        </div>
        {monitors.data?.length > 0 && addButton}
      </div>
      {content}
      <MonitorFormModal
        open={creating}
        onClose={() => setCreating(false)}
        onSaved={(monitor) => navigate(`/monitors/${monitor.id}`)}
      />
    </>
  );
}
