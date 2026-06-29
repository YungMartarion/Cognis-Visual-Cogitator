# Requirements Brief — Smoke 1782672238921

**Status:** Draft — awaiting G1 operator approval  
**Author:** PM agent  
**Date:** 2026-06-28  
**Project:** Cognis Visual Cogitator — MVP orchestration smoke validation

---

## 1. Problem statement

Cognis Visual Cogitator ships a multi-agent orchestration pipeline (plan → approve → wave → execute → review). Regressions in any hop — project creation, plan generation, approval gating, worker queueing, agent execution, or task lifecycle transitions — can pass local development but fail in CI or operator demos.

**Smoke 1782672238921** is an ephemeral validation project created by `npm run smoke`. It exercises the **full default plan** against a disposable project so the operator can confirm the control plane still delivers at least one task to `DONE` within the configured timeout.

This brief defines what the smoke run must prove, what agents may skip, and how success is measured — so discovery gates G1/G2 and downstream waves proceed with explicit scope.

---

## 2. Goals

| # | Goal |
|---|------|
| G1 | **Project bootstrap** — create project, generate default plan, request approval, and activate orchestration without manual UI steps beyond the smoke script. |
| G2 | **Worker execution** — BullMQ worker picks up queued agent runs and transitions tasks through lifecycle states. |
| G3 | **Artifact trail** — discovery docs land on disk under `docs/projects/smoke-1782672238921/` and are indexable. |
| G4 | **Completion signal** — at least one task reaches `DONE` before `SMOKE_TIMEOUT_MS` (default 120 s). |
| G5 | **Observability** — Mission Control, project page, and Floor Comms reflect wave/task activity during the run. |

---

## 3. Scope tiers

| Tier | Name | In scope | Rationale |
|------|------|----------|-----------|
| **A** | Smoke path | Health check → POST project → plan → request-approval → approve → poll for `DONE` | Minimum CI gate |
| **B** | Discovery docs | G1 requirements brief, G2 architecture package (architecture.md, task-breakdown.md, wave-plan.md, ≥1 ADR) | Validates disk-first discovery gates |
| **C** | Live Cursor SDK | Real repo edits via `CURSOR_API_KEY` | Optional; simulated executor acceptable for smoke |

**This brief commits to Tier A + B.** Tier C is out of scope unless operator opts in (see §8).

---

## 4. User stories

### Operator (primary)

| ID | Story | Acceptance hint |
|----|-------|-----------------|
| US-O1 | As the operator, I run `npm run smoke` with app (:3000), worker, Postgres, and Redis up so that a new smoke project is created and orchestration starts automatically. | Script exits 0; console shows `PASS`. |
| US-O2 | As the operator, I approve G1 after reading this brief so Architect and Orchestrator discovery tasks can proceed. | `gate:g1` memory set; G2 becomes approvable when docs exist. |
| US-O3 | As the operator, I see task lifecycle counts update on the project page while the smoke run executes. | `lifecycleCounts` reflects `IN_PROGRESS` / `DONE`. |
| US-O4 | As the operator, I can discard smoke projects after validation without affecting production projects. | Smoke projects are named `Smoke <timestamp>` and isolated by ID. |

### PM / discovery agents

| ID | Story | Acceptance hint |
|----|-------|-----------------|
| US-P1 | As PM, I produce this requirements brief on disk so G1 becomes **ready**. | `docs/projects/smoke-1782672238921/requirements-brief.md` exists; `canApproveG1` true. |
| US-A1 | As Architect, I deliver the G2 package (architecture, task-breakdown, wave-plan, ADRs) after G1 approval. | All G2 files on disk; `canApproveG2` true. |
| US-R1 | As Orchestrator, I document wave sequencing aligned with default plan dependencies. | `wave-plan.md` lists waves and role routing. |

### Platform / CI

| ID | Story | Acceptance hint |
|----|-------|-----------------|
| US-T1 | As Tech Lead, I confirm `npm run smoke:discovery` passes intent and gate round-trips independently of this project. | Discovery smoke exits 0. |
| US-Q1 | As QA, I record a test report artifact when verification tasks run. | `TEST_REPORT` artifact or spike-report on disk. |

---

## 5. Functional requirements

### 5.1 Smoke script (`scripts/smoke-mvp.ts`)

- Call `/api/health` — expect `{ status: "ok" }`.
- POST `/api/projects` with name `Smoke <timestamp>`, description `MVP smoke test project`.
- POST plan, request-approval, approve first pending approval with `executionMode: "DAG"`.
- Poll `/api/projects/:id` every 2 s until `lifecycleCounts.DONE > 0` or timeout.

### 5.2 Default plan coverage

