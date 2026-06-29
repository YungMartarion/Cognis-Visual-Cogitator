# Architecture — Smoke 1782673075284

**Status:** Ready for G2 approval  
**Author:** Architect agent  
**Date:** 2026-06-28  
**Parent:** [Requirements brief](./requirements-brief.md) · [Platform architecture](../../architecture.md)

---

## 1. Problem & scope

Cognis Visual Cogitator orchestrates multi-agent work through plan → approval → wave → execute → review. Regressions in any hop can pass local dev but fail CI or operator demos. **Smoke 1782673075284** is the disposable validation project created by `npm run smoke` that proves the control plane still delivers at least one task to `DONE` within `SMOKE_TIMEOUT_MS`, while exercising discovery gates G1/G2 and disk-first artifact indexing.

This architecture covers **Tier A + B** only. Tier C (mandatory live Cursor SDK edits) is deferred — see [ADR-001](./adrs/001-smoke-tiered-validation-scope.md).

| In scope (Tier A/B) | Out of scope (Tier C+) |
|---------------------|------------------------|
| `npm run smoke` E2E path | Production deployment |
| Default plan generation + DAG execution | Multi-workspace / RBAC |
| G1/G2 discovery gates + disk docs | Telegram webhook ingress |
| Simulated executor completion signal | Mandatory `CURSOR_API_KEY` for PASS |
| Mission Control + project page observability | Performance benchmarking beyond timeout |
| `smoke:discovery` gate round-trip | Auto-delete smoke projects post-PASS |

**Current project state (2026-06-28):** Requirements intake **DONE** (TB-6); Orchestration & wave plan **DONE** (TB-8); this G2 package completes TB-7.

---

## 2. System context

```mermaid
flowchart TB
  subgraph operator["Operator / CI"]
    SMOKE[scripts/smoke-mvp.ts]
    DISC_SMOKE[scripts/smoke-discovery.ts]
    UI[Discovery panel / project page]
  end

  subgraph api["Next.js API (:3000)"]
    HEALTH[/api/health]
    PROJ[/api/projects]
    PLAN[/api/projects/:id/plan]
    APPR[/api/approvals]
    DISC_API[/api/projects/:id/discovery]
  end

  subgraph orchestration["Orchestration plane"]
    ORCH[orchestrator.ts]
    WAVE[wave.ts]
    EXEC[agent-executor.ts]
    WORKER[orchestration worker]
  end

  subgraph discovery["Discovery (Tier B)"]
    DISC_SVC[discovery.ts]
    INDEX[artifact-index.ts]
  end

  subgraph persistence["Persistence"]
    PG[(Postgres / Prisma)]
    REDIS[(Redis / BullMQ)]
    DISK[docs/projects/smoke-1782673075284/]
  end

  subgraph observability["Observability"]
    PROJ_W[projections worker]
    RT[Socket.IO]
    MC[Mission Control]
  end

  SMOKE --> HEALTH
  SMOKE --> PROJ --> PLAN --> APPR
  APPR --> WAVE
  WAVE --> REDIS --> WORKER --> ORCH --> EXEC
  EXEC --> DISK
  EXEC --> PG
  DISC_SVC --> DISK
  DISC_SVC --> PG
  INDEX --> DISK
  UI --> DISC_API --> DISC_SVC
  ORCH --> PROJ_W --> RT --> MC
  DISC_SMOKE --> DISC_SVC
```

**Boundary rule:** The smoke script is a **thin HTTP client** — it does not bypass approval or discovery gates. Discovery document content is authored by agents on disk; the discovery service only reads readiness and stores gate approval in `MemoryEntry`. See [ADR-003](./adrs/003-disk-first-discovery-gates.md).

---

## 3. Module map & boundaries

