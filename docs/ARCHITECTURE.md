# PulseCheck — Architecture & Build Plan

PulseCheck is a MERN uptime and incident monitor. A user registers the URLs or APIs they care about; a background scheduler checks each one on its own interval, stores every result, opens an incident after repeated failures and resolves it on recovery. A React dashboard shows live status, uptime %, latency trends and incident history.

---

## 1. Goals and non-goals

**In scope (MVP, due 20 Dec 18:00 IST)**
- JWT auth (httpOnly cookie); every monitor, check and incident is scoped to its owner
- Monitor CRUD with validation, pause/resume, "check now"
- Scheduler with overlap protection, per-request timeout, bounded concurrency
- Incident lifecycle: open after N consecutive failures, resolve on first success
- Stats: uptime % and latency (avg/min/max) over 24h / 7d / 30d, bucketed latency series
- Dashboard, monitor detail (charts, checks table, incidents), incidents page
- Unit + integration tests, README with screenshots, Code0 write-up

**Out of scope (listed as known limitations)**
- Email/Slack alerts (incident is recorded and shown in UI only)
- Multi-region checks, keyword/body assertions, SSL expiry checks
- Horizontal scaling of the worker (single process; design notes how to scale)

---

## 2. System overview

```
┌──────────────────────────┐        HTTPS (same origin via Vite proxy in dev)
│  React SPA (Vite)        │ ───────────────────────────────────────────────┐
│  React Router, React     │                                                │
│  Query (polls every 10s),│                                                ▼
│  Recharts, Tailwind      │                              ┌────────────────────────────────┐
└──────────────────────────┘                              │  Express API  (:5050)          │
                                                          │  routes → validate(zod) →      │
                                                          │  controller → service → model  │
                                                          │  auth middleware (JWT cookie)  │
                                                          │  central error handler         │
                                                          └───────────────┬────────────────┘
                                                                          │ Mongoose
┌────────────────────────────────┐                                        ▼
│  Scheduler worker (same Node   │   claim due monitors   ┌────────────────────────────────┐
│  process, started by server.js)│ ─────────────────────▶ │  MongoDB                       │
│  tick every 5s                 │   write checks,        │  users · monitors · checks     │
│  → checker (fetch + timeout)   │   update status,       │  (TTL 30d) · incidents         │
│  → incident service            │   open/resolve         └────────────────────────────────┘
└──────────────┬─────────────────┘   incidents
               │ HTTP GET/HEAD
               ▼
        Monitored targets (public URLs; local targets allowed only in dev)
```

The API and the worker share the service layer, so "check now" from the API and a scheduled check run exactly the same code path.

---

## 3. Tech stack and why

| Layer | Choice | Reason |
|---|---|---|
| Runtime | Node 20+ (local: 26), ES modules | Native `fetch` + `AbortController` for checks, no extra HTTP lib |
| API | Express 5 | Required; small and explicit; async errors reach the error handler natively |
| Validation | zod | One schema gives validation + clear error details |
| DB | MongoDB 6 + Mongoose 8 | Required; TTL and partial indexes do real work here |
| Auth | bcryptjs + jsonwebtoken, httpOnly cookie | Token not readable by JS (XSS-safe); same-origin via proxy avoids CORS cookie pain |
| Security | helmet, express-rate-limit on auth routes, SSRF guard | Basic hardening for a tool that makes outbound requests |
| Frontend | React 19 + Vite, React Router, TanStack Query, Recharts, Tailwind 4 | Query handles polling/caching/loading/error states cleanly |
| Tests | Vitest + Supertest + mongodb-memory-server (using local `mongod` binary) | One test runner for server and client; isolated DB per run |
| Dev | concurrently, nodemon, ESLint + Prettier, Docker Compose | One command to run everything |

Port note: macOS AirPlay holds `:5000`, so the API runs on **5050**; the client on **5173**.

---

## 4. Data model

### `users`
| field | type | notes |
|---|---|---|
| name | string | 1–60 chars |
| email | string | unique, lowercased, trimmed |
| passwordHash | string | bcrypt, cost 10; never returned (`select: false`) |
| createdAt/updatedAt | date | timestamps |

