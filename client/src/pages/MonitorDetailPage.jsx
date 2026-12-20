import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Section } from '../components/ui/Section.jsx';
import { ErrorState, Spinner } from '../components/ui/States.jsx';
import { ChecksTable } from '../components/monitors/ChecksTable.jsx';
import { CheckResultBanner } from '../components/monitors/CheckResultBanner.jsx';
import { DeleteMonitorDialog } from '../components/monitors/DeleteMonitorDialog.jsx';
import { MonitorFormModal } from '../components/monitors/MonitorFormModal.jsx';
import { MonitorHeader } from '../components/monitors/MonitorHeader.jsx';
import { MonitorIncidents } from '../components/monitors/MonitorIncidents.jsx';
import { StatsOverview } from '../components/monitors/StatsOverview.jsx';
import { useCheckNow, useDeleteMonitor, useMonitor, usePauseMonitor } from '../hooks/queries.js';
import { NotFoundPage } from './NotFoundPage.jsx';

/**
 * One monitor: header and actions, stats for a chosen range, recent checks and incidents.
 * This page only loads the monitor and wires actions; each section fetches its own data.
 */
export function MonitorDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const monitorQuery = useMonitor(id);
  const checkNow = useCheckNow(id);
  const pause = usePauseMonitor(id);
  const remove = useDeleteMonitor();

  if (monitorQuery.isPending) return <Spinner label="Loading monitor" />;
  if ([400, 404].includes(monitorQuery.error?.status)) return <NotFoundPage />;
  if (monitorQuery.isError)
    return <ErrorState error={monitorQuery.error} onRetry={monitorQuery.refetch} />;

  const monitor = monitorQuery.data;
  const actionError = checkNow.error ?? pause.error ?? remove.error;

  return (
    <div className="space-y-6">
      <MonitorHeader
        monitor={monitor}
        onCheckNow={() => checkNow.mutate()}
        checking={checkNow.isPending}
        onTogglePause={() => pause.mutate(!monitor.isPaused)}
        pausing={pause.isPending}
        onEdit={() => setEditing(true)}
        onDelete={() => setConfirmingDelete(true)}
      />

      {actionError && (
        <p role="alert" className="rounded-lg bg-down-soft px-4 py-2.5 text-sm text-down">
          {actionError.message}
        </p>
      )}
      <CheckResultBanner check={checkNow.data?.check} />

      <StatsOverview monitorId={id} />

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <Section title="Recent checks" flush>
            <ChecksTable monitorId={id} />
          </Section>
        </div>
        <div className="lg:col-span-2">
          <MonitorIncidents monitorId={id} />
        </div>
      </div>

      <MonitorFormModal open={editing} onClose={() => setEditing(false)} monitor={monitor} />
      <DeleteMonitorDialog
        open={confirmingDelete}
        monitorName={monitor.name}
        deleting={remove.isPending}
        onCancel={() => setConfirmingDelete(false)}
        onConfirm={() => remove.mutate(id, { onSuccess: () => navigate('/', { replace: true }) })}
      />
    </div>
  );
}