| Module | Path | Owns | Does not own |
|--------|------|------|--------------|
| **Smoke E2E** | `scripts/smoke-mvp.ts` | Health → create → plan → approve → poll `DONE` | Task execution, doc authoring |
| **Discovery smoke** | `scripts/smoke-discovery.ts` | Intent fixtures, disk index, optional `--db`/`--api` gate tests | Project creation |
| **Project API** | `src/app/api/projects/*` | CRUD, plan trigger, lifecycle counts | Agent execution |
| **Approvals** | `src/lib/approvals/service.ts` | Plan approval gate before first wave | G1/G2 discovery gates |
| **Orchestrator** | `src/lib/orchestration/orchestrator.ts` | `buildDefaultPlan`, `runAgent`, review stub | Smoke polling |
| **Wave engine** | `src/lib/orchestration/wave.ts` | Runnable task selection, `WaveQueued` | Discovery readiness |
| **Agent executor** | `src/lib/orchestration/agent-executor.ts` | Simulated or Cursor SDK run output | Gate memory |
| **Orchestration worker** | `src/workers/orchestration.ts` | BullMQ job dispatch | HTTP ingress |
| **Discovery service** | `src/lib/projects/discovery.ts` | G1/G2 state, `approveDiscoveryGate` | Markdown authoring |
| **Artifact index** | `src/lib/projects/artifact-index.ts` | Disk walk, doc kind inference | Gate approval |
| **Discovery UI** | `src/components/discovery/*` | Gate badges, approve actions | Business logic |
| **Projections** | `src/workers/projections.ts` | Read models, realtime fan-out | Orchestration queueing |

### Dependency direction

```
smoke-mvp.ts  →  API routes  →  orchestrator | approvals | discovery
orchestration worker  →  orchestrator  →  agent-executor  →  disk + DB artifacts
discovery API/UI  →  discovery.ts  →  disk (read-only for readiness)
agents (PM/Architect)  →  disk docs  →  discovery readiness
```

No smoke or discovery module may import UI. The orchestration worker must not write discovery gate state except via shared `approveDiscoveryGate`.

---

## 4. Core flows

### 4.1 Tier A — Smoke E2E (CI gate)

```mermaid
sequenceDiagram
  participant S as smoke-mvp.ts
  participant API as Next.js API
  participant Appr as approvals
  participant Wave as queueWave
  participant W as orchestration worker
  participant Ex as agent-executor

  S->>API: GET /api/health
  S->>API: POST /api/projects (Smoke timestamp)
  S->>API: POST /api/projects/:id/plan
  S->>API: POST request-approval
  S->>API: POST /api/approvals/:id/approve (DAG)
  Appr->>Wave: queueWave on grant
  Wave->>W: BullMQ run-agent jobs
  W->>Ex: executeAgentTask (simulated default)
  Ex-->>W: artifacts + IN_REVIEW
  W->>W: auto review → DONE
  S->>API: poll lifecycleCounts.DONE > 0
  S-->>S: exit 0 PASS
```

**Decisions:**
- Plan approval (`ApprovalGranted` on project plan) is **separate** from G1/G2 discovery gates — smoke script approves the plan so waves can start; discovery gates govern doc readiness for operator trust (Tier B).
- Completion criterion: **≥ 1 task `DONE`** before timeout ([ADR-002](./adrs/002-simulated-executor-ci-default.md)). For this run, Requirements intake (PM) was the first `DONE`.
- Worker must be running (constraint C3) — smoke FAILs fast if no progress.

### 4.2 Tier B — Discovery gate flow

```mermaid
sequenceDiagram
  participant PM as PM agent
  participant Arch as Architect agent
  participant Orch as Orchestrator agent
  participant Disk as docs/projects/smoke-1782673075284/
  participant Disc as discovery.ts
  participant Op as Operator

  PM->>Disk: requirements-brief.md
  Disc->>Disc: G1 state → ready
  Op->>Disc: approve G1 (app or Telegram)
  Disc->>Disc: MemoryEntry gate:g1

  Orch->>Disk: wave-plan.md
  Arch->>Disk: architecture.md, task-breakdown.md, adrs/
  Disc->>Disc: G2 state → ready (G1 approved)
  Op->>Disc: approve G2
  Disc->>Disc: MemoryEntry gate:g2 + optional queueWave
```

| Gate | Ready when | Approved unlocks |
|------|------------|------------------|
| **G1** | `requirements-brief.md` on disk | Architect + Orchestrator discovery tasks |
| **G2** | G1 approved + architecture package + ≥1 ADR | Implementation wave (auto-queue on G2 approve) |

Slug resolution: project name `Smoke 1782673075284` → `smoke-1782673075284` via `resolveProjectSlug` in `discovery.ts`.

### 4.3 Default plan → agent routing (this project)

The orchestrator `buildDefaultPlan` seeds three epics. For smoke validation, **Discovery & Architecture** epic tasks map to disk artifacts and gate progression:

| Task | Role | Smoke deliverable | Status |
|------|------|-------------------|--------|
| Requirements intake | PM | `requirements-brief.md` → G1 ready | **DONE** |
| Orchestration & wave plan | Orchestrator | `wave-plan.md` | **DONE** |
| Requirements & architecture | Architect | This G2 package | **This deliverable** |
| Options research | Researcher | Optional `research-memo.md` | Post-G2 |
| Technical spike | Tech Lead | Optional `spike-report.md` | W4 |

