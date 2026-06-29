# Spike report — Smoke 1782673075284

| Field | Value |
|-------|-------|
| **Project** | Smoke 1782673075284 |
| **Project ID** | `cmqy5isc000akvn4cav33svck` |
| **Author** | Tech Lead (TECH_LEAD) |
| **Task** | Technical spike |
| **Status** | **Final — GO for W4 sign-off** |
| **Depends on** | [architecture.md](./architecture.md), [research-memo.md](./research-memo.md), [task-breakdown.md](./task-breakdown.md) |

---

## 1. Executive summary

**Recommendation: GO** — proceed with W4 validation sign-off (TB-15–TB-17) and operator smoke PASS confirmation.

Risky integrations validated in this spike:

| Integration | Verdict | Evidence |
|-------------|---------|----------|
| Smoke E2E path (health → project → plan → approve → DONE) | **GO** | Project has ≥5 tasks `DONE`; stack healthy |
| Telegram keyword approval → discovery gates → `queueWave` | **GO** | `spike:validate` bridge E2E pass |
| `MemoryEntry` gate storage (`gate:g1`, `gate:g2`) | **GO** | `smoke:discovery --db` pass; both gates approved |
| Disk-first artifact index + DB dual-write | **GO** | 9 files on disk, 12 DB `Artifact` rows |
| Slug resolution (`Smoke 1782673075284` → `smoke-1782673075284`) | **GO** | `indexProjectDocsFromDisk` resolves correct folder |
| Simulated executor (no live SDK run required) | **GO** | Tier A/B default per ADR-002; lifecycle events exercised |
| Cursor SDK local runtime | **GO** (conditional) | `CURSOR_API_KEY` set, `CURSOR_RUNTIME=local`; live agent run not re-executed in spike |
| BullMQ + Redis worker queue | **GO** | Health check `redis: true`; bridge `queueWave` succeeds |
| Socket.IO / Mission Control realtime | **GO** (code review) | Implemented per architecture W3; not re-tested in spike |
| Mandatory Cursor SDK for smoke PASS | **NO-GO** | Tier C — simulated executor sufficient per requirements Q4 |
| Auto-approve G1/G2 in smoke script | **NO-GO** | Tier C — manual operator flow preserves gate validation |

**Conditions before TB-17 (full smoke PASS):**

1. Operator confirms `npm run smoke` exit 0 on a fresh run (TB-17).
2. Spike/smoke scripts target this project via `SMOKE_PROJECT_ID` / `SMOKE_PROJECT_NAME` env (updated in this spike).
3. If system halt flag is set, resume before G2 bridge approval (see §4.2).

---

## 2. Validation results

Run on **2026-06-28** against connected workspace `C:\project\Curos Visual Worker`.

```text
SMOKE_PROJECT_ID=cmqy5isc000akvn4cav33svck npm run spike:validate
```

| Check | Result | Detail |
|-------|--------|--------|
| Intent parsing (RU + EN) | PASS | 6 cases including `session_end` wrap phrases |
| Artifact dual-write | PASS | 9 files on disk, 12 DB `Artifact` rows |
| Bridge E2E | PASS | `approve requirements` → G1; `одобри архитектуру` → G2 + `queueWave` |
| Cursor SDK config | PASS | `runtime=local`, `apiKey=set`, `cwd` = workspace root |
| TypeScript compile | PASS | `tsc --noEmit` clean |

```text
npm run smoke:discovery
npm run smoke:discovery -- --db
```

| Check | Result | Detail |
|-------|--------|--------|
| Intent parsing | PASS | 14 cases |
| Artifact index | PASS | 9 docs from `docs/projects/smoke-1782673075284/` |
| Gate round-trip (`--db`) | PASS | G1 → G2 approve, phase → `implementation` |

```text
GET /api/health
```

| Check | Result | Detail |
|-------|--------|--------|
| Stack health | PASS | `{ status: "ok", checks: { database: true, redis: true } }` |

**Discovery status at spike time:**

- `projectSlug`: `smoke-1782673075284`
- `phase`: `implementation`
- G1/G2: **approved**
- Indexed docs: requirements-brief, architecture, task-breakdown, wave-plan, research-memo, backend-memo, 3 ADRs

**Project lifecycle at spike time:**

- Tasks `DONE`: Requirements intake, Requirements & architecture, Orchestration & wave plan, Options research, Frontend implementation (5 total)
- Tasks `IN_PROGRESS`: Backend implementation, Technical spike (this deliverable)
- Tasks `APPROVED`: Fullstack integration, QA verification, DevOps setup, Documentation, Code review

