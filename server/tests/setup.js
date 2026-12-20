import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, inject } from 'vitest';

// Each test file gets its own database so files can run in parallel.
beforeAll(async () => {
  const dbName = `pulsecheck_test_${randomUUID().slice(0, 8)}`;
  await mongoose.connect(inject('mongoUri'), { dbName });
  await mongoose.connection.syncIndexes();
});

afterEach(async () => {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

// Tests never touch real DNS: stub hostname resolution with fixed answers.
import { resolver } from '../src/utils/urlSafety.js';

export const FAKE_DNS = {
  localhost: '127.0.0.1',
  'db.internal.test': '10.0.0.5',
  'metadata.internal.test': '169.254.169.254',
};
resolver.lookup = async (hostname) => {
  if (hostname.endsWith('.invalid')) {
    const err = new Error(`getaddrinfo ENOTFOUND ${hostname}`);
    err.code = 'ENOTFOUND';
    throw err;
  }
  return [{ address: FAKE_DNS[hostname] ?? '93.184.215.14', family: 4 }];
};
