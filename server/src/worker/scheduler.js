import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { checkAndRecord, claimDueMonitor } from '../modules/checks/check.service.js';

/**
 * Runs due checks in the background.
 * Every tick it claims due monitors (atomically, see claimDueMonitor) until
 * `concurrency` checks are in flight, so one slow site cannot block the rest
 * and no monitor is ever checked twice at the same time.
 */
export function createScheduler({
  tickMs = env.SCHEDULER_TICK_MS,
  concurrency = env.CHECK_CONCURRENCY,
  checkOptions = {},
} = {}) {
  const inFlight = new Set();
  let timer = null;
  let stopping = false;

  function launch(monitor) {
    const job = checkAndRecord(monitor, checkOptions)
      .catch((err) => logger.error(`Check failed for monitor ${monitor._id}:`, err))
      .finally(() => inFlight.delete(job));
    inFlight.add(job);
  }

  /** Claims and starts as many due checks as capacity allows. Returns how many started. */
  async function tick() {
    let started = 0;
    while (!stopping && inFlight.size < concurrency) {
      const monitor = await claimDueMonitor();
      if (!monitor) break;
      launch(monitor);
      started += 1;
    }
    return started;
  }

  /** Waits for every check in flight (used by tests and shutdown). */
  async function drain() {
    while (inFlight.size) await Promise.allSettled([...inFlight]);
  }

  return {
    tick,
    drain,
    get inFlight() {
      return inFlight.size;
    },
    start() {
      stopping = false;
      const safeTick = () => tick().catch((err) => logger.error('Scheduler tick failed:', err));
      timer = setInterval(safeTick, tickMs);
      safeTick();
      logger.info(`Scheduler started (tick ${tickMs} ms, concurrency ${concurrency})`);
    },
    async stop() {
      stopping = true;
      clearInterval(timer);
      await drain();
    },
  };
}