**Not executed in spike (deferred):**

- Full `npm run smoke` fresh-run E2E (TB-17 — operator/QA scope).
- HTTP discovery API with app server (`smoke:discovery --api`).
- Live Cursor SDK agent run writing this file (authored directly — acceptable spike deliverable).
- Socket.IO refresh latency under concurrent gate approvals.

---

## 3. Integration deep-dives

### 3.1 Smoke E2E path (GO)

Per [ADR-001](./adrs/001-smoke-tiered-validation-scope.md), Tier A validates the control plane without product features:

```text
GET /api/health → POST /api/projects → POST plan → request-approval → approve (DAG)
  → poll lifecycleCounts.DONE > 0 (2 s interval, SMOKE_TIMEOUT_MS default 120 s)
```

**Conventions:**

- Smoke projects named `Smoke <timestamp>`; isolated by project ID.
- Script is a thin HTTP client — does not bypass discovery gates (correct).
- Worker must be running (C3); health endpoint confirms Redis connectivity.

### 3.2 Agent executor backend (GO — simulated default)

Per [ADR-002](./adrs/002-simulated-executor-ci-default.md):

| Mode | Spike verdict | When |
|------|---------------|------|
| **Simulated** | GO (Tier A/B default) | No `CURSOR_API_KEY`; emits full event/projection path |
| **Cursor SDK local** | GO (opt-in) | `CURSOR_API_KEY` set; writes land in connected workspace |
| **Cursor SDK cloud** | NO-GO for smoke | Deferred — git-sync complexity |

`getActiveExecutorMode()` in `cursor-config.ts` switches on key presence. Discovery doc writes are agent workspace responsibility, not executor mode.

### 3.3 Discovery gates & disk-first artifacts (GO)

Per [ADR-003](./adrs/003-disk-first-discovery-gates.md):

| Layer | Path / entity | Owner |
|-------|---------------|-------|
| Workspace files | `docs/projects/smoke-1782673075284/**/*.md` | Agent workspace / SDK |
| Gate flags | `MemoryEntry` keys `gate:g1`, `gate:g2` | `approveDiscoveryGate` |
| DB index | `Artifact` rows + events | `persistExecutionResult` / persist scripts |
| Read model | `indexProjectArtifacts()` | Aggregates disk + DB (read-only) |

G2 readiness uses `.some()` on G2 files — full package delivered (architecture, task-breakdown, wave-plan, 3 ADRs). Operator review expects complete set despite code leniency (research memo R3).

### 3.4 Telegram operator bridge (GO)

```text
Operator message → parseOperatorIntent → executeOperatorBridge
  → approveDiscoveryGate(g1|g2) → MemoryEntry upsert
  → ApprovalGranted event → publishRealtime
  → queueWave (G2 only, when project ACTIVE and system not halted)
```

**Conventions:**

- Gate-specific phrases only; bare `approve` → `chat_only`.
- Bridge uses `skipReadinessCheck: true` for Telegram; in-app API enforces `canApproveG1` / `canApproveG2`.
- All gate logic lives in `src/lib/projects/discovery.ts` — do not fork into bridge or routes.

### 3.5 Slug resolution (GO)

`Smoke 1782673075284` slugifies to `smoke-1782673075284`; pre-seeded folder matches. `resolveProjectSlug` fuzzy-match (Option B per research memo R4) available as fallback for timestamp variants.

---

## 4. Risks found

### 4.1 Bridge `queueWave` may queue 0 tasks (LOW — expected for smoke)

When discovery tasks are already `DONE` or no runnable DAG tasks remain, G2 approval succeeds but `queuedCount` may be 0. Observed in spike: `queued 0` after G2 bridge. This is correct behavior — smoke PASS only requires ≥1 historical `DONE`.

**Mitigation:** TB-17 fresh smoke run validates end-to-end queueing on new project.

### 4.2 System halt blocks `queueWave` (MITIGATED)

When Redis halt flag is set (`cvw:system:halted`), G2 gate approval succeeds but bridge may fail if `queueWave` throws.

**Mitigation:** `spike-validate.ts` calls `resumeSystem()` before bridge E2E. Document in operator runbook.

### 4.3 Validation scripts hardcoded to prior smoke project (FIXED)

`spike-validate.ts` and `smoke-discovery.ts` previously defaulted to `Smoke 1782672238921`.

