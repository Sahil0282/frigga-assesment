const silent = process.env.NODE_ENV === 'test';

function write(level, args) {
  if (silent) return;
  const stamp = new Date().toISOString();
  const out = level === 'error' || level === 'warn' ? console.error : console.log;
  out(`[${stamp}] ${level.toUpperCase()}`, ...args);
}

export const logger = {
  info: (...args) => write('info', args),
  warn: (...args) => write('warn', args),
  error: (...args) => write('error', args),
};
