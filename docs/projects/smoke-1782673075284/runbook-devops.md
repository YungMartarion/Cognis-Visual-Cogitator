# DevOps runbook — Smoke 1782673075284

**Project:** Smoke 1782673075284  
**Task:** DevOps setup (CI, containers, deployment)  
**Date:** 2026-06-28  
**Related:** [architecture.md](./architecture.md) · [ADR-002 simulated executor](./adrs/002-simulated-executor-ci-default.md)

---

## 1. CI pipeline

GitHub Actions workflow: [`.github/workflows/ci.yml`](../../../.github/workflows/ci.yml)

Triggers on **push** and **pull_request** to `main`.

### Job matrix (single job: `verify`)

| Step | Command | Tier | Purpose |
|------|---------|------|---------|
| Infra | `docker compose up -d postgres redis` | A | Postgres + Redis (ports 55432 / 56379) |
| Schema | `npm run db:push && npm run db:generate` | A | Apply Prisma schema |
| Lint | `npm run lint` | A | ESLint (Next core-web-vitals) |
| Typecheck | `npm run typecheck` | A | `tsc --noEmit` |
| Build | `npm run build` | A | Prisma generate + Next production build |
| Discovery (disk) | `npm run smoke:discovery` | B | Intent parsing + artifact index for `Smoke 1782673075284` |
| Runtime | `npm run start` + `npm run worker` | A | App :3000, worker (BullMQ + Socket.IO :3001) |
| Health wait | `npm run ci:wait-health` | A | Poll `GET /api/health` until `status: ok` |
| Backend smoke | `npm run smoke:backend` | A | HTTP endpoints without worker wait |
| Tier A E2E | `npm run smoke` | A | Plan → approve → ≥1 task `DONE` (simulated executor) |
| Discovery (DB/API) | `npm run smoke:discovery -- --db --api` | B | Gate round-trip + discovery API (uses latest project from smoke) |

**Not in CI (by design):**

- `npm run spike:validate` — manual post-G2 (see spike-report §6)
- Cursor SDK live runs — Tier C / ADR-002
- Auto-approve G1/G2 discovery gates — manual operator flow

### CI environment

Workflow sets test credentials inline (no secrets required). Key vars:

| Variable | CI value |
|----------|----------|
| `DATABASE_URL` | `postgresql://cvw:cvw_dev@localhost:55432/...` |
| `REDIS_URL` | `redis://localhost:56379` |
| `SMOKE_TIMEOUT_MS` | `180000` (3 min — headroom for cold worker) |
| `SMOKE_PROJECT_NAME` | `Smoke 1782673075284` |
| `SMOKE_PROJECT_SLUG` | `smoke-1782673075284` |
| `CURSOR_API_KEY` | empty (simulated executor) |

On failure, web/worker logs upload as GitHub Actions artifacts.

---

## 2. Local CI verification

Mirror the pipeline before pushing to `main`:

```bash
npm ci
npm run docker:up
npm run db:push
npm run db:generate
npm run lint
npm run typecheck
npm run build
npm run smoke:discovery

# Two terminals (or dev:all):
npm run start          # terminal 1
npm run worker         # terminal 2

npm run ci:wait-health
npm run smoke:backend
npm run smoke
npm run smoke:discovery -- --db --api
```

**TB-0 checklist (W0 preconditions):**

1. Docker Desktop running
2. `docker compose up -d` — Postgres + Redis healthy
3. `npm run db:push` — schema applied
4. **Worker must be running** before `npm run smoke` — smoke FAILs fast if no task reaches `DONE` (constraint C3)
5. `GET /api/health` → `{ "status": "ok", "checks": { "database": true, "redis": true } }`

---

## 3. Containers

### Development infra (Postgres + Redis only)

```bash
npm run docker:up    # docker compose up -d
npm run docker:down
```

