import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, request } from '../src/api/http.js';

const jsonResponse = (status, body) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

afterEach(() => vi.unstubAllGlobals());

describe('request', () => {
  it('prefixes /api, drops empty query values and sends JSON', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await request('/incidents', {
      method: 'POST',
      query: { status: 'open', monitor: '' },
      body: { a: 1 },
    });

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/incidents?status=open');
    expect(options.body).toBe('{"a":1}');
    expect(options.headers['Content-Type']).toBe('application/json');
    expect(options.credentials).toBe('same-origin');
  });

  it('returns null for 204 No Content', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(request('/monitors/1', { method: 'DELETE' })).resolves.toBeNull();
  });

  it('turns API errors into ApiError with field errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(400, {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid request',
            details: [{ path: 'url', message: 'Enter a valid http(s) URL' }],
          },
        }),
      ),
    );

    const error = await request('/monitors').catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(400);
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.fieldErrors).toEqual({ url: 'Enter a valid http(s) URL' });
  });

  it('reports an unreachable server clearly', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const error = await request('/monitors').catch((e) => e);
    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('copes with a non-JSON error body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('<html>Bad gateway</html>', { status: 502 })),
    );
    const error = await request('/monitors').catch((e) => e);
    expect(error).toMatchObject({ status: 502, code: 'UNKNOWN' });
  });
});
