import mongoose from 'mongoose';
import { Monitor } from '../src/modules/monitors/monitor.model.js';

/** Inserts a monitor directly (skipping API validation), e.g. pointing at a local test server. */
export function createMonitorDoc(overrides = {}) {
  return Monitor.create({
    owner: new mongoose.Types.ObjectId(),
    name: 'Test monitor',
    url: 'https://example.com',
    intervalSec: 60,
    timeoutMs: 2000,
    nextCheckAt: new Date(Date.now() - 1000),
    ...overrides,
  });
}
