# ADR-003 — Disk-first discovery gate readiness

**Status:** Accepted  
**Date:** 2026-06-28  
**Deciders:** Architect, PM  
**Related:** [Architecture §4.2](../architecture.md), `src/lib/projects/discovery.ts`

---

## Context

Discovery gates G1 and G2 gate operator trust before implementation waves proceed. Documents must be reviewable in git, linkable from the project page, and inspectable without querying agent run logs.

The platform supports both Postgres `Artifact` rows and on-disk markdown under `docs/projects/{slug}/`. Gate readiness must use a single authoritative source to avoid split-brain between DB and filesystem.

---

## Decision

**Disk is the authoritative store for discovery gate readiness.**

| Gate | Ready when (disk) | Approval stored in |
|------|-------------------|-------------------|
| G1 | `docs/projects/{slug}/requirements-brief.md` exists | `MemoryEntry` `gate:g1` |
| G2 | G1 approved + `architecture.md`, `task-breakdown.md`, `wave-plan.md` (≥1 present per current code) + ≥1 `adrs/*.md` | `MemoryEntry` `gate:g2` |

Implementation details (`discovery.ts`):
- `resolveProjectSlug` fuzzy-matches project name to folder (e.g. `Smoke 1782673075284` → `smoke-1782673075284`)
- `canApproveG1` when G1 docs ready and not yet approved
- `canApproveG2` when G1 **approved** and G2 docs ready
- DB `Artifact` rows are optional dual-write for search/history via `artifact-index.ts`

Agents authoring discovery content must **write files to the connected workspace**, not only persist DB artifacts.

---

## Rationale

1. **Operator review** — Markdown in repo is diffable and approvable in IDE.
2. **CI validation** — `smoke:discovery` and `artifact-index` walk disk without DB seeding.
3. **Git as audit trail** — Discovery docs version with codebase.
4. **Platform consistency** — Matches prior smoke project and Operator Project 2026-06-28 ADR-003 pattern.

---

## Consequences

### Positive

- Discovery panel checklist reflects real files on disk.
- Pre-seeded folder `docs/projects/smoke-1782673075284/` works for named smoke runs.

### Negative

- Simulated executor alone does not satisfy gates — agents must write disk files explicitly.
- Current `g2DocsReady` uses `.some()` on G2 files; full package delivery recommended even if code accepts partial presence (see architecture AQ2).

---

## Compliance

PM, Architect, and Orchestrator agents for smoke projects must target `docs/projects/smoke-1782673075284/` (or slug resolved from project name) for gate-blocking documents.
