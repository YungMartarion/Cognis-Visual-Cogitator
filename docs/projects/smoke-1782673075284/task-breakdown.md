# Task breakdown — Smoke 1782673075284

**Status:** Ready for G2 approval  
**Author:** Architect agent  
**Date:** 2026-06-28  
**Architecture:** [architecture.md](./architecture.md) · **Waves:** [wave-plan.md](./wave-plan.md)

---

## Summary

| Wave | Theme | Tier | Tasks | Owner focus |
|------|-------|------|-------|-------------|
| W0 | Preconditions | A | TB-0 | Operator / DevOps |
| W1 | Smoke E2E path | A | TB-1 – TB-5 | Backend, QA |
| W2 | Discovery gates & docs | B | TB-6 – TB-11 | PM, Architect, Orchestrator |
| W3 | Observability | B | TB-12 – TB-14 | Frontend, Fullstack |
| W4 | Validation sign-off | B | TB-15 – TB-17 | QA, Tech Lead, Operator |

Tier C items listed as **TB-C** (not scheduled).

---

## Wave 0 — Preconditions

### TB-0 — Runtime stack up

| Field | Value |
|-------|-------|
| **Owner** | Operator |
| **Status** | Manual |
| **Acceptance** | App :3000, orchestration worker, Postgres, Redis running |

**Verify:** `GET /api/health` → `{ status: "ok" }`

---

## Wave 1 — Smoke E2E path (Tier A)

### TB-1 — Health check endpoint

| Field | Value |
|-------|-------|
| **Owner** | Backend |
| **Status** | Done (platform) |
| **Module** | `src/app/api/health/route.ts` |
| **Acceptance** | Smoke script first hop; returns ok status |

---

### TB-2 — Project bootstrap API

| Field | Value |
|-------|-------|
| **Owner** | Backend |
| **Status** | Done (platform) |
| **Module** | `src/app/api/projects/route.ts` |
| **Acceptance** | POST creates project, seeds agents + board; name `Smoke <timestamp>` |

**Verify:** US-O1 — smoke creates project without manual UI

---

### TB-3 — Default plan generation

| Field | Value |
|-------|-------|
| **Owner** | Backend |
| **Status** | Done (platform) |
| **Module** | `src/lib/orchestration/orchestrator.ts` (`buildDefaultPlan`) |
| **Acceptance** | Discovery + Implementation + Quality epics; DAG dependencies |

**Verify:** POST `/api/projects/:id/plan` → task count matches default plan

---

### TB-4 — Plan approval → wave queue

| Field | Value |
|-------|-------|
| **Owner** | Backend |
| **Status** | Done (platform) |
| **Module** | `src/lib/approvals/service.ts`, `src/lib/orchestration/wave.ts` |
| **Acceptance** | Approve pending approval with `executionMode: "DAG"` queues first runnable tasks |

**Verify:** `WaveQueued` event after smoke approval step

---

### TB-5 — Smoke E2E script

| Field | Value |
|-------|-------|
| **Owner** | QA / Tech Lead |
| **Status** | Done (platform) |
| **Module** | `scripts/smoke-mvp.ts` |
| **Acceptance** | Exits 0 when `lifecycleCounts.DONE > 0` within `SMOKE_TIMEOUT_MS`; exits non-zero on timeout |

**Verify:** `npm run smoke` — US-O1, G4

---

## Wave 2 — Discovery gates & docs (Tier B)

### TB-6 — Requirements brief (G1)

| Field | Value |
|-------|-------|
| **Owner** | PM |
| **Status** | Done |
| **Deliverable** | [requirements-brief.md](./requirements-brief.md) |
| **Acceptance** | File on disk; G1 state **ready**; `canApproveG1` true |

**Verify:** Discovery panel shows G1 ready

---

### TB-7 — Architecture package (G2)

| Field | Value |
|-------|-------|
| **Owner** | Architect |
| **Status** | Done (this deliverable) |
| **Deliverables** | `architecture.md`, `task-breakdown.md`, `adrs/` (≥1 ADR) |
| **Acceptance** | G2 state **ready** after G1 approved; `canApproveG2` true |

**Verify:** US-A1 — all G2 files on disk

---

### TB-8 — Wave plan document

| Field | Value |
|-------|-------|
| **Owner** | Orchestrator |
| **Status** | Done |
| **Deliverable** | [wave-plan.md](./wave-plan.md) |
| **Acceptance** | Waves, role routing, checkpoints aligned with default plan |

**Verify:** US-R1

---

### TB-9 — Discovery service integration

| Field | Value |
|-------|-------|
| **Owner** | Backend |
| **Status** | Done (platform) |
| **Module** | `src/lib/projects/discovery.ts` |
| **Acceptance** | Slug `smoke-1782673075284` resolves; gate states correct |

