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
