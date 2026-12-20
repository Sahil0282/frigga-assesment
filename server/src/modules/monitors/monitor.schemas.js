import { z } from 'zod';

export const MONITOR_LIMIT_PER_USER = 20;

export const objectIdParams = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id'),
});

const httpUrl = z
  .string()
  .trim()
  .max(2048, 'URL is too long')
  .pipe(z.url({ protocol: /^https?$/, error: 'Enter a valid http(s) URL' }))
  .refine((value) => {
    // zod still runs refinements after a failed format check, so parse defensively
    if (!URL.canParse(value)) return true;
    const url = new URL(value);
    return !url.username && !url.password;
  }, 'URLs with embedded credentials are not allowed');

const statusCode = z.number().int().min(100).max(599);

const expectedStatus = z
  .object({ min: statusCode, max: statusCode })
  .refine((range) => range.min <= range.max, {
    message: 'Minimum status must not exceed maximum',
    path: ['min'],
  });

// Field rules shared by create and update (no defaults here, so updates stay partial).
const fields = {
  name: z.string().trim().min(1, 'Name is required').max(80, 'Name must be at most 80 characters'),
  url: httpUrl,
  method: z.enum(['GET', 'HEAD']),
  intervalSec: z.number().int().min(30, 'Interval must be at least 30 seconds').max(3600),
  timeoutMs: z.number().int().min(1000, 'Timeout must be at least 1000 ms').max(30000),
  expectedStatus,
  failureThreshold: z.number().int().min(1).max(10),
};

export function timeoutFitsInterval({ timeoutMs, intervalSec }) {
  return timeoutMs < intervalSec * 1000;
}

const timeoutIssue = {
  message: 'Timeout must be shorter than the check interval',
  path: ['timeoutMs'],
};

export const createMonitorSchema = z
  .object({
    name: fields.name,
    url: fields.url,
    method: fields.method.default('GET'),
    intervalSec: fields.intervalSec.default(60),
    timeoutMs: fields.timeoutMs.default(10000),
    expectedStatus: expectedStatus.default({ min: 200, max: 399 }),
    failureThreshold: fields.failureThreshold.default(2),
  })
  .strict()
  .refine(timeoutFitsInterval, timeoutIssue);

export const updateMonitorSchema = z
  .object(fields)
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0, 'Provide at least one field to update');
