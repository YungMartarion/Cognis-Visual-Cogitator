# Research memo — Smoke 1782673075284

**Status:** Complete  
**Author:** Researcher agent  
**Date:** 2026-06-28  
**Task:** Options research — libraries, patterns, and integration options  
**Acceptance:** Research memo with recommended approach

---

## Executive summary

Smoke 1782673075284 validates the orchestration control plane — not a product feature — through a disposable project that must reach ≥ 1 task `DONE` within `SMOKE_TIMEOUT_MS` while exercising discovery gates G1/G2 and disk-first artifact indexing ([requirements brief §1–2](./requirements-brief.md)).

**Recommended approach (Tier A/B):**

| Area | Recommendation | Rationale |
|------|----------------|-----------|
| Smoke E2E client | **Keep raw `fetch` + `tsx` script** (`smoke-mvp.ts`) | Zero new deps; thin HTTP client matches architecture boundary (§2) |
| Executor backend | **Pluggable `AgentExecutorBackend`; simulated default** | CI green without secrets; Cursor SDK opt-in (ADR-002) |
| Discovery readiness | **Disk-first + `MemoryEntry` gate flags** | Git-reviewable docs; `smoke:discovery` walks disk (ADR-003) |
| Slug resolution | **Fuzzy folder match in `resolveProjectSlug`** | Timestamp-named projects map to pre-seeded slug folder |
| DONE detection | **REST poll every 2 s** | Sufficient for smoke; no Socket.IO client in script |
| Validation layering | **Three scripts: `smoke`, `smoke:discovery`, `spike:validate`** | Tier A binary gate + Tier B gate/disk + post-G2 spike |
| Gate approval | **Manual operator approval** | Preserves discovery gate validation (requirements Q1 default) |
| G2 readiness check | **Deliver full package; defer `.every()` hardening** | Code uses `.some()`; operator review expects complete set |
| Queue/worker | **Keep BullMQ + Redis** (existing) | Already integrated; no new infra (C2) |
| Tier C | **Defer** auto-approve gates, mandatory Cursor SDK, auto-delete projects | TB-C1–C5 backlog |

Decisions R1–R9 below align with accepted ADRs 001–003 and [architecture.md](./architecture.md). This memo validates platform choices for smoke validation and guides Tech Lead spike (post-G2) and Tier C backlog.

---

## Scope of investigation

Research covers integration options for:

1. Smoke E2E validation script pattern
2. Agent executor backend (simulated vs Cursor SDK)
3. Discovery gate readiness and artifact indexing
4. Project slug resolution for timestamp-named smoke projects
5. Orchestration completion detection (poll vs realtime)
6. Validation script layering and CI gates
7. Gate approval automation vs manual operator flow
8. Worker queue integration (BullMQ)
9. G2 readiness strictness (`.some()` vs `.every()`)

Out of scope: production deployment, Telegram webhook ingress, multi-workspace RBAC, performance benchmarking beyond timeout (Tier C / requirements §10).

---

## R1 — Smoke E2E validation script

### Question

Which library or pattern should drive the Tier A smoke gate (`npm run smoke`)?

### Options evaluated

