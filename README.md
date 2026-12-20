<div align="center">

# 🟢 PulseCheck

**Know your service is down before your users do.**

An uptime and incident monitor built on the MERN stack: it checks your websites and APIs on a schedule, records every response, opens an incident when something breaks and closes it when it recovers.

![MongoDB](https://img.shields.io/badge/MongoDB-6%2B-47A248?logo=mongodb&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)
![Tests](https://img.shields.io/badge/tests-138%20passing-brightgreen)

**[▶ Watch the 3-minute demo](https://drive.google.com/file/d/1ID1R0JC9_yFQKwYcn-A7SR-aZO8YpvY0/view)**

[Quick start](#-quick-start) · [How it works](#-how-it-works) · [Engineering decisions](#-key-engineering-decisions) · [API](#-api) · [Architecture](docs/ARCHITECTURE.md) · [Code guide](docs/CODE_GUIDE.md)

![PulseCheck dashboard](docs/screenshots/dashboard.jpg)

</div>

---

## 📌 The problem

Most teams find out their site or API is down when a customer complains. By then the outage has been running for minutes or hours, nobody knows when it started, and there is no record of how often it happens.

**PulseCheck** watches your endpoints for you. You add a URL; it checks it every 30 seconds to 1 hour, tracks status and response time, and turns repeated failures into an **incident** with a cause, a start time and a duration. A live dashboard shows what is up, what is down and how reliable each service has been over the last 24 hours, 7 days or 30 days.

## 📚 Contents

- [Features](#-features)
- [Screenshots](#-screenshots)
- [How it works](#-how-it-works)
- [Key engineering decisions](#-key-engineering-decisions)
- [Tech stack](#-tech-stack)
- [Quick start](#-quick-start)
- [See an outage in 60 seconds](#-see-an-outage-in-60-seconds)
- [Configuration](#-configuration)
- [Testing](#-testing)
- [API](#-api)
- [Project structure](#-project-structure)
- [AI development experience (Code0)](#-ai-development-experience-code0)
- [Scaling and next steps](#-scaling-and-next-steps)
- [Known limitations](#-known-limitations)

## ✨ Features

**Monitoring**
- Add any public `http(s)` URL with its own interval (30 s – 1 h), method (`GET`/`HEAD`), timeout, expected status range and incident threshold
- Pause, resume, edit or delete monitors; run a **check now** on demand
- Every check records status code, response time and a clear error (`Timed out`, `DNS lookup failed`, `Connection refused`, `HTTP 503`, …)

**Incidents**
- Opens automatically after *N* consecutive failures (default 2) and resolves on the first success
- Records the cause, the number of failed checks and the exact outage duration
- The start time is the **first** failed check, not the moment the threshold was reached

**Insights**
- Uptime %, average / min / max response time and total downtime for 24 h, 7 d or 30 d
- Uptime bar and response-time chart; periods with no data show as gaps instead of misleading lines
- Live dashboard that refreshes every 10 seconds

**Security**
- Passwords hashed with bcrypt; session JWT stored in an `httpOnly` cookie that JavaScript cannot read
- Each user only ever sees their own data (another user's monitor returns 404, so IDs don't leak)
- Rate-limited login and sign-up, Helmet security headers
- **SSRF protection**: refuses URLs that resolve to private, loopback or cloud-metadata addresses, re-checks before every request, and never follows redirects

## 📸 Screenshots

🎬 **[Demo video (3:31)](https://drive.google.com/file/d/1ID1R0JC9_yFQKwYcn-A7SR-aZO8YpvY0/view)** — a walkthrough with narration: adding a monitor, a live outage opening and closing an incident, and how it works under the hood.

| Monitor detail | Incidents | New monitor |
|:---:|:---:|:---:|
| ![Monitor detail with uptime bar and response-time chart](docs/screenshots/monitor-detail.jpg) | ![Incident history with an ongoing outage](docs/screenshots/incidents.jpg) | ![Create monitor form with advanced settings](docs/screenshots/new-monitor.jpg) |
| Uptime, latency and downtime for any range | Ongoing and resolved outages with causes | Validation on the client and the server |

## ⚙️ How it works

```mermaid
flowchart LR
    UI["React SPA<br/>(polls every 10 s)"] -- "/api · httpOnly cookie" --> API["Express API<br/>routes → validate → controller → service"]
    API --> DB[("MongoDB<br/>users · monitors · checks · incidents")]
    SCH["Scheduler<br/>(same Node process, every 5 s)"] -- "1. claim due monitors (atomic lease)" --> DB
    SCH -- "2. HTTP check with timeout" --> T["Monitored websites / APIs"]
    SCH -- "3. save check, update status,<br/>open / resolve incident" --> DB
```

**One check, step by step**

1. Every 5 seconds the scheduler claims monitors whose `nextCheckAt` has passed. The claim is a single atomic `findOneAndUpdate` that also sets a lease (`lockedUntil`) and the next run time, so a monitor can never be checked twice at once.
2. Before connecting, the URL's host is resolved again and rejected if it now points to a private address.
3. The request runs with a timeout and without following redirects. The result is classified (`ok`, `UNEXPECTED_STATUS`, `TIMEOUT`, `DNS_FAILURE`, …).
4. The monitor's new state is decided by a pure function, then the check is saved and the incident is opened, updated or resolved.

**Incident lifecycle**

```mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> Up: pass
    Pending --> Degraded: fail
    Up --> Degraded: fail
    Degraded --> Up: pass
    Degraded --> Down: N failures in a row<br/>OPEN incident
    Down --> Down: fail<br/>count on incident
    Down --> Up: pass<br/>RESOLVE incident
```

## 🧠 Key engineering decisions

| Problem | Decision | Why |
|---|---|---|
| Two workers (or a scheduled run and "check now") could check the same monitor at once | **Atomic lease** via one `findOneAndUpdate` with an update pipeline | Correct even with several worker processes; no separate lock service needed |
| A race could open two incidents for one outage | **Partial unique index** on `{ monitor }` where `isOpen: true` | The database itself guarantees one open incident per monitor |
| Check history grows forever | **TTL index** deletes checks after 30 days | Storage stays bounded with no cron job |
| Users could make the server probe its own network (SSRF) | Resolve DNS and block private / loopback / link-local ranges, **re-check before every request**, never follow redirects | DNS can change after a monitor is saved, and a redirect could point inside the network |
| Session tokens in `localStorage` can be stolen by XSS | JWT in an **`httpOnly`, `SameSite=Lax` cookie**; dev uses a Vite proxy so it stays same-origin | No CORS cookie problems and no token exposed to scripts |
| Outage duration was under-reported if counted from the threshold | Incident starts at the **first failed check of the streak** | Downtime numbers match reality |
| Business rules buried in controllers are hard to test | **Pure logic files** (`incident.logic.js`, `stats.logic.js`) separate from database code | The state machine and stats math are unit-tested on their own |
| Charts joined points across hours with no data | Server buckets by epoch time and **fills empty buckets** | Gaps in monitoring are visible instead of hidden |
| "Check now" and scheduled checks could drift apart | Both go through **one code path** (`claim → runCheck → recordResult`) | One behaviour to test and explain |

## 🛠 Tech stack

| Layer | Technology |
|---|---|
| Database | MongoDB 6+, Mongoose 9: TTL index, partial unique index, aggregation pipelines with `$facet` |
| Backend | Node.js 20+, Express 5, zod, jsonwebtoken, bcryptjs, Helmet, express-rate-limit |
| Frontend | React 19, Vite, React Router, TanStack Query (polling and caching), Recharts, Tailwind CSS 4 |
| Testing | Vitest, Supertest, mongodb-memory-server, Testing Library |
| Tooling | ESLint, Prettier, nodemon, concurrently, Docker and Docker Compose |

## 🚀 Quick start

**Prerequisites:** Node.js 20+ and MongoDB 6+ running locally (or skip both and [use Docker](#run-with-docker)).

```bash
git clone https://github.com/Sahil0282/frigga-assesment.git pulsecheck
cd pulsecheck
npm install
cp server/.env.example server/.env     # then set JWT_SECRET to a long random string
npm run dev                            # API → http://localhost:5050 · app → http://localhost:5173
```

Open **http://localhost:5173**, create an account and add your first monitor.

**Optional demo data:**

```bash
npm run seed      # demo account: demo@pulsecheck.dev / demo-pass-123, with three monitors
npm run target    # local test server on :4000 that you can switch between up and down
```

### Run with Docker

```bash
JWT_SECRET=$(openssl rand -hex 32) docker compose up --build
```

Open **http://localhost:5050**. The API serves the built React app; MongoDB runs in its own container.

### Production build without Docker

```bash
npm run build                    # builds client/dist
NODE_ENV=production npm start    # one Node process serves the API and the app on :5050
```

## 🔥 See an outage in 60 seconds

1. Run `npm run dev`, `npm run target` and `npm run seed` (in separate terminals), then log in as `demo@pulsecheck.dev` / `demo-pass-123`.
2. Open the **Flaky local** monitor.
3. Visit **http://localhost:4000/toggle** — the test server now answers `503`.
4. Click **Check now** twice: the monitor goes *Degraded*, then *Down*, and an incident opens.
5. Visit `/toggle` again and click **Check now**: the incident resolves with its exact duration.

> `ALLOW_PRIVATE_TARGETS=true` in `.env.example` is what allows monitoring `localhost` during development. Keep it `false` anywhere real — it is the SSRF protection switch.

## 🔧 Configuration

Set in `server/.env` (see [`server/.env.example`](server/.env.example)):

| Variable | Default | Description |
|---|---|---|
| `PORT` | `5050` | API port (5000 is taken by AirPlay on macOS) |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/pulsecheck` | MongoDB connection string |
| `JWT_SECRET` | — (required, 16+ chars) | Secret used to sign session tokens |
| `JWT_EXPIRES_IN` | `7d` | Session length |
| `ALLOW_PRIVATE_TARGETS` | `false` | Allow monitoring localhost / private IPs (development only) |
| `SCHEDULER_ENABLED` | `true` | Run background checks in this process |
| `SCHEDULER_TICK_MS` | `5000` | How often the scheduler looks for due monitors |
| `CHECK_CONCURRENCY` | `5` | Maximum checks running at the same time |
| `CHECK_RETENTION_DAYS` | `30` | How long check history is kept (TTL index) |
| `COOKIE_SECURE` | `true` in production | Set `false` only when serving over plain HTTP |

**Scripts** (run from the repository root):

| Command | What it does |
|---|---|
| `npm run dev` | API (auto-reload) and web app together |
| `npm test` | All server and client tests |
| `npm run lint` · `npm run format` | ESLint · Prettier |
| `npm run build` · `npm start` | Production build · production server |
| `npm run seed` | Create the demo account and monitors |
| `npm run target` | Start the local up/down test server |

## 🧪 Testing

```bash
npm test               # everything
npm test -w server     # 117 tests — unit + integration against an in-memory MongoDB
npm test -w client     # 21 tests
```

The server tests use a **real MongoDB** (in memory) and a **real HTTP server**, so they exercise the actual scheduler, leases, timeouts and incident transitions rather than mocks.

| Area | What is verified |
|---|---|
| Incident state machine | Every transition, plus a full outage walked end to end over real HTTP |
| Scheduler | Two schedulers claiming the same monitor → only one check runs; concurrency limit; timeouts; refused connections; monitor deleted mid-check; graceful shutdown waits for checks |
| SSRF guard | Loopback, private ranges, IPv6, IPv4-mapped IPv6, cloud metadata, DNS that changes after creation |
| Auth and isolation | Register, login, logout, tampered tokens, deleted users, same error for wrong password and unknown email, 404 on every endpoint for other users' data |
| Validation | Every monitor field, cross-field rules (timeout shorter than interval), malformed IDs and query parameters |
| Stats | Exact uptime %, averages and downtime from seeded data; empty ranges; gap filling |
| Client | API error handling, form validation and PATCH payloads, formatters |

## 📡 API

All endpoints live under `/api` and speak JSON. Every error has the same shape:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Invalid request",
             "details": [{ "path": "intervalSec", "message": "Interval must be at least 30 seconds" }] } }
```

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Liveness and database state |
| `POST` | `/auth/register` · `/auth/login` · `/auth/logout` | Start or end a session (httpOnly cookie) |
| `GET` | `/auth/me` | Current user |
| `GET` · `POST` | `/monitors` | List · create |
| `GET` · `PATCH` · `DELETE` | `/monitors/:id` | Read · update · delete (with its checks and incidents) |
| `POST` | `/monitors/:id/pause` · `/resume` · `/check` | Pause · resume · check now |
| `GET` | `/monitors/:id/checks?limit=&before=` | Check history, cursor-paginated |
| `GET` | `/monitors/:id/stats?range=24h\|7d\|30d` | Uptime, latency summary and series, downtime |
| `GET` | `/incidents?status=open\|resolved\|all&monitor=` | Incident list |
| `GET` | `/dashboard/summary` | Counts by status, open incidents, 24 h uptime |

<details>
<summary>Example: create a monitor</summary>

```http
POST /api/monitors
Content-Type: application/json

{ "name": "Marketing site", "url": "https://example.com", "intervalSec": 60 }
```

```json
201 Created
{ "monitor": { "id": "6b275e…", "name": "Marketing site", "url": "https://example.com",
  "method": "GET", "intervalSec": 60, "timeoutMs": 10000,
  "expectedStatus": { "min": 200, "max": 399 }, "failureThreshold": 2,
  "isPaused": false, "status": "unknown", "consecutiveFailures": 0, … } }
```
</details>

## 🗂 Project structure

```
pulsecheck/
├── server/
│   ├── src/
│   │   ├── config/        env (validated with zod), database connection
│   │   ├── middleware/    requireAuth, validate, rateLimit, errorHandler, notFound
│   │   ├── modules/       auth · users · monitors · checks · incidents · stats
│   │   │                  (each: model · routes · controller · service · schemas · logic)
│   │   ├── utils/         AppError, urlSafety (SSRF), schemas, logger, toJSON
│   │   └── worker/        scheduler
│   └── tests/             unit/ · integration/
├── client/
│   ├── src/
│   │   ├── api/           fetch wrapper and endpoints
│   │   ├── hooks/         React Query hooks
│   │   ├── components/    ui · layout · monitors · charts · incidents
│   │   └── pages/         Login, Register, Dashboard, MonitorDetail, Incidents
│   └── tests/
├── scripts/               flaky-target.js (test server) · seed.js
├── docs/                  ARCHITECTURE.md · CODE_GUIDE.md · screenshots/
├── Dockerfile · docker-compose.yml
```

**Layer rule:** routes only wire middleware → controllers translate HTTP to service calls → services hold business logic and database access → logic files are pure functions. No controller touches a model directly. No file is longer than about 150 lines.

**New to the code?** Start with the [code guide](docs/CODE_GUIDE.md): reading order, a request traced through every layer, and where each design question is answered.

## 🤖 AI development experience (Code0)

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

## 📈 Scaling and next steps

The design already supports more than one worker: the atomic lease means any number of scheduler processes can share the same database safely. To grow beyond a single server:

- **Job queue** (for example BullMQ on Redis) to spread checks across many workers
- **Multi-region checks** that confirm a failure from a second location before declaring an outage, so one bad network path doesn't raise a false alarm
- **Notifications** (email, Slack, webhooks) triggered from the incident service's open and resolve events
- **Rollups** of old checks into hourly and daily summaries, or a time-series database, for long-term history
- Keyword / response-body assertions and SSL certificate expiry checks

## ⚠️ Known limitations

- **No notifications yet** — incidents are recorded and shown in the app only.
- **Single location** — checks run from one machine, so a local network problem looks like an outage everywhere.
- **Scheduler throughput** — new checks start on the next 5-second tick, so one process handles roughly `CHECK_CONCURRENCY` checks per tick; fine for dozens of monitors, not thousands.
- **DNS rebinding window** — the host is checked just before each request, but `fetch` resolves it again when connecting; pinning the checked IP would close that gap.
- **Response time** is time to first byte (response headers), not full download. Redirects are reported as their 3xx status, never followed.
- Check history is kept for 30 days; minimum interval is 30 seconds; stats buckets are aligned to UTC, so hour boundaries look shifted in half-hour time zones.
