#!/usr/bin/env node
/**
 * Creates a demo account with a few monitors so the app has something to show.
 *
 *   npm run seed            (uses MONGO_URI from server/.env)
 *
 * Demo login: demo@pulsecheck.dev / demo-pass-123   (local test data only)
 * The "Flaky local" monitor needs `npm run target` running and ALLOW_PRIVATE_TARGETS=true.
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { User } from '../server/src/modules/users/user.model.js';
import { Monitor } from '../server/src/modules/monitors/monitor.model.js';

const DEMO = { name: 'Demo', email: 'demo@pulsecheck.dev', password: 'demo-pass-123' };

const MONITORS = [
  { name: 'Example', url: 'https://example.com', intervalSec: 60, timeoutMs: 10000 },
  { name: 'GitHub API', url: 'https://api.github.com', intervalSec: 300, timeoutMs: 10000 },
  { name: 'Flaky local', url: 'http://localhost:4000/flaky', intervalSec: 30, timeoutMs: 3000 },
];

await mongoose.connect(process.env.MONGO_URI ?? 'mongodb://127.0.0.1:27017/pulsecheck');

let user = await User.findOne({ email: DEMO.email });
if (!user) {
  user = await User.create({
    name: DEMO.name,
    email: DEMO.email,
    passwordHash: await bcrypt.hash(DEMO.password, 10),
  });
  console.log(`Created demo user ${DEMO.email}`);
} else {
  console.log(`Demo user ${DEMO.email} already exists`);
}

for (const monitor of MONITORS) {
  const exists = await Monitor.exists({ owner: user._id, url: monitor.url });
  if (exists) continue;
  await Monitor.create({ ...monitor, owner: user._id });
  console.log(`  + ${monitor.name} (${monitor.url})`);
}

await mongoose.disconnect();
console.log(`Done. Log in with ${DEMO.email} / ${DEMO.password}`);
