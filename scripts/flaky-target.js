#!/usr/bin/env node
/**
 * A tiny HTTP server to monitor during development, tests and demos.
 *
 *   GET /up            → 200
 *   GET /down          → 503
 *   GET /slow?ms=3000  → 200 after a delay
 *   GET /status/404    → any status code
 *   GET /flaky         → 200 or 503 depending on the switch below
 *   POST /toggle       → flips /flaky between up and down (GET works too, for browsers)
 *
 * Run: npm run target   (listens on http://localhost:4000, PORT to change)
 */
import http from 'node:http';
import { fileURLToPath } from 'node:url';

export function createFlakyTarget() {
  const state = { flakyUp: true, hits: 0 };

  const server = http.createServer((req, res) => {
    state.hits += 1;
    const url = new URL(req.url, 'http://localhost');
    const send = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };

    if (url.pathname === '/up') return send(200, { ok: true });
    if (url.pathname === '/down') return send(503, { ok: false });
    if (url.pathname === '/slow') {
      const ms = Math.min(Number(url.searchParams.get('ms')) || 3000, 60000);
      const timer = setTimeout(() => send(200, { ok: true, delayedMs: ms }), ms);
      req.on('close', () => clearTimeout(timer));
      return undefined;
    }
    const status = url.pathname.match(/^\/status\/(\d{3})$/);
    if (status) return send(Number(status[1]), { status: Number(status[1]) });
    if (url.pathname === '/flaky') return send(state.flakyUp ? 200 : 503, { up: state.flakyUp });
    if (url.pathname === '/toggle') {
      state.flakyUp = !state.flakyUp;
      return send(200, { flakyUp: state.flakyUp });
    }
    return send(404, { error: 'not found' });
  });

  return {
    state,
    server,
    listen(port = 0) {
      return new Promise((resolve) => {
        server.listen(port, '127.0.0.1', () => resolve(server.address().port));
      });
    },
    close() {
      server.closeAllConnections?.();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const target = createFlakyTarget();
  const port = await target.listen(Number(process.env.PORT) || 4000);
  console.log(
    `Flaky target on http://localhost:${port}  (try /up /down /slow?ms=3000 /flaky, toggle with /toggle)`,
  );
}