Implementation and Quality epics run after G2 approval or in parallel once dependencies are `DONE` — smoke PASS does not require all epics complete.

---

## 5. Executor boundary

| Mode | Trigger | Behavior | Smoke PASS |
|------|---------|----------|------------|
| **Simulated** | No `CURSOR_API_KEY` | Structured SPEC/ADR/log artifacts; may write disk via agent workspace | **Sufficient** |
| **Cursor SDK** | `CURSOR_API_KEY` set | Real repo edits via Cursor API | Optional (Tier C) |

Simulated mode must produce enough output for `ArtifactProduced` events and optional disk writes so task lifecycle reaches `DONE`. See [ADR-002](./adrs/002-simulated-executor-ci-default.md).

---

## 6. Observability surfaces

| Surface | Path | Smoke validation |
|---------|------|------------------|
| Mission Control | `/`, `MissionControlLive` | Queue health, active runs during smoke |
| Project page | `/projects/[id]` | `lifecycleCounts`, discovery strip |
| Discovery panel | `DiscoveryPanel` | G1/G2 badges, doc checklist |
| Floor Comms | `/office` | Wave/task events when worker + socket up |
| Events log | `/events` | `WaveQueued`, `AgentStarted`, `TaskCompleted` |

Goal G5: operator sees activity during run — projections worker + Socket.IO refresh required.

---

## 7. Validation scripts

| Script | Command | Validates |
|--------|---------|-----------|
| Smoke E2E | `npm run smoke` | Tier A: health, plan, approve, ≥1 DONE |
| Discovery smoke | `npm run smoke:discovery` | Intent fixtures + disk index |
| Discovery DB | `npm run smoke:discovery -- --db` | Gate memory round-trip |
| Discovery API | `npm run smoke:discovery -- --api` | HTTP discovery endpoints |
| Type safety | `npx tsc --noEmit` | No TS regressions |

---

## 8. Constraints (architecture view)

| ID | Constraint | Implication |
|----|------------|-------------|
| C1 | Ephemeral project | Named `Smoke <timestamp>`; isolated by ID; manual cleanup |
| C2 | Existing stack only | No new infra for smoke |
| C3 | Worker dependency | Document in runbook; smoke FAIL if worker down |
| C4 | 120 s default timeout | Poll interval 2 s; tune via `SMOKE_TIMEOUT_MS` |
| C5 | Non-destructive git | Agents must not force-push |
| C7 | Simulated artifacts OK | CI default; no merge required for PASS |

---

## 9. ADR index

| ADR | Title | Status |
|-----|-------|--------|
| [001](./adrs/001-smoke-tiered-validation-scope.md) | Tiered validation scope (A/B/C) | Accepted |
| [002](./adrs/002-simulated-executor-ci-default.md) | Simulated executor as CI default | Accepted |
| [003](./adrs/003-disk-first-discovery-gates.md) | Disk-first discovery gate readiness | Accepted |

---

## 10. G2 approval checklist

Before approving G2, confirm:

- [ ] System boundaries (§2–3) separate smoke script, orchestration, and discovery.
- [ ] Tier A + B scope (§1) acceptable; Tier C deferred.
- [ ] G1/G2 gate model (§4.2) matches `discovery.ts` implementation.
- [ ] Executor boundary (§5) — simulated mode sufficient for smoke PASS.
- [ ] Task breakdown and wave plan align with default plan dependencies.
- [ ] Open questions from requirements §8 answered or defaulted.

**To approve G2:** reply `approve architecture` in Telegram, use in-app **Approve G2**, or confirm with the Architect agent in chat.

---

## 11. Open questions (architecture)

| # | Question | Recommendation |
|---|----------|----------------|
| AQ1 | Should smoke auto-approve G1/G2? | **No** — manual operator approval preserves discovery gate validation (requirements Q1 default). |
| AQ2 | Strict G2 doc check: all three files vs any one? | Code uses `g2Docs.some()` + ADR; deliver full package anyway for operator review. Consider tightening to `.every()` in hardening. |
| AQ3 | Map smoke project ID to fixed slug folder? | **Yes** — pre-seeded `docs/projects/smoke-1782673075284/` for this run; fuzzy slug match handles timestamp-named projects. |

---

*End of architecture — Smoke 1782673075284*
