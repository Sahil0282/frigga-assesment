import mongoose from 'mongoose';
import { cleanJSON } from '../../utils/toJSON.js';

const incidentSchema = new mongoose.Schema(
  {
    monitor: { type: mongoose.Schema.Types.ObjectId, ref: 'Monitor', required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isOpen: { type: Boolean, default: true },
    startedAt: { type: Date, required: true }, // first failing check of the streak
    resolvedAt: { type: Date, default: null },
    durationMs: { type: Number, default: null },
    cause: { type: String, required: true }, // error of the first failing check
    lastError: { type: String, required: true },
    failedChecks: { type: Number, default: 0 },
    resolution: { type: String, enum: ['recovered', 'monitor_changed', null], default: null },
  },
  { timestamps: true, toJSON: cleanJSON(['owner']) },
);

// The database guarantees at most one open incident per monitor, even if two checks race.
incidentSchema.index(
  { monitor: 1 },
  {
    unique: true,
    partialFilterExpression: { isOpen: true },
    name: 'one_open_incident_per_monitor',
  },
);
incidentSchema.index({ owner: 1, startedAt: -1 });
incidentSchema.index({ monitor: 1, startedAt: -1 });

export const Incident = mongoose.model('Incident', incidentSchema);
