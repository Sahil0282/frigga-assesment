import { Button } from '../ui/Button.jsx';
import { Modal } from '../ui/Modal.jsx';

/** Confirmation before a monitor and its history are deleted for good. */
export function DeleteMonitorDialog({ open, monitorName, deleting, onCancel, onConfirm }) {
  return (
    <Modal open={open} onClose={onCancel} title="Delete monitor?" size="sm">
      <p className="text-sm text-muted">
        <span className="font-medium text-ink">{monitorName}</span> and all of its check history and
        incidents will be deleted. This can't be undone.
      </p>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="danger" loading={deleting} onClick={onConfirm}>
          Delete monitor
        </Button>
      </div>
    </Modal>
  );
}
