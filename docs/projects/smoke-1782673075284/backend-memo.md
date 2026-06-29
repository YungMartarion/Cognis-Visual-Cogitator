# Backend memo — Smoke 1782673075284

**Status:** Backend implementation deliverable  
**Author:** Backend (BACKEND)  
**Date:** 2026-06-28  
**Task:** Backend implementation — APIs, data layer, and orchestration hooks  
**Acceptance:** Backend endpoints pass smoke tests

---

## Summary

Backend endpoints for the smoke control plane are implemented and verified. All routes exercised by `npm run smoke:backend` return expected shapes and status codes against the live app on `:3000`.

Slug resolution for disk-first discovery is consolidated in `src/lib/projects/slug.ts` so discovery gates and the artifact index resolve the same `docs/projects/<slug>/` folder (including fuzzy match for pre-seeded smoke folders).

---

## Endpoint inventory

| Method | Path | Purpose | Smoke coverage |
|--------|------|---------|----------------|
| GET | `/api/health` | Postgres + Redis liveness | ✅ |
| GET | `/api/system/status` | Halt state, queue depth | ✅ |
| GET | `/api/mission-control/stats` | Queue, approvals, executor | ✅ |
| GET | `/api/mission-control/discovery` | Cross-project gate overview | ✅ |
| GET | `/api/projects` | List projects | ✅ |
| POST | `/api/projects` | Create project + seed agents | ✅ |
| GET | `/api/projects/:id` | Detail + `taskGraph.lifecycleCounts` | ✅ |
| DELETE | `/api/projects/:id` | Disposable cleanup | ✅ |
| POST | `/api/projects/:id/plan` | Default plan generation | ✅ |
| GET | `/api/projects/:id/board` | Kanban columns | ✅ |
| POST | `/api/projects/:id/request-approval` | Plan approval request | ✅ |
| GET | `/api/projects/:id/discovery` | G1/G2 gate state | ✅ |
| POST | `/api/projects/:id/discovery` | Approve G1/G2 | ✅ (`smoke:discovery --api`) |
| GET | `/api/projects/:id/docs` | Disk artifact index | ✅ |
| GET | `/api/approvals?status=PENDING` | Pending approval list | ✅ |

---

## Data layer modules

| Module | Path | Role |
|--------|------|------|
| Discovery service | `src/lib/projects/discovery.ts` | G1/G2 readiness, gate approval, `queueWaveAfter` hook |
| Slug resolution | `src/lib/projects/slug.ts` | Shared fuzzy slug → `docs/projects/<slug>/` |
| Artifact index | `src/lib/projects/artifact-index.ts` | Disk walk, doc kind inference |
| Project service | `src/lib/projects/service.ts` | CRUD, agent seeding |
| Orchestration halt | `src/lib/orchestration/halt.ts` | System-wide pause/resume |
| Wave engine | `src/lib/orchestration/wave.ts` | Runnable task selection after approval |

---

## Verification

```bash
# Backend HTTP smoke (no worker wait)
npm run smoke:backend

# Discovery gate round-trip via API
npm run smoke:discovery -- --api

# Full gate round-trip via Prisma
npm run smoke:discovery -- --db
```

**Results (2026-06-28):**

- `smoke:backend` — **PASS** (health, system status, mission control, project lifecycle, discovery, docs index for `Smoke 1782673075284` with 9 docs)
- `smoke:discovery --api` — **PASS** (G1 approve via POST, persisted state)

---

## Changes delivered

1. **Unified slug resolution** — `resolveProjectDocsSlug()` in `slug.ts` replaces duplicate logic in `discovery.ts`; artifact index now uses the same resolver.
2. **Smoke script defaults** — `smoke-backend.ts` and `smoke-discovery.ts` default to `Smoke 1782673075284`.
3. **Doc count assertion** — `smoke:backend` checks ≥4 docs for the named smoke project (`SMOKE_PROJECT_NAME`).

---

## Open questions

| ID | Question | Recommendation |
|----|----------|----------------|
| OQ-B1 | Add `smoke:backend` to CI alongside `smoke`? | Yes — fast HTTP-only gate without worker poll |
| OQ-B2 | Expose `/api/system/halt` in smoke suite? | Defer — operator-only; covered by unit/integration later |
| OQ-B3 | Persist backend-memo to DB artifacts on simulated BACKEND runs? | Optional — disk doc sufficient for smoke trail |

---

*End of backend memo — Smoke 1782673075284*
