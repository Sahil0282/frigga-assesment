import { performance } from 'node:perf_hooks';
import { env } from '../../config/env.js';
import { inspectTarget } from '../../utils/urlSafety.js';

export const CHECK_ERRORS = {
  TIMEOUT: 'TIMEOUT',
  DNS_FAILURE: 'DNS_FAILURE',
  CONNECTION_REFUSED: 'CONNECTION_REFUSED',
  CONNECTION_RESET: 'CONNECTION_RESET',
  TLS_ERROR: 'TLS_ERROR',
  NETWORK_ERROR: 'NETWORK_ERROR',
  UNEXPECTED_STATUS: 'UNEXPECTED_STATUS',
  PRIVATE_ADDRESS: 'PRIVATE_ADDRESS',
};

/** Indirection so tests can stub the network. */
export const httpClient = {
  fetch: (...args) => fetch(...args),
};

/** Maps a thrown fetch error to a short, stable error code. */
export function classifyError(err) {
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError') return CHECK_ERRORS.TIMEOUT;
  const code = err?.cause?.code ?? err?.code ?? '';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return CHECK_ERRORS.DNS_FAILURE;
  if (code === 'ECONNREFUSED') return CHECK_ERRORS.CONNECTION_REFUSED;
  if (code === 'ECONNRESET' || code === 'UND_ERR_SOCKET') return CHECK_ERRORS.CONNECTION_RESET;
  if (code === 'UND_ERR_CONNECT_TIMEOUT' || code === 'UND_ERR_HEADERS_TIMEOUT') {
    return CHECK_ERRORS.TIMEOUT;
  }
  if (/CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO_VERIFY/i.test(code)) return CHECK_ERRORS.TLS_ERROR;
  return CHECK_ERRORS.NETWORK_ERROR;
}

export function isExpectedStatus(statusCode, { min, max }) {
  return statusCode >= min && statusCode <= max;
}

/**
 * Performs one HTTP check. Never throws: every outcome is a result object
 * { ok, statusCode, responseMs, error, checkedAt }.
 *
 * Response time is measured until the response headers arrive. Redirects are
 * not followed (a redirect could point at an internal address), so a 3xx is
 * judged against the expected status range like any other code.
 */
export async function runCheck(monitor, { allowPrivate = env.ALLOW_PRIVATE_TARGETS } = {}) {
  const checkedAt = new Date();
  const fail = (error, extra = {}) => ({
    ok: false,
    statusCode: null,
    responseMs: null,
    error,
    checkedAt,
    ...extra,
  });

  // DNS can change after the monitor was saved, so the target is re-checked every time.
  const target = await inspectTarget(monitor.url, { allowPrivate });
  if (!target.ok) {
    return fail(
      target.code === 'PRIVATE_ADDRESS' ? CHECK_ERRORS.PRIVATE_ADDRESS : CHECK_ERRORS.DNS_FAILURE,
    );
  }

  const started = performance.now();
  try {
    const res = await httpClient.fetch(monitor.url, {
      method: monitor.method,
      redirect: 'manual',
      signal: AbortSignal.timeout(monitor.timeoutMs),
      headers: { 'user-agent': 'PulseCheck/1.0 (uptime monitor)' },
    });
    const responseMs = Math.round(performance.now() - started);
    await res.body?.cancel().catch(() => {}); // free the socket, we only need the status

    const ok = isExpectedStatus(res.status, monitor.expectedStatus);
    return {
      ok,
      statusCode: res.status,
      responseMs,
      error: ok ? null : CHECK_ERRORS.UNEXPECTED_STATUS,
      checkedAt,
    };
  } catch (err) {
    return fail(classifyError(err));
  }
}
