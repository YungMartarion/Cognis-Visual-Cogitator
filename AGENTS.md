# Agent Instructions — Cognis Visual Cogitator

## Project

**Cognis Visual Cogitator** — internal AI agent control plane to orchestrate fixed-role agents with approval gates, event-sourced audit trail, boards, canvas, and pixel-art office mode.

## Before coding

1. Read `docs/blueprint.md` for product scope.
2. Read `docs/architecture.md` for module boundaries and event flow.
3. Check current delivery phase in `README.md`.

## Architecture rules

- **Events are authoritative for history** — use `emitSystemEvent()` from `src/lib/events/emitter.ts`.
- **Do not bypass approval gate** — orchestration waves require `ApprovalGranted` before `WaveQueued`.
- **Minimal scope per task** — one architectural concern per agent assignment.
- **Match existing conventions** — Next.js App Router, Prisma in `src/lib/prisma.ts`, BullMQ in `src/lib/orchestration/`.

## Verification

```bash
npm run lint
npm run build
curl http://localhost:3000/api/health
```

## Working from Cursor IDE

- **Control plane here, execution in Cursor** — approvals, boards, and events stay in Cognis; agent tasks dispatch to Cursor via `@cursor/sdk` when `CURSOR_API_KEY` is set.
- **Worker must run locally** with the SDK backend (`npm run worker`); the Next.js dev server alone uses simulated execution.
- **Repo path matters** — set project repo `localPath` or `CURSOR_LOCAL_CWD` so local SDK runs target the correct workspace.
- **Graceful fallback** — without an API key, `defaultExecutorBackend` handles runs; never bypass the approval gate to run agents manually outside the event trail.
- Full setup: `docs/cursor-integration.md`.

## Phase boundaries

| Phase | Focus |
|-------|-------|
| 1 | Foundation — schema, events, queues, auth, Mission Control |
| 2 | Orchestration — projects, approvals, root orchestrator |
| 3 | Operator UI — boards, artifacts, metrics |
| 4 | Visual — canvas, office mode |
| 5 | Telegram remote control |

## Forbidden without ADR

- Changing the `Event` model contract
- Adding a second source of truth for task state outside projections
- Multi-user RBAC (out of MVP scope)
