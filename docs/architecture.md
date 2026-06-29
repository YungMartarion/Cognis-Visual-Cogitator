# Architecture

## Overview

**Cognis Visual Cogitator** is an internal AI agent control plane for coordinating fixed-role agents with human approval gates. Events are the authoritative history; read models (boards, dashboards, metrics) are projections.

## Module Map

```
projects/       → Project, Epic, Repo lifecycle
agents/         → Fixed-role agents, runs, subagent links
boards/         → Global + per-agent kanban
orchestration/  → BullMQ waves: sequential, parallel, DAG, mixed
approvals/      → Manual gate before agent execution
artifacts/      → Specs, patches, PR refs, logs
events/         → Append-only store + emitter
metrics/        → Snapshots from projections
telegram/       → Remote control (Phase 5)
office-view/    → Pixel-art navigation layer (Phase 4)
canvas/         → Graph + whiteboard (Phase 4)
auth-local/     → Single-user session
realtime/       → Socket.IO + Redis pub/sub (Phase 3)
```

## Event Flow

```mermaid
flowchart LR
  API[API / Orchestrator] --> Emit[emitSystemEvent]
  Emit --> Store[(events table)]
  Emit --> Queue[BullMQ projections]
  Queue --> Worker[Projection Worker]
  Worker --> ReadModels[Boards / Metrics / UI]
  Worker --> Realtime[Redis pub/sub → Socket.IO]
  Worker --> Telegram[Telegram notifications]
  Emit --> OrchQueue[BullMQ orchestration]
  OrchQueue --> OrchWorker[Orchestration Worker]
  OrchWorker --> Agents[Assign / Run / Review]
```

### System event types

1. `ProjectCreated` → `ProjectPlanned` → `ApprovalRequested`
2. `ApprovalGranted` → `WaveQueued` → `AgentAssigned` → `AgentStarted`
3. `SubagentSpawned` → `ArtifactProduced` → `ReviewRequested`
4. `ReviewPassed` / `ReviewRejected` → `TaskCompleted` / `TaskFailed`
5. `ProjectCompleted`

## Domain Model (Prisma)

Top-level entities: `Project`, `Repo`, `Epic`, `Task`, `TaskDependency`, `Agent`, `AgentRun`, `Board`, `BoardColumn`, `BoardCard`, `Artifact`, `ApprovalRequest`, `Review`, `Event`, `MetricSnapshot`, `TelegramInteraction`, `MemoryEntry`.

Task lifecycle (internal): `draft` → `decomposed` → `awaiting_approval` → `approved` → `queued` → `assigned` → `in_progress` → `blocked` / `in_review` → `done` / `failed`.

Board columns (UI): backlog, ready, in progress, blocked, review, done, failed.

## Agent Roles (baseline)

Orchestrator, PM, Architect, Tech Lead, Backend, Frontend, Fullstack, QA, Reviewer, Researcher, DevOps, Documentation.

Creating a project seeds all fixed-role agents and a global board with standard columns.

## Memory Model

| Scope | Purpose |
|-------|---------|
| Workspace | Architecture decisions, conventions, domain rules, canvas whiteboard notes (`canvas:note:*`) |
| Agent | Role-specific heuristics and execution history |
| Run | Temporary context for one execution wave |

## Design Principles

1. **Events are source of truth for history** — projections can be rebuilt.
2. **Approval before execution** — no agent waves without operator sign-off.
3. **Fixed roles first** — subagent spawning tracked via `SubagentLink`.
4. **Office mode is operational** — navigation into boards/logs, not decoration.

## Phase 1 Deliverables

- [x] Next.js app shell with Matrix-green design system
- [x] Prisma schema for full domain
- [x] Docker Compose (Postgres + Redis)
- [x] Append-only `Event` model + `appendEvent` / `emitSystemEvent`
- [x] BullMQ projection queue + worker
- [x] Local auth (single user)
- [x] Mission Control dashboard
- [x] Project create API with agent/board seeding

## Phase 2 Deliverables

### Orchestration core

| Module | Path | Responsibility |
|--------|------|----------------|
| Root orchestrator | `src/lib/orchestration/orchestrator.ts` | Plan project (epics + DAG tasks), assign/run agents, review stub |
| Wave engine | `src/lib/orchestration/wave.ts` | `WaveQueued` + runnable task selection |
| Subagent spawn | `src/lib/orchestration/subagent.ts` | Create child agent + `SubagentLink` |
| Board sync | `src/lib/orchestration/board-sync.ts` | Map task lifecycle → global + per-agent board columns |
| Agent executor | `src/lib/orchestration/agent-executor.ts` | Structured run output (spec, log, review); Cursor SDK backend when configured |
| Approvals | `src/lib/approvals/service.ts` | Request, approve, reject; triggers wave on grant |
| Orchestration worker | `src/workers/orchestration.ts` | BullMQ jobs |

