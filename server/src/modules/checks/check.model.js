import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import { cleanJSON } from '../../utils/toJSON.js';

const checkSchema = new mongoose.Schema(
  {
    monitor: { type: mongoose.Schema.Types.ObjectId, ref: 'Monitor', required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    checkedAt: { type: Date, required: true },
    ok: { type: Boolean, required: true },
    statusCode: { type: Number, default: null },
    responseMs: { type: Number, default: null },
    error: { type: String, default: null },
  },
  { versionKey: false, toJSON: cleanJSON(['owner']) },
);

// history and stats for one monitor, newest first
checkSchema.index({ monitor: 1, checkedAt: -1 });
// dashboard-wide stats per user
checkSchema.index({ owner: 1, checkedAt: -1 });
// MongoDB deletes old checks by itself, so storage stays bounded
checkSchema.index({ checkedAt: 1 }, { expireAfterSeconds: env.CHECK_RETENTION_DAYS * 24 * 3600 });

export const Check = mongoose.model('Check', checkSchema);