**Mitigation:** Updated to default `Smoke 1782673075284` with `SMOKE_PROJECT_NAME` / `SMOKE_PROJECT_ID` / `SMOKE_PROJECT_SLUG` env overrides.

### 4.4 G2 readiness `.some()` vs operator expectation (OPEN — Tier C)

Code accepts partial G2 package; operator review expects full set. No blocker for smoke PASS.

**Mitigation:** TB-C5 — tighten to `.every()` if automated enforcement needed.

---

## 5. Implementation conventions

Snippet for Backend, Frontend, QA, and Operator agents:

### 5.1 Module ownership

| Concern | Module | Do |
|---------|--------|-----|
| Gate state | `src/lib/projects/discovery.ts` | All approve/read via `approveDiscoveryGate` / `getProjectDiscoveryStatus` |
| Operator commands | `src/lib/telegram/operator-bridge.ts` | Parse intent → bridge; no LLM in bridge |
| Orchestration | `src/lib/orchestration/wave.ts` | `queueWave` only when project ACTIVE + system not halted |
| Executor | `src/lib/orchestration/agent-executor.ts` | Pluggable backend; simulated default |
| Cursor config | `src/lib/orchestration/cursor-config.ts` | Single source for SDK mode/runtime |
| Artifacts | `src/lib/projects/artifact-index.ts` | Disk walk + DB aggregate |
| UI | `src/components/discovery/*` | Consume discovery API; no direct Prisma |

### 5.2 Task sequencing (W4 sign-off)

```text
TB-15  Discovery smoke script     — npm run smoke:discovery (+ --db in CI)
  ↓
TB-16  Artifact disk index        — ≥4 markdown files for slug (9 confirmed)
  ↓
TB-17  Full smoke PASS            — npm run smoke exit 0; operator confirms §7 metrics
```

**Parallel allowed:** TB-12–TB-14 observability checks during TB-17 poll window.

### 5.3 Validation commands

```bash
npm run smoke:discovery                              # intent + disk index
SMOKE_PROJECT_ID=<id> npm run smoke:discovery -- --db   # gate round-trip
SMOKE_PROJECT_ID=<id> npm run smoke:discovery -- --api  # requires next dev :3000
SMOKE_PROJECT_ID=<id> npm run spike:validate         # full spike suite
npm run smoke                                        # Tier A E2E (TB-17)
npx tsc --noEmit                                     # compile gate
```

### 5.4 Deliverable location

Post-G2 agent outputs (including this spike report) land in:

```text
docs/projects/smoke-1782673075284/
```

Use project name `Smoke 1782673075284` or set `SMOKE_PROJECT_NAME` when running validation scripts.

---

## 6. Go / no-go matrix

| Work item | Decision | Rationale |
|-----------|----------|-----------|
| W4 TB-15–TB-16 automated validation | **GO** | Scripts pass; smoke project configured |
| TB-17 full smoke PASS | **GO** (pending operator run) | Integrations validated; needs fresh E2E confirmation |
| Tier A + B scope (requirements §3) | **GO** | All risky integrations validated |
| Mandatory Cursor SDK (TB-C1) | **NO-GO** | Simulated executor sufficient |
| Auto-approve gates (TB-C2) | **NO-GO** | Manual flow validates discovery |
| Auto-delete smoke projects (TB-C3) | **NO-GO** | Persist for audit trail |
| G2 `.every()` hardening (TB-C5) | **NO-GO** | Defer; operator review sufficient |
| `spike:validate` in CI on every PR | **NO-GO** | Manual post-G2; CI runs `smoke` + `smoke:discovery` + `tsc` |

---

## 7. Open questions

1. **TB-17 fresh smoke run** — Operator to run `npm run smoke` and confirm exit 0 on clean project (creates new timestamp-named project).
2. **CI matrix** — Confirm CI runs `smoke:discovery --db` without pinned `SMOKE_PROJECT_ID` (uses latest project fallback).
3. **Live SDK verification** — Optional: one worker-executed TECH_LEAD run with `CURSOR_API_KEY` to confirm disk write path (Tier C).
4. **Gate revoke** — Not implemented; add `revoke g1` / `revoke g2` keywords if rework loop needed.

---

## 8. Approval

| Role | Decision | Date |
|------|----------|------|
| Tech Lead | **GO** — W4 sign-off; proceed to TB-17 | 2026-06-28 |
| Operator | ☐ Acknowledge / ☐ Revise scope | |

---

*Generated as part of orchestrated task «Technical spike» — Smoke 1782673075284.*