## Phase 3 Deliverables (Operator UI)

| Feature | Path |
|---------|------|
| Agent directory | `/agents`, `src/lib/agents/queries.ts` |
| Agent detail (board, logs, memory, artifacts, metrics) | `/agents/[id]` |
| Artifact browser + detail | `/artifacts`, `/artifacts/[id]` |
| Event timeline (paginated, filtered) | `/events`, `queryEvents()` |
| Metrics projection | `src/lib/metrics/compute.ts`, extended `src/workers/projections.ts` |
| Mission Control live stats | `MissionControlLive`, `/api/mission-control/stats` |
| Socket.IO realtime | `src/lib/realtime/socket.ts` (worker :3001), `useRealtimeRefresh` hook |

## Phase 4 Deliverables (Visual Layer)

| Feature | Path |
|---------|------|
| Canvas — dependency graph | `/canvas`, `/api/projects/[id]/canvas` |
| Architecture map stub | Canvas "arch" mode |
| Whiteboard notes | `MemoryEntry` WORKSPACE `canvas:note:*` |
| Office mode | `/office`, `src/components/office/office-view.tsx` |

## Phase 5 Deliverables (Telegram)

| Feature | Path |
|---------|------|
| Bot command handler | `src/lib/telegram/bot.ts` |
| Webhook API | `/api/telegram/webhook` |
| Interaction logging | `TelegramInteraction` model |
| Event notifications | Projection worker → `notifyFromEvent` |
| Settings / config display | `/settings` |
| Deep links | `NEXT_PUBLIC_APP_URL` in outbound messages |

## API Summary (Phases 3–5)

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/agents` | GET | List agents (`?projectId`, `?status`) |
| `/api/agents/[id]` | GET | Agent detail + metrics |
| `/api/artifacts` | GET | Search/filter artifacts |
| `/api/artifacts/[id]` | GET | Artifact detail |
| `/api/events` | GET | Paginated events (`cursor`, filters) |
| `/api/mission-control/stats` | GET | Queue health, blocked, parallelism |
| `/api/projects/[id]/canvas` | GET, POST | Graph data + whiteboard notes |
| `/api/projects/[id]/pause` | POST | Pause project |
| `/api/projects/[id]/resume` | POST | Resume + queue wave |
| `/api/system/halt` | POST | Global halt — pause all active projects, cancel runs, drain queue |
| `/api/system/resume` | POST | Clear global halt (projects stay paused until individual resume) |
| `/api/system/status` | GET | Halt flag + queue/run stats |
| `/api/telegram/webhook` | POST | Telegram update handler |

## Realtime Architecture

1. `emitSystemEvent` → projection worker processes event
2. Worker calls `publishRealtime()` → Redis channel `cvw:realtime`
3. Socket.IO server (started with `npm run worker`) subscribes and broadcasts `update` events
4. Client `useRealtimeRefresh` hook triggers `router.refresh()` on updates

## System Halt (global stop)

Operator can halt all agent work from Mission Control, Settings, API, or Telegram (`/halt`, `/resume-all`).

| Module | Path | Responsibility |
|--------|------|----------------|
| Halt service | `src/lib/orchestration/halt.ts` | Redis flag `cvw:system:halted`, cancel runs, pause projects, drain BullMQ |
| API | `/api/system/halt`, `/resume`, `/status` | HTTP control plane |
| Worker guard | `src/workers/orchestration.ts` | Skips jobs when halted |
| Enqueue guard | `enqueueOrchestration`, `queueWave` | Rejects new orchestration while halted |

Events: `SystemHaltRequested` → `ProjectPaused` (per project) + `AgentRunCanceled` (per run) → `SystemHalted`. Resume emits `SystemResumed`. Per-project `/api/projects/[id]/pause` remains; global halt is a superset.

Resume clears the halt flag only — paused projects and canceled tasks are not auto-restarted.

## Known Limitations (post-MVP)

- Cloud Cursor runs require repo URLs on the project; local runs require `localPath` or `CURSOR_LOCAL_CWD`
- Socket.IO runs on separate port (3001), not embedded in Next.js server
- Telegram webhook still requires public URL in production (use `TELEGRAM_POLLING=true` locally)
