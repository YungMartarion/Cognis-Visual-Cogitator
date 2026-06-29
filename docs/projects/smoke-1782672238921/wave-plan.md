# Wave plan — Smoke 1782672238921

**Status:** Orchestrator submission (G2 package component)  
**Author:** Root Orchestrator  
**Date:** 2026-06-28  
**Requirements:** [requirements-brief.md](./requirements-brief.md) · **Tasks:** [task-breakdown.md](./task-breakdown.md) · **Architecture:** [architecture.md](./architecture.md)

---

## Overview

Waves align with [task-breakdown.md](./task-breakdown.md) **W0–W4** for smoke validation (Tier A + B). A second lens maps the **default orchestrator plan** (`buildDefaultPlan`) roles and dependencies onto those waves — satisfying US-R1.

| Wave | Theme | Tier | TB range | Primary roles |
|------|-------|------|----------|---------------|
| **W0** | Preconditions | A | TB-0 | Operator |
| **W1** | Smoke E2E path | A | TB-1 – TB-5 | Backend, QA |
| **W2** | Discovery gates & docs | B | TB-6 – TB-11 | PM, Architect, **ORCHESTRATOR**, Operator |
| **W3** | Observability | B | TB-12 – TB-14 | Frontend, Fullstack |
| **W4** | Validation sign-off | B | TB-15 – TB-17 | QA, Tech Lead, Operator |

```mermaid
flowchart LR
  W0[W0 Preconditions] --> W1[W1 Smoke E2E]
  W1 --> W2[W2 Discovery]
  W2 --> W3[W3 Observability]
  W3 --> W4[W4 Validation]
  W4 --> DONE[Smoke complete]
```

Tier C backlog (TB-C1–C5) is **not scheduled** — see task-breakdown §Tier C.

---

## Wave 0 — Preconditions

**Goal:** Runtime stack ready before smoke script runs.

| Order | TB | Task | Role |
|-------|-----|------|------|
| 1 | TB-0 | Runtime stack up | **Operator** |

**Checkpoint:** `GET /api/health` → `{ status: "ok" }`; worker, Postgres, Redis running.

---

## Wave 1 — Smoke E2E path (Tier A)

**Goal:** `npm run smoke` exits 0 with `lifecycleCounts.DONE ≥ 1` within `SMOKE_TIMEOUT_MS`.

| Order | TB | Task | Role | Parallel |
|-------|-----|------|------|----------|
| 1 | TB-1 | Health check endpoint | **Backend** | platform done |
| 2 | TB-2 | Project bootstrap API | **Backend** | after TB-1 |
| 3 | TB-3 | Default plan generation | **Backend** | after TB-2 |
| 4 | TB-4 | Plan approval → wave queue | **Backend** | after TB-3 |
| 5 | TB-5 | Smoke E2E script | **QA** / **Tech Lead** | after TB-4 |

**Default-plan touchpoint:** Wave queues first runnable DAG tasks — typically **Requirements intake** (**PM**) completes as the first `DONE`, satisfying Tier A.

**Checkpoint**

```bash
npm run smoke
# Expect: exit 0, lifecycleCounts.DONE >= 1
```

**Exit criteria:** US-O1, G1–G4 (requirements §2).

---

## Wave 2 — Discovery gates & docs (Tier B)

**Goal:** G1/G2 discovery package on disk; operator approves gates.

| Order | TB | Task | Role | Parallel |
|-------|-----|------|------|----------|
| 1 | TB-6 | Requirements brief (G1) | **PM** | — |
| 2 | TB-7 | Architecture package (G2) | **ARCHITECT** | with TB-8 |
| 3 | TB-8 | Wave plan document | **ORCHESTRATOR** | with TB-7 |
| 4 | TB-9 | Discovery service integration | **Backend** | platform done |
| 5 | TB-10 | Operator G1 approval | **Operator** | after TB-6 |
| 6 | TB-11 | Operator G2 approval | **Operator** | after TB-7 + TB-10 |

**G2 disk artifacts**

| File | Owner role |
|------|------------|
| `requirements-brief.md` | PM |
| `architecture.md` | ARCHITECT |
| `task-breakdown.md` | ARCHITECT |
| `wave-plan.md` | ORCHESTRATOR |
| `adrs/*.md` | ARCHITECT (≥1) |

**Orchestrator routing (TB-8 / this deliverable)**

| Role | W2 responsibility |
|------|---------------------|
| **ORCHESTRATOR** | Wave sequencing, default-plan DAG mapping (§ below), checkpoints |
| **ARCHITECT** | Architecture, task breakdown, ADRs |
| **PM** | Requirements brief; brief updates if operator answers §8 open questions |
| **Operator** | Approve G1 then G2 (`approve requirements` / `approve architecture`) |

**Checkpoint**

```bash
npm run smoke:discovery
npm run smoke:discovery -- --db
```

**Exit criteria:** US-A1, US-R1, US-O2; `canApproveG2` true after G1 approved + all G2 files on disk.

---

## Wave 3 — Observability (Tier B)

**Goal:** Operator sees lifecycle and discovery state during smoke runs (G5).

| Order | TB | Task | Role | Parallel |
|-------|-----|------|------|----------|
| 1 | TB-12 | Project page lifecycle counts | **Frontend** | platform done |
| 2 | TB-13 | Discovery panel on project page | **Frontend** | parallel |
| 3 | TB-14 | Mission Control + Floor Comms | **Fullstack** | parallel |