File: [`docker-compose.yml`](../../../docker-compose.yml) — maps **55432** (Postgres) and **56379** (Redis) to avoid local port clashes.

### Production-style stack (web + worker + infra)

```bash
cp .env.example .env   # set AUTH_SECRET, ADMIN_PASSWORD, etc.
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

| Image | Dockerfile | Port | Role |
|-------|------------|------|------|
| `web` | `Dockerfile` | 3000 | Next.js standalone server |
| `worker` | `Dockerfile.worker` | 3001 | Orchestration + projections + Socket.IO |
| `postgres` | `postgres:16-alpine` | 5432 (internal) | Event store + read models |
| `redis` | `redis:7-alpine` | 6379 (internal) | BullMQ + pub/sub |

**First deploy:** run schema push against the containerized Postgres:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec web npx prisma db push
```

Next.js uses `output: "standalone"` in [`next.config.ts`](../../../next.config.ts) for minimal production images.

---

## 4. Deployment notes

Production deployment is **out of MVP scope** (requirements §10). This runbook covers:

- Repeatable CI on `main`
- Container images for staging / internal hosting
- Operational checks aligned with smoke acceptance

### Recommended production checklist

| Item | Action |
|------|--------|
| Secrets | Rotate `AUTH_SECRET`, `ADMIN_PASSWORD`; never commit `.env` |
| Database | Use managed Postgres; run `prisma db push` or migrations before web rollout |
| Redis | Managed Redis or co-located container with persistence |
| Worker | Always co-deploy with web — orchestration requires BullMQ consumer |
| Socket.IO | Set `NEXT_PUBLIC_SOCKET_URL` to publicly reachable worker port |
| Telegram | Webhook mode (`TELEGRAM_POLLING=false`); register webhook to `/api/telegram/webhook` |
| Cursor SDK | Optional; unset `CURSOR_API_KEY` for demo/smoke parity |
| Health | Load balancer should probe `GET /api/health` (503 when DB/Redis down) |
| Halt | If system halted, run `/resume` (Telegram) or resume via UI before waves queue |

### Rollback

1. Redeploy previous web + worker image tags
2. Postgres is append-only events — schema rollback requires manual Prisma migration
3. Re-run `npm run smoke` against the rolled-back stack to confirm orchestration

---

## 5. Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| Smoke timeout, 0 DONE | Worker not running | Start `npm run worker`; check BullMQ logs |
| Health `degraded` | Postgres/Redis down or wrong ports | `docker compose ps`; verify `DATABASE_URL` / `REDIS_URL` |
| CI smoke:discovery `--db` fails | No project in DB | Run `npm run smoke` first (creates latest project) |
| Build fails on Prisma EPERM (Windows) | File lock on query engine | Stop dev/worker processes; retry `npm run build` |
| Discovery docs not indexed | Wrong slug folder | Ensure `docs/projects/smoke-1782673075284/` exists |
| Tasks stuck after G2 | System halted | Resume system before `queueWave` |

---

## 6. Acceptance mapping

| Acceptance criterion | Deliverable |
|---------------------|-------------|
| Pipeline runs green on `main` | `.github/workflows/ci.yml` — lint, typecheck, build, smoke suite |
| CI, containers, deployment config | Dockerfiles, `docker-compose.prod.yml`, this runbook |
| Stack preconditions (TB-0) | §2 local verification + health checklist |

---

## 7. Open questions

1. **Managed hosting target** — No cloud provider pinned yet; Docker Compose prod file is provider-agnostic.
2. **Prisma migrations** — Repo uses `db:push` today; production may need `prisma migrate deploy` once migration history is established.
3. **CI on PRs from forks** — Workflow uses public infra only; no secrets required for current matrix.
4. **Docker image build in CI** — Images are validated locally / on deploy; optional future job to `docker build` both Dockerfiles on every push.

---

*DevOps deliverable — Smoke 1782673075284 · W0 / default-plan task «DevOps setup»*