### `monitors`
| field | type | notes |
|---|---|---|
| owner | ObjectId → users | indexed |
| name | string | 1–80 chars |
| url | string | http/https only, SSRF-checked |
| method | `GET` \| `HEAD` | default GET |
| intervalSec | number | 30–3600, default 60 |
| timeoutMs | number | 1000–30000, default 10000 |
| expectedStatus | `{ min, max }` | default 200–399 |
| failureThreshold | number | 1–10, default 2 consecutive failures to open an incident |
| isPaused | bool | paused monitors are never claimed |
| status | `unknown` \| `up` \| `degraded` \| `down` | derived from latest checks (`degraded` = failing, below threshold) |
| consecutiveFailures | number | reset on success |
| lastCheckedAt, lastResponseMs, lastError | | denormalised for fast list view |
| nextCheckAt | date | scheduler claims when `<= now` |
| lockedUntil | date | claim lease; prevents overlapping runs |

Indexes: `{ isPaused: 1, nextCheckAt: 1 }` (scheduler), `{ owner: 1, createdAt: -1 }` (list). Limit: 20 monitors per user.

### `checks` (time series of results)
| field | type | notes |
|---|---|---|
| monitor | ObjectId | |
| owner | ObjectId | lets stats/queries scope by user without a join |
| checkedAt | date | |
| ok | bool | status in expected range and no error |
| statusCode | number \| null | null on network error/timeout |
| responseMs | number \| null | |
| error | string \| null | `TIMEOUT`, `DNS`, `CONN_REFUSED`, `UNEXPECTED_STATUS`, … |

Indexes: `{ monitor: 1, checkedAt: -1 }`, **TTL** `{ checkedAt: 1 }, expireAfterSeconds: 30 days` so storage stays bounded.

### `incidents`
| field | type | notes |
|---|---|---|
| monitor, owner | ObjectId | |
| isOpen | bool | true while the outage lasts |
| startedAt | date | time of the first failing check in the streak |
| resolvedAt | date \| null | null = open |
| cause | string | error of the first failing check |
| lastError | string | latest error while open |
| failedChecks | number | failures counted while open |
| durationMs | number \| null | set on resolve |

| resolution | `recovered` \| `monitor_changed` | how it was closed |

Index: **partial unique** `{ monitor: 1 }` where `isOpen: true` → the database itself guarantees at most one open incident per monitor, even if two checks race.

---

## 5. Core flows

