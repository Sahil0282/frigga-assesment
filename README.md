# PulseCheck

Uptime and incident monitoring on the MERN stack. PulseCheck checks websites and APIs on a schedule, stores every result, opens an incident after repeated failures and resolves it on recovery.

**[▶ Demo video (3:31)](https://drive.google.com/file/d/1ID1R0JC9_yFQKwYcn-A7SR-aZO8YpvY0/view)** · [Code guide](docs/CODE_GUIDE.md) · [Architecture](docs/ARCHITECTURE.md)

![Dashboard](docs/screenshots/dashboard.jpg)

## Features

- **Monitors:** any public http(s) URL with its own interval (30 s – 1 h), method, timeout, expected status range and failure threshold. Pause, edit, delete, or check on demand.
- **Scheduler:** runs in the API process; claims due monitors with an atomic MongoDB lease, so no monitor is checked twice at once, even across workers.
- **Incidents:** `up → degraded → down`. Opens after *N* consecutive failures, resolves on the first success, and records cause and exact duration (from the first failed check).
- **Stats:** uptime %, avg / min / max latency and downtime for 24 h, 7 d or 30 d, computed with MongoDB aggregation pipelines.
- **Security:** bcrypt passwords, JWT in an `httpOnly` cookie, per-user data isolation, rate-limited auth, and SSRF protection (private / loopback / metadata addresses refused, re-checked before every request, redirects never followed).

| Monitor detail | Incidents | New monitor |
|:---:|:---:|:---:|
| ![Monitor detail](docs/screenshots/monitor-detail.jpg) | ![Incidents](docs/screenshots/incidents.jpg) | ![New monitor](docs/screenshots/new-monitor.jpg) |

## How it works

```mermaid
flowchart LR
    UI["React SPA<br/>(polls every 10 s)"] -- "/api · httpOnly cookie" --> API["Express API<br/>routes → validate → controller → service"]
    API --> DB[("MongoDB<br/>users · monitors · checks · incidents")]
    SCH["Scheduler (every 5 s)"] -- "1. atomic claim + lease" --> DB
    SCH -- "2. HTTP check with timeout" --> T["Monitored URLs"]
    SCH -- "3. save check · update state · open / resolve incident" --> DB
```

Each check: **claim** (one `findOneAndUpdate` sets the lease and next run) → **SSRF re-check** → **request** (timeout, no redirects) → **`decideTransition()`** (pure state machine) → save check → open, update or resolve the incident.

| Decision | Why |
|---|---|
| Atomic lease on claim | One check per monitor at a time, even with several workers |
| Partial unique index `{ monitor }` where `isOpen: true` | MongoDB guarantees one open incident per monitor |
| TTL index on checks (30 days) | Storage stays bounded without a cron job |
| Incident starts at the first failure of the streak | Downtime reflects the real outage, not the alert time |
| JWT in an `httpOnly`, `SameSite=Lax` cookie | Token unreadable by scripts; same-origin via the Vite proxy |
| Pure `*.logic.js` files (state machine, stats shaping) | Core rules are unit-tested without a database |

## Tech stack

**Backend:** Node.js 20+, Express 5, MongoDB 6+ / Mongoose 9, zod, JWT, bcrypt, Helmet · **Frontend:** React 19, Vite, React Router, TanStack Query, Recharts, Tailwind CSS 4 · **Testing:** Vitest, Supertest, mongodb-memory-server, Testing Library · **Tooling:** ESLint, Prettier, Docker Compose

## Getting started

Requires Node.js 20+ and MongoDB 6+ (or Docker).

```bash
git clone https://github.com/Sahil0282/frigga-assesment.git pulsecheck && cd pulsecheck
npm install
cp server/.env.example server/.env    # set JWT_SECRET
npm run dev                           # API :5050 · app http://localhost:5173
```

**Demo data:** `npm run seed` creates `demo@pulsecheck.dev` / `demo-pass-123` with three monitors. `npm run target` starts a local test server on `:4000`; open `/toggle` to switch it between `200` and `503`, then press **Check now** twice on the "Flaky local" monitor to open an incident.

**Docker:** `JWT_SECRET=$(openssl rand -hex 32) docker compose up --build` → http://localhost:5050

**Production:** `npm run build && NODE_ENV=production npm start` (the API serves the built client).

Key settings in `server/.env`: `MONGO_URI`, `JWT_SECRET`, `ALLOW_PRIVATE_TARGETS` (allows localhost targets; development only), `CHECK_CONCURRENCY` (default 5), `CHECK_RETENTION_DAYS` (default 30). All options are in [`.env.example`](server/.env.example).

## Testing

```bash
npm test     # 118 server + 21 client tests
npm run lint
```

Server tests run against an in-memory MongoDB and a real local HTTP server (no mocks). They cover the incident state machine and full outage cycles, concurrent workers claiming the same monitor, timeouts and refused connections, SSRF cases (private ranges, IPv6, IPv4-mapped IPv6, DNS changes), per-user isolation on every endpoint, field validation, and exact uptime / latency figures.

## API

All routes are under `/api`. Errors share one shape: `{ "error": { "code", "message", "details": [{ "path", "message" }] } }`.

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/auth/register` · `/auth/login` · `/auth/logout` | Session (httpOnly cookie) |
| `GET` | `/auth/me` | Current user |
| `GET` `POST` | `/monitors` | List · create |
| `GET` `PATCH` `DELETE` | `/monitors/:id` | Read · update · delete (cascades) |
| `POST` | `/monitors/:id/pause` · `/resume` · `/check` | Pause · resume · check now |
| `GET` | `/monitors/:id/checks?limit=&before=` | Check history (cursor pagination) |
| `GET` | `/monitors/:id/stats?range=24h\|7d\|30d` | Uptime, latency series, downtime |
| `GET` | `/incidents?status=&monitor=` | Incidents |
| `GET` | `/dashboard/summary` | Status counts, open incidents, 24 h uptime |

## Project structure

```
server/src/   config · middleware · modules/(auth, monitors, checks, incidents, stats) · utils · worker/scheduler
client/src/   api · hooks (React Query) · components · pages
scripts/      flaky-target.js (test server) · seed.js
docs/         ARCHITECTURE.md · CODE_GUIDE.md · screenshots/
```

Each module follows **routes → validation → controller → service → model**; controllers never touch the database. See the [code guide](docs/CODE_GUIDE.md) for a request traced through every layer.

## AI development experience (Code0)

During the final review of PulseCheck, I used the Code0 VS Code extension to trace three behaviours through the server code and tests. I checked its explanations against the implementation and ran the relevant tests separately.

### 1. Can two workers check the same monitor?

Code0 traced a scheduler tick to the atomic MongoDB update in [`claim()`](server/src/modules/checks/check.service.js). The worker’s in-memory limit controls how many checks it runs. The database lease is what keeps a second worker from claiming the same monitor.

I ran the [scheduler integration test](server/tests/integration/scheduler.test.js) that forces a slow monitor to become due again while its first request is still running. The second worker claimed zero monitors and MongoDB stored exactly one check. That verifies protection while the lease is active. A worker that outlives the lease (the request timeout plus five seconds) remains an edge case.

### 2. Does a second outage get the right start time?

Code0 pointed out a gap in the [incident tests](server/tests/integration/incidents.test.js). The existing repeat-outage case uses a threshold of one, so it cannot distinguish the first failure from the failure that triggers an incident.

I ran an additional local integration check with a threshold of two and the sequence **fail → fail → recover → fail → fail**. I compared the two incident records with the stored check timestamps. The first incident closed on recovery. The second opened on check five, with its start time correctly recorded as check four. This confirmed that [`openIncident()`](server/src/modules/incidents/incident.service.js) uses the current failure streak.

### 3. How should a timeout affect uptime and latency?

Code0 walked through the [MongoDB aggregation](server/src/modules/stats/stats.service.js) and explained why uptime and latency use different counts. A timeout counts as a failed check, while MongoDB’s `$avg` skips its missing response time.

I checked the [24-hour API test](server/tests/integration/stats.test.js) by hand. Three successes at 100, 200 and 300 ms plus one timeout give **75% uptime** and **200 ms average latency**. The API returned both values. I also checked [`buildSeries()`](server/src/modules/stats/stats.logic.js) with two adjacent time buckets. The timeout-only bucket showed 0% uptime, the empty bucket showed no uptime value, and both had no latency measurement.

## Limitations and next steps

- No notifications yet; email / Slack alerts would hook into incident open and resolve.
- Checks run from one location, so a local network fault looks like an outage. Next step: confirm failures from a second region.
- Single scheduler process (about `CHECK_CONCURRENCY` checks per 5 s tick). The lease already allows more workers; a job queue (e.g. BullMQ) is the next step.
- Response time is time to first byte. The SSRF check resolves DNS just before the request, leaving a small rebinding window.
