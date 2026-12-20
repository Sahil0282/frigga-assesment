import { execSync } from 'node:child_process';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Starts one in-memory MongoDB for the whole test run. A locally installed
 * `mongod` is used when available so tests work offline; otherwise
 * mongodb-memory-server downloads a binary on first run.
 */
export default async function setup({ provide }) {
  if (!process.env.MONGOMS_SYSTEM_BINARY) {
    try {
      const local = execSync('command -v mongod', { encoding: 'utf8' }).trim();
      if (local) {
        process.env.MONGOMS_SYSTEM_BINARY = local;
        const version = execSync(`"${local}" --version`, { encoding: 'utf8' }).match(
          /v(\d+\.\d+\.\d+)/,
        );
        if (version) process.env.MONGOMS_VERSION = version[1];
      }
    } catch {
      // no local mongod; fall back to the downloaded binary
    }
  }

  const mongo = await MongoMemoryServer.create();
  provide('mongoUri', mongo.getUri());

  return async () => {
    await mongo.stop();
  };
}
