import { afterEach, describe, expect, it } from 'vitest';
import {
  CHECK_ERRORS,
  classifyError,
  httpClient,
  isExpectedStatus,
  runCheck,
} from '../../src/modules/checks/checker.js';

const realFetch = httpClient.fetch;
afterEach(() => {
  httpClient.fetch = realFetch;
});

const monitor = {
  url: 'https://example.com',
  method: 'GET',
  timeoutMs: 1000,
  expectedStatus: { min: 200, max: 399 },
};

const networkError = (code) => Object.assign(new TypeError('fetch failed'), { cause: { code } });

describe('classifyError', () => {
  it.each([
    [Object.assign(new Error('t'), { name: 'TimeoutError' }), CHECK_ERRORS.TIMEOUT],
    [networkError('ENOTFOUND'), CHECK_ERRORS.DNS_FAILURE],
    [networkError('ECONNREFUSED'), CHECK_ERRORS.CONNECTION_REFUSED],
    [networkError('ECONNRESET'), CHECK_ERRORS.CONNECTION_RESET],
    [networkError('CERT_HAS_EXPIRED'), CHECK_ERRORS.TLS_ERROR],
    [networkError('UNABLE_TO_VERIFY_LEAF_SIGNATURE'), CHECK_ERRORS.TLS_ERROR],
    [new Error('something odd'), CHECK_ERRORS.NETWORK_ERROR],
  ])('maps %o to %s', (err, expected) => {
    expect(classifyError(err)).toBe(expected);
  });
});

describe('isExpectedStatus', () => {
  it('is inclusive on both ends', () => {
    const range = { min: 200, max: 299 };
    expect(isExpectedStatus(200, range)).toBe(true);
    expect(isExpectedStatus(299, range)).toBe(true);
    expect(isExpectedStatus(301, range)).toBe(false);
    expect(isExpectedStatus(199, range)).toBe(false);
  });
});

describe('runCheck', () => {
  it('reports a healthy response with its timing', async () => {
    httpClient.fetch = async () => new Response('ok', { status: 200 });
    const result = await runCheck(monitor);
    expect(result).toMatchObject({ ok: true, statusCode: 200, error: null });
    expect(result.responseMs).toBeGreaterThanOrEqual(0);
    expect(result.checkedAt).toBeInstanceOf(Date);
  });

  it('flags an unexpected status code', async () => {
    httpClient.fetch = async () => new Response('boom', { status: 500 });
    const result = await runCheck(monitor);
    expect(result).toMatchObject({ ok: false, statusCode: 500, error: 'UNEXPECTED_STATUS' });
  });

  it('does not follow redirects and sends a timeout signal', async () => {
    let options;
    httpClient.fetch = async (_url, opts) => {
      options = opts;
      return new Response(null, { status: 301 });
    };
    const result = await runCheck(monitor);
    expect(options.redirect).toBe('manual');
    expect(options.signal).toBeInstanceOf(AbortSignal);
    expect(result).toMatchObject({ ok: true, statusCode: 301 });
  });

  it('turns network errors into a failed result instead of throwing', async () => {
    httpClient.fetch = async () => {
      throw networkError('ECONNREFUSED');
    };
    await expect(runCheck(monitor)).resolves.toMatchObject({
      ok: false,
      statusCode: null,
      responseMs: null,
      error: 'CONNECTION_REFUSED',
    });
  });

  it('refuses to connect when the target now resolves to a private address', async () => {
    let called = false;
    httpClient.fetch = async () => {
      called = true;
      return new Response('secret');
    };
    const result = await runCheck({ ...monitor, url: 'http://metadata.internal.test/' });
    expect(called).toBe(false);
    expect(result).toMatchObject({ ok: false, error: 'PRIVATE_ADDRESS' });
  });
});
