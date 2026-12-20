# Code guide

How the code is organised, the order to read it in, and where to find the answer to the questions you are most likely to be asked.

## 1. The one rule: every backend feature has the same layers

```
request → routes → middleware (auth, validate) → controller → service → model → MongoDB
                                                                 ↘ logic (pure functions)
```

| Layer | File pattern | Its only job | Example |
|---|---|---|---|
| Routes | `*.routes.js` | Map URL + method to middleware and a controller | `monitorRoutes.post('/', validate(...), controller.create)` |
| Validation | `*.schemas.js` | Describe what a valid request looks like (zod) | `createMonitorSchema` |
| Controller | `*.controller.js` | Read the validated request, call a service, send the response. No database code | `create()` in `monitor.controller.js` is 3 lines |
| Service | `*.service.js` | Business rules and database access | `createMonitor()` checks the limit, the SSRF rule, then saves |
| Logic | `*.logic.js` | Pure functions: input → output, no database, no HTTP | `decideTransition()` |
| Model | `*.model.js` | Mongoose schema, indexes, JSON shape | `monitor.model.js` |

Because every module follows this shape, once you understand one (monitors) you can navigate all of them.

## 2. Reading order (about 30 minutes)

1. **`server/src/app.js`** — the whole API on one screen: middleware, then each module's routes, then the 404 and error handlers.
2. **`server/src/server.js`** — connects MongoDB, starts HTTP and the scheduler, shuts down cleanly.
3. **One full feature, top to bottom — monitors:**
   `monitor.routes.js` → `monitor.schemas.js` → `monitor.controller.js` → `monitor.service.js` → `monitor.model.js`
4. **The cross-cutting pieces:** `middleware/validate.js`, `middleware/requireAuth.js`, `middleware/errorHandler.js`, `utils/AppError.js`.
5. **The interesting part — monitoring:**
   `worker/scheduler.js` → `checks/check.service.js` (`claim`, `recordResult`) → `checks/checker.js` (`runCheck`) → `incidents/incident.logic.js` → `incidents/incident.service.js`
6. **Stats:** `stats/stats.service.js` (aggregation pipelines) and `stats/stats.logic.js` (shaping and gap filling).
7. **Frontend:** `client/src/App.jsx` (routes) → `api/http.js` → `hooks/queries.js` → `pages/DashboardPage.jsx` → `pages/MonitorDetailPage.jsx`.

## 3. One request, traced: "create a monitor"

`POST /api/monitors { "name": "Site", "url": "https://example.com" }`

1. **`app.js`** sends `/api/monitors` to `monitorRoutes`.
2. **`monitor.routes.js`** runs `requireAuth` → reads the `pc_token` cookie, verifies the JWT, loads the user into `req.user`.
3. **`validate({ body: createMonitorSchema })`** checks every field, fills defaults (interval 60 s, timeout 10 s…) and puts the clean result in `req.valid.body`. If anything is wrong it stops here with a `400 VALIDATION_ERROR` listing each field.
4. **`monitor.controller.js → create`** calls `monitorService.createMonitor(req.user.id, req.valid.body)`.
5. **`monitor.service.js → createMonitor`** enforces the 20-monitor limit (`409`), resolves the URL's host and rejects private addresses (`400 UNSAFE_URL`), then saves with `nextCheckAt = now`.
6. Back in the controller: `201 { monitor }`. Any error thrown on the way is turned into the standard JSON shape by **`errorHandler.js`**.
7. Within 5 seconds the **scheduler** claims the new monitor and runs its first check.

## 4. One check, traced: what the scheduler does

1. **`scheduler.js → tick()`** loops while fewer than `CHECK_CONCURRENCY` checks are running, calling `claimDueMonitor()`.
2. **`check.service.js → claim()`** is one `findOneAndUpdate`: *find* an unpaused monitor whose `nextCheckAt` has passed and whose lease (`lockedUntil`) has expired, and in the same atomic operation *set* a new lease and the next run time. Two workers can never both get the same monitor.
3. **`checker.js → runCheck()`** re-checks the URL against the SSRF rules, sends the request with a timeout and `redirect: 'manual'`, and returns `{ ok, statusCode, responseMs, error }`. It never throws.
4. **`check.service.js → recordResult()`** asks `decideTransition()` for the new state, updates the monitor and releases the lease, saves the check, then calls `applyTransition()`.
5. **`incident.service.js → applyTransition()`** opens, updates or resolves the incident. A unique partial index guarantees there is never more than one open incident per monitor.

## 5. Module map

| Module | Responsibility | Key files |
|---|---|---|
| `auth` | Register, login, logout, session cookie | `auth.service.js` (bcrypt, JWT), `auth.cookie.js` (cookie settings) |
| `users` | User model | `user.model.js` |
| `monitors` | Monitor CRUD, limits, SSRF check on save | `monitor.service.js` |
| `checks` | Running checks and their history | `checker.js` (HTTP), `check.service.js` (lease, record) |
| `incidents` | Outage state machine and incident records | `incident.logic.js` (pure), `incident.service.js` |
| `stats` | Uptime / latency numbers and series | `stats.service.js` (aggregations), `stats.logic.js` (pure) |
| `worker` | Background loop | `scheduler.js` |
| `utils` | Shared helpers | `urlSafety.js` (SSRF), `AppError.js`, `schemas.js` (ObjectId rule) |

Frontend: `api/` talks to the server · `hooks/queries.js` holds every data fetch and mutation (React Query) · `components/ui/` are generic building blocks · `components/monitors|charts|incidents/` are feature pieces · `pages/` assemble them.

## 6. Questions you will probably be asked

| Question | Short answer | Where |
|---|---|---|
| How do you stop a site being checked twice at once? | An atomic `findOneAndUpdate` claims it and sets a lease in the same operation | `check.service.js → claim` |
| What if a check hangs? | `AbortSignal.timeout(timeoutMs)`; the lease also expires after timeout + 5 s, so the monitor is never stuck | `checker.js`, `check.service.js` |
| When does an incident open and close? | After `failureThreshold` consecutive failures; closes on the first success | `incident.logic.js` |
| Why not open an incident on the first failure? | One blip (a dropped packet) would cause false alarms; the threshold is configurable down to 1 | `incident.logic.js` |
| How can there never be two open incidents? | Unique partial index on `{ monitor }` where `isOpen: true`, plus handling of the duplicate-key error | `incident.model.js`, `incident.service.js → openIncident` |
| How is uptime calculated? | Passed checks ÷ total checks in the range, using a MongoDB `$facet` aggregation | `stats.service.js` |
| What is SSRF and how do you prevent it? | Making the server request internal addresses on an attacker's behalf. Hostnames are resolved and private/loopback/metadata IPs rejected, on save and before every check; redirects aren't followed | `utils/urlSafety.js` |
| Why a cookie and not localStorage for the JWT? | `httpOnly` cookies can't be read by injected scripts (XSS) | `auth/auth.cookie.js` |
| Why 404 instead of 403 for other users' monitors? | Doesn't reveal that the ID exists | `monitor.service.js → getMonitor` |
| How do old checks get deleted? | TTL index on `checkedAt`, MongoDB removes them after 30 days | `check.model.js` |
| How does the UI stay live? | React Query refetches every 10 s and after every change | `client/src/hooks/queries.js` |
| How did you test the scheduler without mocks? | Real in-memory MongoDB plus a real local HTTP server that can be switched up/down | `server/tests/integration/scheduler.test.js`, `scripts/flaky-target.js` |
| How would it scale? | The lease already allows many workers; next steps are a job queue, multi-region confirmation and notifications | README → Scaling |
