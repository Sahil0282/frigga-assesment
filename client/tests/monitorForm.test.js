import { describe, expect, it } from 'vitest';
import {
  changedFields,
  initialValues,
  mapServerErrors,
  toPayload,
  validate,
} from '../src/components/monitors/monitorForm.js';

const valid = { ...initialValues(), name: 'API', url: 'https://api.example.com/health' };

describe('monitor form', () => {
  it('starts with the same defaults as the server', () => {
    expect(toPayload(valid)).toEqual({
      name: 'API',
      url: 'https://api.example.com/health',
      method: 'GET',
      intervalSec: 60,
      timeoutMs: 10000,
      expectedStatus: { min: 200, max: 399 },
      failureThreshold: 2,
    });
  });

  it('accepts a valid form', () => {
    expect(validate(valid)).toEqual({});
  });

  it.each([
    [{ name: '  ' }, 'name'],
    [{ url: 'https://' }, 'url'],
    [{ url: 'ftp://files.example.com' }, 'url'],
    [{ timeoutSec: '0' }, 'timeoutSec'],
    [{ intervalSec: '30', timeoutSec: '30' }, 'timeoutSec'],
    [{ statusMin: '500', statusMax: '200' }, 'statusMin'],
    [{ statusMin: '42' }, 'statusMin'],
  ])('flags %j', (override, field) => {
    expect(validate({ ...valid, ...override })).toHaveProperty(field);
  });

  it('sends only changed fields when editing', () => {
    const monitor = { ...toPayload(valid), id: 'm1' };
    const edited = toPayload({ ...initialValues(monitor), name: 'Public API', statusMax: '299' });
    expect(changedFields(monitor, edited)).toEqual({
      name: 'Public API',
      expectedStatus: { min: 200, max: 299 },
    });
  });

  it('maps server error paths onto form fields', () => {
    expect(
      mapServerErrors({ timeoutMs: 'too long', 'expectedStatus.min': 'bad', url: 'nope' }),
    ).toEqual({
      timeoutSec: 'too long',
      statusMin: 'bad',
      url: 'nope',
    });
  });
});