**Checkpoint:** Project page `lifecycleCounts` update during smoke poll (US-O3); Discovery panel shows G1/G2 badges; worker + Socket.IO running.

---

## Wave 4 — Validation sign-off (Tier B)

**Goal:** Automated proof + operator confirmation of requirements §7 metrics.

| Order | TB | Task | Role | Parallel |
|-------|-----|------|------|----------|
| 1 | TB-15 | Discovery smoke script | **QA** | — |
| 2 | TB-16 | Artifact disk index | **Backend** | parallel |
| 3 | TB-17 | Full smoke PASS confirmation | **Operator** / **QA** | after TB-5, TB-11, TB-15 |

**Checkpoint**

```bash
npm run smoke
npm run smoke:discovery
npx tsc --noEmit
```

**Exit criteria:** TB-17 — smoke PASS; G1+G2 approved; ≥4 indexed markdown files; US-T1.

---

## Default plan → wave mapping (US-R1)

Tasks from `buildDefaultPlan` with role assignments and wave placement:

```mermaid
flowchart TD
  RI[Requirements intake — PM]
  OW[Orchestration & wave plan — ORCHESTRATOR]
  RA[Requirements & architecture — ARCHITECT]
  OR[Options research — RESEARCHER]
  TS[Technical spike — TECH_LEAD]
  BE[Backend — BACKEND]
  FE[Frontend — FRONTEND]
  FS[Fullstack integration — FULLSTACK]
  DO[DevOps setup — DEVOPS]
  QA[QA verification — QA]
  CR[Code review — REVIEWER]
  DC[Documentation — DOCS]

  RI --> OW
  RI --> RA
  RA --> OR
  RA --> BE
  RA --> FE
  RA --> TS
  OR --> TS
  BE --> FS
  FE --> FS
  TS --> DO
  BE --> QA
  FE --> QA
  FS --> QA
  QA --> CR
  CR --> DC
```

| Default-plan task | Role | Smoke wave | Notes |
|-------------------|------|------------|-------|
| Requirements intake | **PM** | W1 / W2 (TB-6) | First `DONE` for Tier A |
| Orchestration & wave plan | **ORCHESTRATOR** | W2 (TB-8) | This document |
| Requirements & architecture | **ARCHITECT** | W2 (TB-7) | G2 package |
| Options research | **RESEARCHER** | Post-G2 | Not required for smoke PASS |
| Technical spike | **TECH_LEAD** | Post-G2 | `spike:validate` in W4 |
| Backend implementation | **BACKEND** | W1 platform (TB-1–4) | Platform already delivers |
| Frontend implementation | **FRONTEND** | W3 (TB-12–13) | Observability surfaces |
| Fullstack integration | **FULLSTACK** | W3 (TB-14) | Floor Comms wiring |
| DevOps setup | **DEVOPS** | W0 (TB-0) | Stack preconditions |
| QA verification | **QA** | W1 (TB-5), W4 (TB-15) | Smoke scripts |
| Code review | **REVIEWER** | Auto (MVP stub) | `request-review` auto-pass |
| Documentation | **DOCS** | W2 | Discovery docs on disk |

**DAG execution:** After G2 approval (TB-11), `queueWave` enqueues any remaining `APPROVED` default-plan tasks whose blocking tasks are `DONE`. For smoke Tier A+B, platform tasks in W1–W4 cover acceptance without mandatory post-G2 implementation waves.

---

## Post-G2 orchestration

When G2 is approved (`approveDiscoveryGate(g2)` with `queueWaveAfter: true`):

1. `ApprovalGranted` event emitted  
2. `queueWave(projectId)` selects runnable `APPROVED` tasks  
3. Worker assigns agents per role table above  
4. Post-G2 default-plan tasks (research, spike, implementation) run only if still `APPROVED` and dependencies satisfied — **optional for smoke PASS** (requirements Q2 default: 1 task DONE)

---

## Risk register

| Risk | Mitigation | Wave |
|------|------------|------|
| Worker not running | TB-0 checklist; smoke FAILs fast | W0, W1 |
| 120 s timeout | `SMOKE_TIMEOUT_MS` env | W1 |
| G1/G2 manual gate blocks CI | TB-C2 deferred; `smoke:discovery` for CI | W2 |
| Simulated vs live executor | ADR-002 | W2 |
| Canceled tasks block DAG | Operator re-approves before post-G2 queue | W2 |
| System halted | Resume before `queueWave` | W3–W4 |

---

## Operator actions by wave

| Wave | Operator action |
|------|-----------------|
| W0 | Start app, worker, Postgres, Redis |
| W1 | Run `npm run smoke`; confirm PASS |
| W2 | Approve G1 (TB-10); approve G2 (TB-11) |
| W3 | Observe project page + Mission Control during run |
| W4 | Confirm TB-17 checklist; discard project if desired |

---

## Open questions (requirements §8)

| # | Question | Default | Wave |
|---|----------|---------|------|
| Q1 | Auto-approve G1/G2 in CI? | Manual | W2 |
| Q2 | Minimum DONE count | 1 task | W1 |
| Q3 | Persist smoke projects | Persist | W4 |
| Q4 | Require `CURSOR_API_KEY` | No | Post-G2 |

---

*End of wave plan — Smoke 1782672238921*
