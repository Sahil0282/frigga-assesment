import { useState } from 'react';
import { Button } from '../ui/Button.jsx';
import { Field } from '../ui/Field.jsx';
import { Modal } from '../ui/Modal.jsx';
import { useCreateMonitor, useUpdateMonitor } from '../../hooks/queries.js';
import { formatInterval } from '../../utils/format.js';
import {
  INTERVAL_OPTIONS,
  changedFields,
  initialValues,
  mapServerErrors,
  toPayload,
  validate,
} from './monitorForm.js';

function MonitorForm({ monitor, onDone, onCancel }) {
  const isEdit = Boolean(monitor);
  const create = useCreateMonitor();
  const update = useUpdateMonitor(monitor?.id);
  const mutation = isEdit ? update : create;

  const [values, setValues] = useState(() => initialValues(monitor));
  const [clientErrors, setClientErrors] = useState({});
  const serverErrors = mapServerErrors(mutation.error?.fieldErrors ?? {});
  const errors = { ...serverErrors, ...clientErrors };
  const generalError =
    mutation.error && !Object.keys(serverErrors).length ? mutation.error.message : null;

  const bind = (name) => ({
    name,
    value: values[name],
    error: errors[name],
    onChange: (e) => {
      setValues((v) => ({ ...v, [name]: e.target.value }));
      setClientErrors((errs) => ({ ...errs, [name]: undefined }));
    },
  });

  const onSubmit = (e) => {
    e.preventDefault();
    const found = validate(values);
    setClientErrors(found);
    if (Object.keys(found).length) return;

    const payload = toPayload(values);
    const body = isEdit ? changedFields(monitor, payload) : payload;
    if (isEdit && !Object.keys(body).length) return onDone(monitor);
    mutation.mutate(body, { onSuccess: onDone });
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {generalError && (
        <p role="alert" className="rounded-lg bg-down-soft px-3 py-2 text-sm text-down">
          {generalError}
        </p>
      )}
      <Field label="Name" placeholder="Marketing site" autoFocus {...bind('name')} />
      <Field
        label="URL"
        type="url"
        placeholder="https://example.com/health"
        hint="Public http(s) address. Redirects are reported, not followed."
        {...bind('url')}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field as="select" label="Check every" {...bind('intervalSec')}>
          {INTERVAL_OPTIONS.map((sec) => (
            <option key={sec} value={sec}>
              {formatInterval(sec)}
            </option>
          ))}
        </Field>
        <Field as="select" label="Method" {...bind('method')}>
          <option value="GET">GET</option>
          <option value="HEAD">HEAD</option>
        </Field>
      </div>

      <details
        className="group rounded-lg border border-line px-4 py-3"
        open={Boolean(errors.timeoutSec || errors.statusMin)}
      >
        <summary className="cursor-pointer text-sm font-medium text-ink select-none">
          Advanced settings
        </summary>
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field
              label="Timeout (seconds)"
              type="number"
              min="1"
              max="30"
              step="1"
              {...bind('timeoutSec')}
            />
            <Field as="select" label="Open incident after" {...bind('failureThreshold')}>
              {[1, 2, 3, 5, 10].map((n) => (
                <option key={n} value={n}>
                  {n} failed check{n > 1 ? 's' : ''}
                </option>
              ))}
            </Field>
          </div>
          <div>
            <div className="grid grid-cols-2 gap-3">
              <Field
                label="Expected status from"
                type="number"
                {...bind('statusMin')}
                error={undefined}
              />
              <Field label="to" type="number" {...bind('statusMax')} />
            </div>
            {errors.statusMin && <p className="mt-1.5 text-sm text-down">{errors.statusMin}</p>}
          </div>
        </div>
      </details>

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={mutation.isPending}>
          {isEdit ? 'Save changes' : 'Create monitor'}
        </Button>
      </div>
    </form>
  );
}

export function MonitorFormModal({ open, onClose, monitor, onSaved }) {
  return (
    <Modal open={open} onClose={onClose} title={monitor ? 'Edit monitor' : 'New monitor'}>
      <MonitorForm
        key={monitor?.id ?? 'new'}
        monitor={monitor}
        onCancel={onClose}
        onDone={(saved) => {
          onSaved?.(saved);
          onClose();
        }}
      />
    </Modal>
  );
}