The orchestrator's default plan (Discovery → Implementation → Quality) must be generatable for any smoke project. Tasks include Requirements intake, architecture, implementation tracks, QA, review, and docs — matching `buildDefaultPlan` in orchestrator.

### 5.3 Discovery gates

- **G1 ready** when `requirements-brief.md` exists on disk for project slug `smoke-1782672238921`.
- **G2 ready** when architecture package + ≥1 ADR exist and G1 is approved.
- Approval via in-app Discovery panel or Telegram keywords (`approve requirements` / `одобри требования`).

### 5.4 Executor mode

- Without `CURSOR_API_KEY`: simulated executor produces structured SPEC/ADR artifacts; sufficient for smoke **completion signal**.
- With `CURSOR_API_KEY`: Cursor SDK may perform real workspace edits — not required for smoke PASS.

---

## 6. Constraints

| ID | Constraint |
|----|------------|
| C1 | **Ephemeral project** — smoke projects are throwaway validation runs, not production deliverables. |
| C2 | **Existing stack only** — Next.js, Prisma/Postgres, Redis/BullMQ, Socket.IO; no new infra. |
| C3 | **Worker dependency** — smoke FAILs if orchestration worker is not running. |
| C4 | **Timeout bound** — default 120 s (`SMOKE_TIMEOUT_MS`); adjust via env for slow machines. |
| C5 | **Non-destructive git** — agents must not force-push or amend pushed commits. |
| C6 | **Single operator** — no RBAC; smoke assumes local trusted environment. |
| C7 | **Simulated artifacts OK** — Tier A pass does not require merged code changes. |

---

## 7. Success metrics

| Metric | Target | Measurement |
|--------|--------|-------------|
| Smoke E2E | Script exits **0** within timeout | `npm run smoke` |
| Task completion | **≥ 1** task `DONE` | Poll `taskGraph.lifecycleCounts` |
| G1 readiness | Brief on disk, G1 state **ready** | `getProjectDiscoveryStatus` / Discovery panel |
| G2 readiness | Full architecture package after G1 approve | Disk index ≥ 4 markdown files + ADR |
| Discovery smoke | Intent + gate tests pass | `npm run smoke:discovery` |
| Type safety | No TS errors | `tsc --noEmit` |
| Health | API responds ok | `/api/health` |

**Definition of done (this project):** G1 approved by operator; smoke script PASS on a fresh run; at least Requirements intake task reaches `DONE`; G2 docs submitted for operator G2 approval.

---

## 8. Open questions (operator input)

| # | Question | Default if no answer |
|---|----------|----------------------|
| Q1 | Should smoke auto-approve G1/G2 programmatically, or always require manual operator approval? | **Manual approval** — preserves human gate for discovery docs. |
| Q2 | Minimum `DONE` count: is **1 task** enough, or require a full epic (e.g. all Discovery tasks)? | **1 task** — matches current smoke script assertion. |
| Q3 | Persist smoke projects or auto-delete after PASS? | **Persist** — current behavior; operator deletes manually. |
| Q4 | Require `CURSOR_API_KEY` for smoke PASS in CI? | **No** — simulated executor is the CI default. |

> **Operator:** Reply with answers, or state **"accept defaults"** to unlock G1 approval.

---

## 9. G1 approval checklist

Before approving G1, confirm:

- [ ] Problem statement (§1) — smoke validates orchestration E2E, not a product feature launch.
- [ ] Tier A + B scope (§3) is acceptable; Tier C (live SDK) deferred unless opted in.
- [ ] User stories US-O1–US-O4 cover how you run and observe smoke.
- [ ] Constraints (§6) — especially worker dependency and 120 s timeout — are acceptable.
- [ ] Success metrics (§7) match your CI/local expectations.
- [ ] Open questions (§8) are answered or explicitly deferred.

**To approve G1:** reply `approve requirements` in Telegram, use the in-app **Approve G1** button, or tell the PM agent in chat.

---

## 10. Out of scope

- Production deployment or Telegram webhook ingress
- Multi-workspace / RBAC
- Performance benchmarking beyond smoke timeout
- Replacing simulated executor with mandatory live coding for smoke PASS

---

## 11. Dependencies & references

- [docs/blueprint.md](../../blueprint.md) — product definition
- [docs/architecture.md](../../architecture.md) — control plane modules
- [scripts/smoke-mvp.ts](../../../scripts/smoke-mvp.ts) — E2E smoke entrypoint
- [scripts/smoke-discovery.ts](../../../scripts/smoke-discovery.ts) — discovery gate smoke
- Post-G1 package: `architecture.md`, `task-breakdown.md`, `wave-plan.md`, `adrs/`

---

*End of requirements brief — Smoke 1782672238921*
