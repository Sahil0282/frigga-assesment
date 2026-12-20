const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const DASH = '—';

export function formatMs(ms) {
  if (ms === null || ms === undefined) return DASH;
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} s`;
}

export function formatPct(pct) {
  if (pct === null || pct === undefined) return DASH;
  return `${pct === 100 ? 100 : pct.toFixed(2)}%`;
}

/** 45s · 12m 3s · 3h 4m · 2d 3h */
export function formatDuration(ms) {
  if (ms === null || ms === undefined) return DASH;
  if (ms < MINUTE) return `${Math.max(0, Math.round(ms / SECOND))}s`;
  if (ms < HOUR) {
    const s = Math.floor((ms % MINUTE) / SECOND);
    return `${Math.floor(ms / MINUTE)}m${s ? ` ${s}s` : ''}`;
  }
  if (ms < DAY) {
    const m = Math.floor((ms % HOUR) / MINUTE);
    return `${Math.floor(ms / HOUR)}h${m ? ` ${m}m` : ''}`;
  }
  const h = Math.floor((ms % DAY) / HOUR);
  return `${Math.floor(ms / DAY)}d${h ? ` ${h}h` : ''}`;
}

export function timeAgo(date, now = Date.now()) {
  if (!date) return 'never';
  const diff = now - new Date(date).getTime();
  if (diff < 5 * SECOND) return 'just now';
  return `${formatDuration(diff).split(' ')[0]} ago`;
}

export function formatDateTime(date) {
  if (!date) return DASH;
  return new Date(date).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatInterval(seconds) {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${seconds / 60} min`;
  return `${seconds / 3600} h`;
}

const ERROR_LABELS = {
  TIMEOUT: 'Timed out',
  DNS_FAILURE: 'DNS lookup failed',
  CONNECTION_REFUSED: 'Connection refused',
  CONNECTION_RESET: 'Connection reset',
  TLS_ERROR: 'TLS/SSL error',
  NETWORK_ERROR: 'Network error',
  UNEXPECTED_STATUS: 'Unexpected status',
  PRIVATE_ADDRESS: 'Blocked (private address)',
};

/** Human description of a check failure, e.g. "HTTP 503" or "Timed out". */
export function describeError(code, statusCode) {
  if (!code) return null;
  if (code === 'UNEXPECTED_STATUS' && statusCode) return `HTTP ${statusCode}`;
  return ERROR_LABELS[code] ?? code;
}

export const STATUS_META = {
  up: { label: 'Up', dot: 'bg-up', badge: 'bg-up-soft text-up' },
  degraded: { label: 'Degraded', dot: 'bg-degraded', badge: 'bg-degraded-soft text-degraded' },
  down: { label: 'Down', dot: 'bg-down', badge: 'bg-down-soft text-down' },
  unknown: { label: 'Pending', dot: 'bg-unknown', badge: 'bg-unknown-soft text-unknown' },
  paused: { label: 'Paused', dot: 'bg-slate-400', badge: 'bg-slate-100 text-slate-500' },
};

export const displayStatus = (monitor) => (monitor.isPaused ? 'paused' : monitor.status);
