import { describe, expect, it } from 'vitest';
import {
  describeError,
  formatDuration,
  formatMs,
  formatPct,
  timeAgo,
} from '../src/utils/format.js';

describe('formatters', () => {
  it('formats response times', () => {
    expect(formatMs(42)).toBe('42 ms');
    expect(formatMs(1534)).toBe('1.53 s');
    expect(formatMs(null)).toBe('—');
  });

  it('formats percentages', () => {
    expect(formatPct(99.5)).toBe('99.50%');
    expect(formatPct(100)).toBe('100%');
    expect(formatPct(null)).toBe('—');
  });

  it('formats durations compactly', () => {
    expect(formatDuration(45_000)).toBe('45s');
    expect(formatDuration(12 * 60_000 + 3_000)).toBe('12m 3s');
    expect(formatDuration(3 * 3600_000 + 4 * 60_000)).toBe('3h 4m');
    expect(formatDuration(2 * 86400_000 + 3 * 3600_000)).toBe('2d 3h');
  });

  it('formats relative times', () => {
    const now = Date.parse('2026-01-01T12:00:00Z');
    expect(timeAgo(null, now)).toBe('never');
    expect(timeAgo('2026-01-01T11:59:58Z', now)).toBe('just now');
    expect(timeAgo('2026-01-01T11:57:00Z', now)).toBe('3m ago');
  });

  it('describes check errors for people', () => {
    expect(describeError('UNEXPECTED_STATUS', 503)).toBe('HTTP 503');
    expect(describeError('TIMEOUT')).toBe('Timed out');
    expect(describeError(null)).toBeNull();
  });
});