| Option | Description | Pros | Cons |
|--------|-------------|------|------|
| **A. Raw `fetch` + `tsx` script** (current) | `scripts/smoke-mvp.ts` calls HTTP API directly | No test-runner config; runs in CI with existing deps; matches architecture §2 boundary (thin client) | No browser coverage; manual assertion style |
| **B. [Playwright](https://playwright.dev)** | Browser automation for UI + API | Full UI regression | Heavy setup; worker/API path is the smoke blocker, not UI clicks; slower CI |
| **C. [Vitest](https://vitest.dev) / Jest integration tests | Test files with `fetch` or supertest | IDE discovery; fixtures | Duplicate maintenance vs scripts; needs app bootstrapping in test harness |
| **D. [Supertest](https://github.com/ladjs/supertest)** | HTTP assertions against Express handler | In-process API tests | Next.js App Router not Express-native; would bypass real :3000 worker boundary |
| **E. [k6](https://k6.io) / load tools** | Performance/load smoke | Throughput metrics | Overkill for binary PASS/FAIL orchestration gate |

### Finding

Current implementation (Option A) follows the architecture boundary rule: smoke script is a **thin HTTP client** that does not bypass approval or discovery gates. Flow: health → POST project → plan → request-approval → approve (DAG) → poll `lifecycleCounts.DONE > 0`. Poll interval 2 s; timeout 120 s default via `SMOKE_TIMEOUT_MS`.

Constraint C3 requires worker running — script correctly fails if no progress within timeout.

### Recommendation

- **Tier A/B:** Keep **Option A**. Do not add Playwright or Vitest for the primary smoke gate.
- **Optional later:** Vitest unit tests for individual API route handlers — not blocking smoke PASS.
- **Tier C:** Playwright only if UI regressions become smoke blockers (currently W3 observability is Tier B, not CI gate).

**Sources:** [architecture §2–3](./architecture.md), [requirements §5.1](./requirements-brief.md), `scripts/smoke-mvp.ts`, [ADR-001](./adrs/001-smoke-tiered-validation-scope.md).

---

## R2 — Agent executor backend pattern

### Question

How should agent tasks complete in CI vs local dev with Cursor credentials?

### Options evaluated

| Option | Description | Pros | Cons |
|--------|-------------|------|------|
| **A. Pluggable backend; simulated default** (current) | `AgentExecutorBackend` interface; `defaultExecutorBackend` produces SPEC/LOG/REVIEW artifacts | Deterministic; no external API; exercises full lifecycle + events (ADR-002) | Does not validate real repo edits |
| **B. Require `@cursor/sdk` always** | Live workspace edits for every run | Proves coding integration | Flaky CI; secret management; violates requirements Q4 default |
| **C. Mock instant DONE** | Skip executor; set lifecycle directly | Fastest | Bypasses event/projection path; rejected in ADR-002 |
| **D. Separate smoke-only stub executor** | Different code path for smoke vs production | Isolated | Drift risk; duplicates Option A poorly |

### Finding

`agent-executor.ts` defines `AgentExecutorBackend` with comment: *"Pluggable backend — swap for @cursor/sdk when credentials are available."* `getActiveExecutorMode()` in `cursor-config.ts` switches on `CURSOR_API_KEY` presence. Simulated runs emit `AgentStarted`, `ArtifactProduced`, `TaskCompleted` and persist to Postgres — sufficient for G4 (≥ 1 DONE).

Disk writes for discovery docs are **agent workspace responsibility**, not executor mode (ADR-002 consequence). Requirements intake (PM) was the first `DONE` for this run per [architecture §4.1](./architecture.md).

### Recommendation

- **Tier A/B:** Keep **Option A** — simulated default, Cursor SDK opt-in.
- **Tech Lead spike:** Validate `@cursor/sdk` config path (`CURSOR_API_KEY`, `CURSOR_RUNTIME`, `CURSOR_LOCAL_CWD`) per `spike-validate.ts` — skip live run when key missing.
- **Tier C (TB-C1):** Optional CI job matrix with secrets for Cursor SDK regression — separate from smoke PASS.

**Sources:** [ADR-002](./adrs/002-simulated-executor-ci-default.md), [architecture §5](./architecture.md), `src/lib/orchestration/agent-executor.ts`, `src/lib/orchestration/cursor-config.ts`, [@cursor/sdk](https://www.npmjs.com/package/@cursor/sdk) (already in `package.json`).

---

## R3 — Discovery gate readiness & artifact storage

### Question

Where should G1/G2 document readiness and approval state live?

### Options evaluated

| Option | Description | Pros | Cons |
|--------|-------------|------|------|
| **A. DB `Artifact` only** | Readiness from Postgres rows | Single store | Agents must POST after each edit; breaks SDK direct writes; gate blocked if DB reset |
| **B. Disk only** | `docs/projects/{slug}/` | Git-reviewable; SDK-native | No DB search without index |
| **C. Disk-first + optional DB dual-write** (chosen) | Disk authoritative; `MemoryEntry` for gate flags | `indexProjectDocsFromDisk` works offline; `smoke:discovery` validates without seeding | Disk/DB drift possible |
| **D. S3/blob storage** | External object store | Multi-workspace scale | New infra; violates C2 |

### Finding

ADR-003 accepts Option C. Gate readiness:
- **G1:** `requirements-brief.md` on disk
- **G2:** G1 approved + G2 files (`.some()` on `architecture.md` / `task-breakdown.md` / `wave-plan.md`) + ≥1 `adrs/*.md`
- **Approval:** `MemoryEntry` keys `gate:g1` / `gate:g2` (JSON `{ approved, approvedAt, source }`)

`artifact-index.ts` recognizes `research-memo.md` as `spec` kind — this deliverable is indexable but not gate-blocking.

### Recommendation

**Keep Option C** per ADR-003. Researcher, Tech Lead, and other post-G2 agents must write deliverables to `docs/projects/smoke-1782673075284/` (or slug resolved from project name).

**Sources:** [ADR-003](./adrs/003-disk-first-discovery-gates.md), `src/lib/projects/discovery.ts`, `src/lib/projects/artifact-index.ts`.

---

## R4 — Project slug resolution

### Question

How should `Smoke <timestamp>` projects map to pre-seeded disk folders?

### Options evaluated

| Option | Description | Pros | Cons |
|--------|-------------|------|------|
| **A. Strict slugify only** | `Smoke 1782673075284` → `smoke-1782673075284` | Deterministic | Fails if folder name differs slightly |
| **B. Fuzzy folder match** (current) | `resolveProjectSlug` checks exact slug, then `includes()` bidirectional match | Pre-seeded `smoke-1782673075284/` works for any smoke run sharing timestamp suffix | Ambiguous if multiple fuzzy matches (unlikely for smoke) |
| **C. DB `projectSlug` column** | Explicit slug on Project model | No ambiguity | Schema change; out of scope for smoke |
| **D. Env override `SMOKE_PROJECT_SLUG`** | Operator sets slug per run | Flexible | Manual step; poor for CI |

### Finding

Architecture AQ3 recommends pre-seeded folder for this run. `resolveProjectSlug` implements Option B — when `Smoke 1782673075284` slugifies to a folder that exists, or fuzzy-matches an existing directory under `docs/projects/`.

### Recommendation

- **Tier A/B:** Keep **Option B**. Pre-seed `docs/projects/smoke-1782673075284/` for canonical smoke docs (current approach).
- **Hardening (Tier C):** If multiple fuzzy matches become an issue, add explicit `projectSlug` field — defer until multi-project smoke runs collide.

**Sources:** [architecture §4.2, AQ3](./architecture.md), `src/lib/projects/discovery.ts` (`resolveProjectSlug`).

---

## R5 — Task completion detection during smoke

### Question

Should the smoke script poll REST, subscribe to Socket.IO, or read events log?

### Options evaluated

| Option | Description | Pros | Cons |
|--------|-------------|------|------|
| **A. REST poll `GET /api/projects/:id`** (current) | Read `taskGraph.lifecycleCounts.DONE` every 2 s | Simple; no websocket client; works headless CI | Up to 2 s latency; doesn't validate realtime path |
| **B. Socket.IO client in smoke script** | Subscribe to `refresh` events | Validates realtime fan-out | Adds complexity; worker + socket must be up; flaky in CI |
| **C. Poll `/api/events` or BullMQ job status** | Lower-level queue visibility | Debug-friendly | Not exposed as primary operator metric |
| **D. DB direct query via Prisma in script** | Bypass HTTP | Faster | Violates architecture boundary; couples script to schema |

### Finding

G4 requires ≥ 1 DONE — not realtime delivery proof. G5 (observability during run) is validated separately via Mission Control / project page (W3, operator manual). Smoke script correctly uses Option A.

Projections worker + Socket.IO refresh is required for operator UX but not for Tier A CI exit code.

### Recommendation

- **Tier A:** Keep **Option A** for smoke script.
- **Tier B (W3):** Operator manually confirms `lifecycleCounts` update (US-O3) — no script change needed.
- **Do not** add Socket.IO to smoke script unless G4 criterion changes to "realtime event received within N ms."

**Sources:** [requirements G4–G5](./requirements-brief.md), [architecture §6](./architecture.md), `scripts/smoke-mvp.ts`, [Socket.IO docs](https://socket.io/docs/v4/) (existing platform dependency).

---

## R6 — Validation script layering

### Question

How should CI and local validation be split across scripts?

### Options evaluated

| Option | Description | Pros | Cons |
|--------|-------------|------|------|
| **A. Layered tsx scripts** (current) | `smoke` (Tier A) + `smoke:discovery` (Tier B) + `spike:validate` (post-G2) | Clear tier boundaries; flags `--db`, `--api`; no test runner | Non-standard test discovery |
| **B. Single monolithic smoke script** | One script does everything | One command | Couples Tier A gate to discovery fixtures; slower CI feedback |
| **C. Jest/Vitest suite replacing scripts** | Standard test framework | IDE integration | Heavier; duplicate fixtures |
| **D. GitHub Actions matrix only** | CI YAML drives checks | Visible in PR | Logic still needs executable scripts |

### Finding

Current layering maps to ADR-001 tiers:

| Script | Tier | Validates |
|--------|------|-----------|
| `npm run smoke` | A | E2E orchestration → ≥ 1 DONE |
| `npm run smoke:discovery` | B | Intent fixtures, disk index (≥ 5 md files), optional `--db`/`--api` gate round-trip |
| `npm run spike:validate` | Post-G2 | Full spike: intent, dual-write, bridge E2E, tsc |
| `npx tsc --noEmit` | All | Type safety (requirements §7) |

`smoke:discovery` defaults `SMOKE_PROJECT_NAME` to `Smoke 1782672238921` (prior smoke run) — not this project's timestamp. Parameterization recommended (see open questions).

### Recommendation

- **Tier A/B:** Keep **Option A** layered scripts.
- **W4 TB-15:** Set `SMOKE_PROJECT_NAME=Smoke 1782673075284` when validating this run's disk artifacts; consider changing default to latest smoke slug or derive from env in CI.
- **Tech Lead spike:** Run `spike:validate` after this memo lands; include `research-memo.md` in KEY_DOCS checklist.

**Sources:** [architecture §7](./architecture.md), [task-breakdown TB-5, TB-15](./task-breakdown.md), `scripts/smoke-discovery.ts`, `scripts/spike-validate.ts`.

---

## R7 — Gate approval automation

### Question

Should smoke auto-approve G1/G2 programmatically or require manual operator action?

### Options evaluated

| Option | Description | Pros | Cons |
|--------|-------------|------|------|
| **A. Manual operator approval** (default) | Operator uses Discovery panel or Telegram | Validates full gate UX; human review of docs | Extra operator steps for Tier B demo |
| **B. Auto-approve in smoke script** | Script calls `approveDiscoveryGate` after doc check | Fully automated CI | Skips gate UX validation; TB-C2 |
| **C. Auto-approve with `--force` flag** | Opt-in automation | CI flexibility | Two code paths |
| **D. Skip gates entirely for smoke** | Tier A only | Fastest | Defeats Tier B purpose |

### Finding

Requirements Q1 default: **manual approval**. Architecture AQ1 agrees. `smoke-mvp.ts` approves **plan** approval (orchestration start) but not G1/G2 discovery gates — correct separation per architecture §4.1.

`smoke:discovery --db` uses `skipReadinessCheck: true` for gate memory round-trip only — not a production approval pattern.

### Recommendation

- **Tier A/B:** Keep **Option A** (manual G1/G2).
- **Tier C (TB-C2):** Research Option C if operator wants unattended CI — requires ADR amendment and separate job from Tier A smoke.

**Sources:** [requirements §8 Q1](./requirements-brief.md), [architecture AQ1](./architecture.md), [ADR-001 Tier C](./adrs/001-smoke-tiered-validation-scope.md).

---

## R8 — Orchestration queue & worker

### Question

Should smoke introduce an alternative to BullMQ for task dispatch?

### Options evaluated

| Option | Description | Pros | Cons |
|--------|-------------|------|------|
| **A. BullMQ + Redis** (current) | `enqueueOrchestration` → `src/workers/orchestration.ts` | Already integrated; retries, concurrency; [BullMQ docs](https://docs.bullmq.io/) | Requires Redis (C2 satisfied by existing stack) |
| **B. In-process async queue** | Direct `runAgent` calls without Redis | Simpler local dev | No worker isolation; diverges from production |
| **C. PostgreSQL LISTEN/NOTIFY** | DB-native queue | One less service | Not implemented; migration cost |
| **D. Temporal / Inngest** | Durable workflow engine | Strong orchestration | New infra; violates C2 |

### Finding

Smoke G2 requires worker execution — BullMQ worker must be running (C3). Wave engine (`queueWave`) selects runnable APPROVED tasks whose dependencies are DONE. Post-G2 `queueWaveAfter` on G2 approve enqueues remaining default-plan tasks.

### Recommendation

**Keep Option A.** No queue library change for smoke. Document worker dependency prominently in runbook (TB-0).

**Sources:** [platform architecture §Orchestration](../../architecture.md), [requirements C2–C3](./requirements-brief.md), [BullMQ](https://docs.bullmq.io/), `src/lib/orchestration/queue.ts`, `src/workers/orchestration.ts`.

---

## R9 — G2 readiness strictness

### Question

Should G2 require all three core files (`.every()`) or any one plus ADR (`.some()`)?

### Options evaluated

| Option | Description | Pros | Cons |
|--------|-------------|------|------|
| **A. `.some()` on G2_FILES + ADR** (current code) | Partial file set can mark ready | Forgiving during development | Operator may approve incomplete package |
| **B. `.every()` on G2_FILES + ADR** | All files required | Matches acceptance "full architecture package" | Stricter; may block if one agent task fails |
| **C. Checklist with explicit per-file states** | UI shows partial progress | Best operator UX | More UI work |

### Finding

Architecture AQ2 recommends delivering full package anyway for operator review. Code at `discovery.ts:217–218` uses `.some()`. Task breakdown TB-C5 tracks tightening as deferred hardening.

This run's G2 package (architecture, task-breakdown, wave-plan, 3 ADRs) is complete on disk — operator review should treat completeness as a process requirement regardless of code leniency.

### Recommendation

- **Tier A/B:** **Deliver full G2 package** (architect/orchestrator responsibility) regardless of `.some()` leniency.
- **Tier C (TB-C5):** Switch to **Option B** (`.every()`) after smoke validation stabilizes — amend ADR-003 if changed.

**Sources:** [architecture AQ2](./architecture.md), `src/lib/projects/discovery.ts`, [task-breakdown TB-C5](./task-breakdown.md).

---

## R10 — Tier C backlog (research only — deferred)

Items researched but **not** recommended for Tier A/B:

| Item | Options considered | Tier C note |
|------|-------------------|-------------|
| Mandatory Cursor SDK in CI | Require `CURSOR_API_KEY` for PASS | TB-C1; separate regression job |
| Auto-approve G1/G2 | Script or `--force` flag | TB-C2; ADR amendment required |
| Auto-delete smoke projects | Post-PASS cleanup hook | TB-C3; requirements Q3 default persist |
| Full Discovery epic DONE | Require all discovery tasks complete | TB-C4; requirements Q2 default 1 task |
| Strict G2 `.every()` | Code change in `discovery.ts` | TB-C5 |
| Parameterized smoke project fixture | Env-based slug for all scripts | Unify smoke + operator project test paths |

---

## Decision matrix (summary)

| ID | Topic | Tier A/B choice | Tier C revisit |
|----|-------|-----------------|----------------|
| R1 | Smoke E2E client | Raw fetch + tsx | Playwright if UI becomes gate |
| R2 | Executor | Pluggable; simulated default | Cursor SDK CI matrix |
| R3 | Discovery storage | Disk-first + memory gates | Blob storage / versioning |
| R4 | Slug resolution | Fuzzy folder match | DB `projectSlug` column |
| R5 | DONE detection | REST poll 2 s | Socket.IO in script (unlikely) |
| R6 | Validation scripts | Layered smoke / discovery / spike | Vitest units (optional) |
| R7 | Gate approval | Manual operator | Auto-approve flag (TB-C2) |
| R8 | Task queue | BullMQ + Redis | — |
| R9 | G2 strictness | Deliver full package; code `.some()` | `.every()` hardening (TB-C5) |

---

## Implementation alignment

| Recommendation | Module / artifact | Wave / task |
|----------------|-------------------|-------------|
| Keep fetch smoke script | `scripts/smoke-mvp.ts` | W1 TB-5 (done) |
| Simulated executor default | `agent-executor.ts`, `cursor-config.ts` | W1 (done) |
| Disk-first gates | `discovery.ts`, `artifact-index.ts` | W2 TB-9 (done) |
| Fuzzy slug match | `discovery.ts` `resolveProjectSlug` | W2 (done) |
| Layered validation | `smoke-discovery.ts`, `spike-validate.ts` | W4 TB-15–16 |
| Manual G1/G2 | Discovery panel, Telegram bridge | W2 TB-10–11 |
| This memo | `research-memo.md` | Post-G2 (Researcher) |
| Spike report | `spike-report.md` | Post-G2 (Tech Lead) |

---

## Open questions

| # | Question | Research recommendation |
|---|----------|-------------------------|
| OQ1 | Parameterize `smoke:discovery` default project name for this run? | Set `SMOKE_PROJECT_NAME=Smoke 1782673075284` in CI/local; update script default when prior smoke folder is archived |
| OQ2 | Should `research-memo.md` be listed in G2 gate files? | **No** — optional post-G2 deliverable per wave-plan; indexable via `artifact-index` |
| OQ3 | Minimum markdown count for TB-16 (≥ 4 vs ≥ 5)? | ≥ 4 per requirements §7; this folder exceeds with ADRs + this memo (8+ files) |
| OQ4 | When to tighten G2 to `.every()`? | After TB-17 PASS stable; track TB-C5 |
| OQ5 | Include `spike:validate` in CI or manual only? | Manual post-G2 for smoke; CI runs `smoke` + `smoke:discovery` + `tsc` |
| OQ6 | Operator G1/G2 approval pending — block spike? | Tech Lead spike can proceed on disk artifacts; full E2E spike needs TB-10/TB-11 complete |

---

## References

### Project docs

- [Requirements brief](./requirements-brief.md)
- [Architecture](./architecture.md)
- [Task breakdown](./task-breakdown.md)
- [Wave plan](./wave-plan.md)
- [ADR-001 Tiered validation scope](./adrs/001-smoke-tiered-validation-scope.md)
- [ADR-002 Simulated executor CI default](./adrs/002-simulated-executor-ci-default.md)
- [ADR-003 Disk-first discovery gates](./adrs/003-disk-first-discovery-gates.md)

### Platform docs

- [Platform architecture](../../architecture.md)
- [Agent chat flow](../../agent-chat-flow.md)

### External

- [BullMQ](https://docs.bullmq.io/) — orchestration queue (existing)
- [Socket.IO](https://socket.io/docs/v4/) — realtime projections (existing)
- [Playwright](https://playwright.dev) — deferred for smoke Tier A
- [Vitest](https://vitest.dev) — optional unit tests; not primary gate
- [@cursor/sdk](https://www.npmjs.com/package/@cursor/sdk) — Tier C live executor

### Related project memos

- [Smoke 1782672238921 research memo](../smoke-1782672238921/research-memo.md) — prior smoke run; same platform decisions
- [Operator Project research memo](../operator-project-2026-06-28/research-memo.md) — Telegram/bridge/gate patterns; smoke inherits ADR-003 disk-first model

---

*End of research memo — Smoke 1782673075284*
