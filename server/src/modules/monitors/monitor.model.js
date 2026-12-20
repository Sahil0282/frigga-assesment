import mongoose from 'mongoose';
import { cleanJSON } from '../../utils/toJSON.js';

export const MONITOR_STATUSES = ['unknown', 'up', 'degraded', 'down'];

const monitorSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    url: { type: String, required: true, trim: true },
    method: { type: String, enum: ['GET', 'HEAD'], default: 'GET' },
    intervalSec: { type: Number, required: true, min: 30, max: 3600 },
    timeoutMs: { type: Number, required: true, min: 1000, max: 30000 },
    expectedStatus: {
      min: { type: Number, default: 200 },
      max: { type: Number, default: 399 },
    },
    failureThreshold: { type: Number, default: 2, min: 1, max: 10 },
    isPaused: { type: Boolean, default: false },

    // live state, written by the scheduler
    status: { type: String, enum: MONITOR_STATUSES, default: 'unknown' },
    consecutiveFailures: { type: Number, default: 0 },
    lastCheckedAt: { type: Date, default: null },
    lastResponseMs: { type: Number, default: null },
    lastStatusCode: { type: Number, default: null },
    lastError: { type: String, default: null },

    // scheduling
    nextCheckAt: { type: Date, default: () => new Date() },
    lockedUntil: { type: Date, default: () => new Date(0) },
  },
  { timestamps: true, toJSON: cleanJSON(['lockedUntil']) },
);

// scheduler: "active monitors that are due"
monitorSchema.index({ isPaused: 1, nextCheckAt: 1 });
// dashboard: "my monitors, newest first"
monitorSchema.index({ owner: 1, createdAt: -1 });

export const Monitor = mongoose.model('Monitor', monitorSchema);
