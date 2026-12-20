# PulseCheck

**Uptime and incident monitoring built on the MERN stack.**

Teams usually find out their site or API is down when a user complains. PulseCheck checks the URLs you care about on a schedule, records every response, opens an incident when a service fails several checks in a row, and closes it automatically when the service recovers — so you see outages, their cause and their duration before anyone has to tell you.

![Dashboard](docs/screenshots/dashboard.jpg)

---

## Features

- **Monitors** — add any public http(s) URL with its own check interval (30 s – 1 h), method (GET/HEAD), timeout, expected status range and incident threshold. Pause, resume, edit, delete, or run a check on demand.
- **Background scheduler** — checks run continuously in the API process with bounded concurrency. Each monitor is claimed with an atomic database lease, so it is never checked twice at the same time (safe even with several worker processes).
- **Incident lifecycle** — `up → degraded → down`: an incident opens after *N* consecutive failures (default 2), counts every further failure, and resolves on the first success with its exact duration. The outage start is the first failed check, not the moment the threshold was hit. MongoDB enforces at most one open incident per monitor.
- **Stats** — uptime %, average/min/max response time and downtime over 24 h, 7 d or 30 d, computed with MongoDB aggregation pipelines; charts show gaps where there was no data.
- **Live dashboard** — status of every monitor, summary tiles, 24 h uptime per monitor; refreshes every 10 s.
- **Security** — JWT in an `httpOnly` cookie (not readable by JavaScript), bcrypt password hashes, rate-limited auth, per-user data isolation (someone else's monitor is a 404, not a 403), Helmet headers, and **SSRF protection**: URLs that resolve to private, loopback or cloud-metadata addresses are refused, checked again before every request, and redirects are never followed.
- **Consistent errors** — every error has the same JSON shape with field-level details, shown next to the matching form field in the UI.

| Monitor detail | Incidents | New monitor |
|---|---|---|
| ![Monitor detail](docs/screenshots/monitor-detail.jpg) | ![Incidents](docs/screenshots/incidents.jpg) | ![New monitor](docs/screenshots/new-monitor.jpg) |

## Tech stack

| Layer | Technology |
|---|---|
| Database | MongoDB 6+ with Mongoose 9 (TTL index, partial unique index, aggregation pipelines) |
| Backend | Node.js 20+, Express 5, zod validation, JWT + bcrypt, Helmet, express-rate-limit |
| Frontend | React 19, Vite, React Router, TanStack Query (polling, caching), Recharts, Tailwind CSS 4 |
| Testing | Vitest, Supertest, mongodb-memory-server, Testing Library |
| Tooling | ESLint, Prettier, Docker / Docker Compose, nodemon |

## Architecture

```
React SPA ──/api (same origin)──▶ Express API ──Mongoose──▶ MongoDB
                                   │  routes → validate (zod) → controller → service → model
                                   │
                                   └─ Scheduler (same process): every 5 s claim due monitors
                                      → HTTP check (timeout, SSRF re-check) → record result
                                      → state machine → open / update / resolve incident
```

- **Layers** — routes only wire middleware; controllers translate HTTP ↔ service calls; services hold business logic and database access; `*.logic.js` files are pure functions (state machine, stats shaping) that are unit-tested on their own.
- **Collections** — `users`, `monitors` (config + live state + scheduling lease), `checks` (time series, auto-deleted after 30 days by a TTL index), `incidents`.
- "Check now" from the API and scheduled checks share one code path.

Full design, data model, API contract and build plan: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

```
pulsecheck/
├── server/src/
│   ├── config/        env (zod-validated), db
│   ├── middleware/    requireAuth, validate, rateLimit, errorHandler, notFound
│   ├── modules/       auth · users · monitors · checks · incidents · stats
│   ├── utils/         AppError, urlSafety (SSRF), logger, toJSON
│   └── worker/        scheduler
├── server/tests/      unit/ and integration/ (117 tests)
├── client/src/
│   ├── api/           fetch wrapper + endpoints
│   ├── hooks/         React Query hooks
│   ├── components/    ui · layout · monitors · charts · incidents
│   └── pages/         Login/Register, Dashboard, MonitorDetail, Incidents
├── client/tests/      (21 tests)
└── scripts/           flaky-target.js (demo server), seed.js
```

## Getting started

### Prerequisites
- Node.js 20 or newer
- MongoDB 6+ running locally (or use Docker, below)

### Install and run (development)

```bash
git clone https://github.com/Sahil0282/frigga-assesment.git pulsecheck
cd pulsecheck
npm install
cp server/.env.example server/.env    # then set JWT_SECRET to a long random string
npm run dev                           # API on :5050, web app on http://localhost:5173
```

Optional demo data and a target you can switch on and off:

```bash
npm run target    # local test server on :4000 — /up, /down, /slow?ms=3000, /flaky, /toggle
npm run seed      # demo account demo@pulsecheck.dev / demo-pass-123 with three monitors
```

To see an incident: open the "Flaky local" monitor, visit `http://localhost:4000/toggle` to make it return 503, and press **Check now** twice (or wait for the scheduler). Toggle again to recover.

> `ALLOW_PRIVATE_TARGETS=true` in `.env.example` lets you monitor `localhost` during development. Keep it `false` anywhere real — it is the SSRF protection switch.

### Run with Docker

```bash
JWT_SECRET=$(openssl rand -hex 32) docker compose up --build
```

Open http://localhost:5050 — the API serves the built React app, MongoDB runs in its own container.

### Production build without Docker

```bash
npm run build                          # builds client/dist
NODE_ENV=production npm start          # API serves the client on :5050
```

## Testing

```bash
npm test               # server + client
npm test -w server     # 117 tests: unit + integration against an in-memory MongoDB
npm test -w client     # 21 tests
npm run lint
```

The server suite uses a real MongoDB (in memory) and a real HTTP server (`scripts/flaky-target.js`), so it exercises the actual scheduler, leases, timeouts and incident transitions rather than mocks. Highlights:

- every branch of the incident state machine, plus a full outage walked end to end over HTTP
- two schedulers claiming the same monitor at once → only one check runs
- concurrency limit, timeouts, refused connections, monitors deleted mid-check
- SSRF: loopback, private ranges, IPv6, IPv4-mapped IPv6, cloud metadata, DNS that changes after creation
- ownership isolation on every endpoint, validation of every field, exact uptime/latency numbers from seeded data

## API

All endpoints are under `/api`, JSON in and out. Errors: `{ "error": { "code", "message", "details": [{ "path", "message" }] } }`.

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Liveness and database state |
| POST | `/auth/register` · `/auth/login` · `/auth/logout` | Session (httpOnly cookie) |
| GET | `/auth/me` | Current user |
| GET · POST | `/monitors` | List · create |
| GET · PATCH · DELETE | `/monitors/:id` | Read · update · delete (with its checks and incidents) |
| POST | `/monitors/:id/pause` · `/resume` · `/check` | Pause · resume · check now |
| GET | `/monitors/:id/checks?limit&before` | Check history (cursor pagination) |
| GET | `/monitors/:id/stats?range=24h\|7d\|30d` | Uptime, latency summary and series, downtime |
| GET | `/incidents?status=open\|resolved\|all&monitor` | Incidents |
| GET | `/dashboard/summary` | Counts by status, open incidents, 24 h uptime |

## AI development experience (Code0)

<!--
  TODO (Sahil): fill this section in with your own experience using the Code0 VS Code extension.
  It must describe what you actually did. Suggested activities (see docs/ARCHITECTURE.md §9):
    1. Monitor schema and indexes (monitor.model.js) — is {isPaused, nextCheckAt} right for the claim query?
    2. Scheduler lease and timeout handling (check.service.js `claim`, worker/scheduler.js)
    3. Edge-case tests for the incident state machine (incident.logic.js)
    4. The stats aggregation pipeline, stage by stage (stats.service.js)
    5. Error handling consistency across controllers (errorHandler.js, validate.js)
  For each: what you asked Code0, how it helped, what you verified yourself, the outcome.
-->

_To be completed._

## Known limitations

- **No notifications yet** — incidents are recorded and shown in the UI; email/Slack alerts would hang off the incident service's open/resolve events.
- **Single worker process** — the atomic lease already makes several workers safe, but there is no leader election or lease monitoring.
- **DNS rebinding window** — the target is resolved and checked just before each request, but `fetch` resolves again when connecting; pinning the checked IP would close that gap.
- **Response time** is measured until response headers arrive (time to first byte), not full body download. Redirects are reported as their 3xx status, never followed.
- Check history is kept for 30 days; the minimum interval is 30 seconds; there are no body/keyword assertions.
- Stats buckets are aligned to UTC, so hour boundaries can look shifted in time zones with a half-hour offset.
