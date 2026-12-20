# PulseCheck

Uptime and incident monitoring built on the MERN stack. Add the URLs or APIs you care about; PulseCheck checks each one on its own schedule, records response time and status, opens an incident after repeated failures and resolves it automatically on recovery.

> Work in progress — full documentation is added as features land. Architecture and build plan: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Quick start

```bash
npm install
cp server/.env.example server/.env   # then set JWT_SECRET
npm run dev:api                      # API on http://localhost:5050
npm test -w server
```
