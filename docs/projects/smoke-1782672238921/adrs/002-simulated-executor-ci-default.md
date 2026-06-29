# ADR-002 — Simulated executor as CI default

**Status:** Accepted  
**Date:** 2026-06-28  
**Deciders:** Architect, Tech Lead  
**Related:** [Architecture §5](../architecture.md), [Requirements §5.4](../requirements-brief.md)

---

## Context

Agent tasks complete via `executeAgentTask` in `src/lib/orchestration/agent-executor.ts`. When `CURSOR_API_KEY` is set, the Cursor SDK may perform real repository edits. CI environments typically lack this key and must still prove orchestration delivers tasks to `DONE`.

Smoke 1782672238921 success metric G4 requires ≥ 1 task `DONE` — not merged PRs or filesystem mutations.

---

## Decision

**Simulated executor is the default and sufficient path for smoke PASS.**

| Environment | Executor | Smoke PASS requires |
|-------------|----------|---------------------|
| CI / local (no key) | Simulated structured output | ≥ 1 `DONE` |
| Local (with key) | Cursor SDK optional | Same criterion |

Simulated runs must still:
- Emit `AgentStarted`, `ArtifactProduced`, `TaskCompleted` events
- Persist artifacts to Postgres
- Transition lifecycle: `IN_PROGRESS` → `IN_REVIEW` → `DONE` (auto-review stub)

Disk writes for discovery docs are **agent responsibility** (PM/Architect workspace edits), not a requirement of the executor mode.

---

## Rationale

1. **Deterministic CI** — No external API dependency for regression gate.
2. **Separation of concerns** — Orchestration smoke validates queue/lifecycle; Cursor SDK validates coding integration separately (Tier C).
3. **Requirements alignment** — §5.4 and Q4 default explicitly allow simulated completion.

---

## Consequences

### Positive

- `npm run smoke` runs green without secrets.
- Faster feedback loop for orchestration regressions.

### Negative

- Smoke does not catch Cursor SDK integration failures.
- Agents may produce DB artifacts without matching disk files unless they write explicitly — discovery gates depend on disk (see ADR-003).

---

## Alternatives considered

| Option | Rejected because |
|--------|------------------|
| Require `CURSOR_API_KEY` in CI | Flaky, secret management, slower |
| Mock executor returns instant DONE without events | Would not exercise event/projection path |
