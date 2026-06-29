# ADR-001 — Tiered validation scope (A / B / C)

**Status:** Accepted  
**Date:** 2026-06-28  
**Deciders:** PM, Architect  
**Related:** [Requirements brief §3](../requirements-brief.md)

---

## Context

Smoke validation touches the full orchestration pipeline: HTTP bootstrap, plan approval, BullMQ worker execution, discovery gates, disk artifacts, and UI observability. Treating every capability as a smoke blocker would make CI flaky and obscure the minimum regression signal operators need.

The requirements brief defines three tiers. The Architect must bound module ownership and task breakdown to tiers A and B for this project.

---

## Decision

Adopt a **three-tier scope model** for Smoke 1782673075284:

| Tier | Name | Commitment |
|------|------|------------|
| **A** | Smoke path | **In scope — must PASS in CI** |
| **B** | Discovery docs & gates | **In scope — must deliver on disk** |
| **C** | Live Cursor SDK | **Explicitly deferred** |

### Tier A — Smoke path

- `scripts/smoke-mvp.ts` E2E: health → project → plan → approve → poll DONE
- Default plan generation via `buildDefaultPlan`
- Orchestration worker + simulated executor completion
- ≥ 1 task `DONE` within `SMOKE_TIMEOUT_MS`

### Tier B — Discovery docs

- G1: `requirements-brief.md`
- G2: `architecture.md`, `task-breakdown.md`, `wave-plan.md`, ≥1 ADR
- Operator manual approval of G1 and G2
- `npm run smoke:discovery` gate validation

### Tier C — Deferred

- Mandatory `CURSOR_API_KEY` for smoke PASS
- Auto-approve G1/G2 in smoke script
- Auto-delete smoke projects post-PASS
- Full Discovery epic DONE before PASS

---

## Rationale

1. **Clear CI contract** — Tier A alone gives a binary PASS/FAIL for orchestration regressions.
2. **Gate validation** — Tier B proves discovery integration without coupling to live coding.
3. **Operator defaults** — Requirements §8 defaults defer Tier C unless explicitly opted in.
4. **Ephemeral safety** — Smoke projects remain disposable; Tier C git mutations are optional.

---

## Consequences

### Positive

- Task breakdown and wave plan have explicit tier labels.
- Spike/CI scope stays bounded and reproducible without Cursor credentials.

### Negative

- Smoke PASS does not prove real workspace edits.
- Manual G1/G2 approval adds operator steps to full Tier B demo.

---

## Compliance

All tasks in [task-breakdown.md](../task-breakdown.md) must declare tier. Tier C work requires operator opt-in and ADR amendment.