**Verify:** `getProjectDiscoveryStatus(projectId)`

---

### TB-10 — Operator G1 approval

| Field | Value |
|-------|-------|
| **Owner** | Operator |
| **Status** | Pending operator action |
| **Acceptance** | `MemoryEntry` `gate:g1` with `approved: true` |

**Verify:** US-O2 — `approve requirements` or in-app Approve G1

---

### TB-11 — Operator G2 approval

| Field | Value |
|-------|-------|
| **Owner** | Operator |
| **Status** | Pending (after TB-7 on disk + TB-10) |
| **Acceptance** | `gate:g2` approved; optional `queueWave` for implementation tasks |

**Verify:** US-O2 — `approve architecture` or in-app Approve G2

---

## Wave 3 — Observability (Tier B)

### TB-12 — Project page lifecycle counts

| Field | Value |
|-------|-------|
| **Owner** | Frontend |
| **Status** | Done (platform) |
| **Module** | `src/app/projects/[id]/page.tsx` |
| **Acceptance** | `lifecycleCounts` updates during smoke poll — US-O3 |

---

### TB-13 — Discovery panel on project page

| Field | Value |
|-------|-------|
| **Owner** | Frontend |
| **Status** | Done (platform) |
| **Module** | `src/components/discovery/discovery-panel.tsx` |
| **Acceptance** | G1/G2 badges, doc checklist, approve buttons |

---

### TB-14 — Mission Control + Floor Comms

| Field | Value |
|-------|-------|
| **Owner** | Fullstack |
| **Status** | Done (platform) |
| **Module** | `MissionControlLive`, `office-comms-panel.tsx` |
| **Acceptance** | Wave/task activity visible during smoke run — G5 |

**Verify:** Worker + Socket.IO running

---

## Wave 4 — Validation sign-off (Tier B)

### TB-15 — Discovery smoke script

| Field | Value |
|-------|-------|
| **Owner** | QA |
| **Status** | Done (platform) |
| **Module** | `scripts/smoke-discovery.ts` |
| **Acceptance** | Intent + disk index pass; `--db` / `--api` optional |

**Verify:** `npm run smoke:discovery` — US-T1

---

### TB-16 — Artifact disk index

| Field | Value |
|-------|-------|
| **Owner** | Backend |
| **Status** | Done (platform) |
| **Module** | `src/lib/projects/artifact-index.ts` |
| **Acceptance** | ≥ 4 markdown files indexed for this project slug |

---

### TB-17 — Full smoke PASS confirmation

| Field | Value |
|-------|-------|
| **Owner** | Operator / QA |
| **Status** | Pending |
| **Acceptance** | `npm run smoke` exit 0; ≥1 DONE; G1+G2 approved; requirements §7 metrics met |

---

## Tier C backlog (deferred)

| ID | Task | Notes |
|----|------|-------|
| TB-C1 | Mandatory Cursor SDK for smoke PASS | Requirements Q4 default: no |
| TB-C2 | Auto-approve G1/G2 in smoke script | Requirements Q1 default: manual |
| TB-C3 | Auto-delete smoke projects post-PASS | Requirements Q3 default: persist |
| TB-C4 | Require full Discovery epic DONE | Requirements Q2 default: 1 task |
| TB-C5 | Tighten G2 readiness to `.every()` on G2_FILES | Architecture AQ2 |

---

## Dependency graph

```mermaid
flowchart LR
  TB0[TB-0 Stack] --> TB5[TB-5 Smoke script]
  TB1[TB-1 Health] --> TB5
  TB2[TB-2 Projects] --> TB3[TB-3 Plan]
  TB3 --> TB4[TB-4 Approve wave]
  TB4 --> TB5
  TB6[TB-6 G1 brief] --> TB10[TB-10 G1 approve]
  TB6 --> TB7[TB-7 G2 package]
  TB6 --> TB8[TB-8 Wave plan]
  TB10 --> TB11[TB-11 G2 approve]
  TB7 --> TB11
  TB9[TB-9 Discovery svc] --> TB10
  TB9 --> TB11
  TB5 --> TB17[TB-17 PASS]
  TB11 --> TB17
  TB15[TB-15 Discovery smoke] --> TB17
```

---

## Definition of done (project)

- [x] TB-6 — requirements brief on disk
- [x] TB-8 — wave plan on disk
- [x] TB-7 — architecture package on disk (this deliverable)
- [ ] TB-10, TB-11 — operator approved G1 and G2
- [ ] TB-17 — `npm run smoke` PASS on fresh run
- [ ] No Tier C work blocking smoke validation

---

*End of task breakdown — Smoke 1782673075284*