### 5.1 Scheduler tick (every 5s)
1. While fewer than `CHECK_CONCURRENCY` (5) checks are in flight: `findOneAndUpdate({ isPaused: false, nextCheckAt <= now, lockedUntil <= now }, [{ $set: { lockedUntil: now + timeoutMs + 5s, nextCheckAt: now + intervalSec } }])` (an update pipeline, so each monitor's own interval/timeout is used). Atomic claim → no monitor is checked twice at once, and this stays correct if a second worker process is ever added.
2. For each claimed monitor run `checker.run(monitor)`:
   - re-check the target against the SSRF rules (DNS may have changed)
   - `fetch(url, { method, signal: AbortSignal.timeout(timeoutMs), redirect: 'manual' })` — redirects are never followed, since one could point at an internal address
   - measure `responseMs` with `performance.now()`; classify result → `{ ok, statusCode, responseMs, error }`
3. `checkService.record(monitor, result)`: insert check, update monitor status fields, release lease.
4. `incidentService.evaluate(monitor, result)` (pure decision + DB write):

```
             success                       failure (count < threshold)
  ┌──────────────────────┐            ┌──────────────────────────┐
  ▼                      │            ▼                          │
 UP ──failure──▶ DEGRADED(streak<N) ──failure, streak==N──▶ DOWN + open incident
  ▲                                                         │
  └──────────────── success → resolve incident ◀────────────┘
```
   The decision function `decideTransition(prevState, result, threshold)` is pure and unit-tested; the service applies its output.
5. Graceful shutdown: on SIGINT/SIGTERM stop the ticker, wait for in-flight checks, close Mongo.

### 5.2 Stats (aggregation pipeline)
`GET /api/monitors/:id/stats?range=24h|7d|30d`
- `$match { monitor, checkedAt >= from }`
- `$facet`:
  - `summary`: `$group` → total, upCount, avg/min/max `responseMs` → uptime % = upCount / total
  - `series`: `$group` by bucket start = `checkedAt − (checkedAt mod bucketMs)` (1 h for 24h, 6 h for 7d, 1 day for 30d) → avg latency + uptime per bucket. Computing the bucket in epoch ms keeps it identical to the JS gap-filling code.
- Incidents overlapping the range give the incident count and downtime (clipped to the range, open incidents counted until now).
- Pure helper `buildStatsResponse()` fills empty buckets and rounds values (unit-tested).

### 5.3 Auth
- Register/login → bcrypt → sign JWT `{ sub: userId }` (7d) → set cookie `pc_token` (`httpOnly`, `sameSite: lax`, `secure` in production unless `COOKIE_SECURE=false`).
- `requireAuth` middleware verifies cookie → `req.user`. Every query filters by `owner: req.user.id`; another user's monitor returns **404** (not 403) so IDs don't leak.

### 5.4 SSRF guard (`utils/urlSafety.js`)
Resolve the hostname with `dns.lookup` and reject loopback, private (10/8, 172.16/12, 192.168/16), link-local (169.254/16, includes cloud metadata) and `0.0.0.0` unless `ALLOW_PRIVATE_TARGETS=true` (dev/demo only). Checked on create/update and again before each check (DNS can change).

---

## 6. API contract

All responses are JSON. Errors always look like:
```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Invalid request", "details": [{ "path": "intervalSec", "message": "Must be at least 30" }] } }
```

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | – | liveness + DB state |
| POST | `/api/auth/register` | – | create account, sets cookie |
| POST | `/api/auth/login` | – | sets cookie (rate limited) |
| POST | `/api/auth/logout` | ✓ | clears cookie |
| GET | `/api/auth/me` | ✓ | current user |
| GET | `/api/monitors` | ✓ | list with latest status |
| POST | `/api/monitors` | ✓ | create |
| GET | `/api/monitors/:id` | ✓ | one monitor |
| PATCH | `/api/monitors/:id` | ✓ | update (re-validates URL) |
| DELETE | `/api/monitors/:id` | ✓ | delete + cascade checks/incidents |
| POST | `/api/monitors/:id/pause` · `/resume` | ✓ | toggle |
| POST | `/api/monitors/:id/check` | ✓ | run a check now, returns result |
| GET | `/api/monitors/:id/checks?limit=50&before=<iso>` | ✓ | paginated history |
| GET | `/api/monitors/:id/stats?range=24h` | ✓ | uptime + latency series |
| GET | `/api/incidents?status=open\|resolved&monitor=<id>` | ✓ | incident list |
| GET | `/api/dashboard/summary` | ✓ | counts up/down/paused, open incidents, 24h uptime |

Status codes: 200/201/204, 400 validation, 401 unauthenticated, 404 not found / not yours, 409 duplicate email / monitor limit / check already running, 429 rate limited, 500 unexpected (message hidden in production).

---

## 7. Modular code layout

```
pulsecheck/
├── package.json                 # root scripts: dev (concurrently), test, lint
├── docker-compose.yml           # mongo (+ optional api/web)
├── .env.example
├── README.md
├── docs/
│   ├── ARCHITECTURE.md          # this file
│   └── screenshots/
├── scripts/
│   └── flaky-target.js          # demo server: /up, /slow, /down, /toggle — drives incidents for testing & screenshots
├── server/
│   ├── package.json
│   ├── src/
│   │   ├── server.js            # connect DB, start HTTP + scheduler, graceful shutdown
│   │   ├── app.js               # express app factory (no listen) → used by tests
│   │   ├── config/
│   │   │   ├── env.js           # zod-validated env (PORT, MONGO_URI, JWT_SECRET, …)
│   │   │   └── db.js            # mongoose connect/disconnect
│   │   ├── middleware/
│   │   │   ├── requireAuth.js
│   │   │   ├── validate.js      # validate({ body, query, params }) with zod
│   │   │   ├── rateLimit.js
│   │   │   ├── notFound.js
│   │   │   └── errorHandler.js  # AppError, ZodError, Mongoose CastError/duplicate key → standard shape
│   │   ├── utils/
│   │   │   ├── AppError.js
│   │   │   ├── toJSON.js        # clean API output (id instead of _id)
│   │   │   ├── logger.js
│   │   │   ├── urlSafety.js
│   │   │   └── schemas.js       # shared ObjectId validation
│   │   ├── modules/
│   │   │   ├── auth/            auth.routes.js · auth.controller.js · auth.service.js · auth.cookie.js · auth.schemas.js
│   │   │   ├── users/           user.model.js
│   │   │   ├── monitors/        monitor.model.js · monitor.routes.js · monitor.controller.js · monitor.service.js · monitor.schemas.js
│   │   │   ├── checks/          check.model.js · checker.js (HTTP probe + classify) · check.service.js · check.routes.js
│   │   │   ├── incidents/       incident.model.js · incident.logic.js (pure decideTransition) · incident.service.js · incident.routes.js
│   │   │   └── stats/           stats.service.js (aggregations) · stats.logic.js (pure shaping) · stats.routes.js
│   │   └── worker/
│   │       └── scheduler.js     # tick, claim, concurrency, shutdown
│   └── tests/
│       ├── setup.js             # mongodb-memory-server lifecycle
│       ├── unit/                # incident.logic, checker classify, urlSafety, stats.logic
│       └── integration/         # auth, monitors (incl. ownership), checks+incidents via flaky target, stats
└── client/
    ├── package.json
    ├── vite.config.js           # /api proxy → :5050
    └── src/
        ├── main.jsx · App.jsx   # router + QueryClientProvider
        ├── api/                 # http.js (fetch wrapper, error normalising) · auth.js · monitors.js · incidents.js · stats.js
        ├── context/AuthContext.jsx
        ├── hooks/               # useMonitors, useMonitor, useStats, useIncidents (React Query)
        ├── components/
        │   ├── layout/          Layout, Navbar, ProtectedRoute
        │   ├── ui/              Button, Input, Modal, Spinner, ErrorState, EmptyState, StatusBadge
        │   ├── monitors/        MonitorCard, MonitorFormModal, MonitorActions
        │   ├── charts/          LatencyChart, UptimeBar
        │   └── incidents/       IncidentList
        ├── pages/               Login, Register, Dashboard, MonitorDetail, Incidents, NotFound
        └── utils/format.js      # durations, relative time, percent
```

Layer rule: **routes** wire middleware → **controllers** only translate HTTP ↔ service calls → **services** hold business logic and DB access → **logic** files are pure functions (easiest to test and explain). No controller touches a model directly.

---

## 8. Build order (each feature = build → verify → commit → push)

| # | Feature | Verification before commit |
|---|---|---|
| F0 | Repo scaffold: root/server/client packages, ESLint/Prettier, env config, `/api/health`, error handler, README skeleton, GitHub repo | `npm run dev` starts both; `curl /api/health` → `{status:"ok",db:"connected"}`; unknown route → standard 404 shape |
| F1 | Auth module + `requireAuth` | Vitest: register/login/me/logout, duplicate email 409, bad password 401, missing cookie 401 |
| F2 | Monitors CRUD + zod schemas + SSRF guard + ownership | Tests: validation errors, private-IP rejected, user B gets 404 on user A's monitor, 20-monitor limit |
| F3 | Checker + scheduler + check history | Unit: classify timeout/DNS/refused/unexpected status. Integration with `flaky-target`: checks recorded at interval, no overlap under slow target |
| F4 | Incident lifecycle | Unit: every `decideTransition` branch. Integration: toggle target down → incident opens after N; up → resolves with duration; partial index blocks duplicate open incidents |
| F5 | Stats + dashboard summary | Unit: bucket filling/rounding. Integration: seeded checks → exact uptime % and averages |
| F6 | Client shell: router, auth context, login/register, protected routes | Browser: register → redirected to dashboard; refresh keeps session; logout clears it |
| F7 | Dashboard + create/edit monitor modal | Browser: add monitor against flaky target, status flips within an interval; form shows server validation errors inline |
| F8 | Monitor detail (stats tiles, latency chart, uptime bar, checks table) + incidents page | Browser: range switch 24h/7d/30d updates data; incident appears when target is toggled down |
| F9 | Polish: loading/empty/error states, Docker Compose, README (setup, screenshots, limitations), Code0 section, final clean-clone test | Fresh clone → follow README only → app runs and all tests pass |

Target timeline (from ~10:15 IST): backend F0–F5 by ~13:30, frontend F6–F8 by ~16:30, F9 + submission by ~17:30, leaving buffer before 18:00.

---

## 9. Code0 checkpoints (to be done by Sahil in VS Code)

The assessment requires real use of the Code0 extension and an honest write-up. Suggested moments to use it, one per feature, noting what it suggested, what you checked yourself, and the outcome:

1. **F2** — ask Code0 to review the Monitor schema and indexes (is `{isPaused, nextCheckAt}` the right compound index for the claim query?)
2. **F3** — ask Code0 to explain/debug the scheduler claim and timeout handling (what happens if a check outlives its lease?)
3. **F4** — ask Code0 to generate edge-case tests for `decideTransition`, then verify each case against the state diagram
4. **F5** — ask Code0 to explain the stats aggregation pipeline stage by stage
5. **F9** — ask Code0 to review error handling consistency across controllers

---

## 10. Known limitations (README)
- Single worker process; scaling out works with the atomic claim but needs a shared clock/lease monitoring
- No notifications yet (designed to hang off `incidentService` open/resolve events)
- Check history kept 30 days (TTL)
- Minimum interval 30s; no body/keyword assertions
