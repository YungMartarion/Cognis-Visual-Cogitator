# Cognis Visual Cogitator — Project Handbook

Internal control plane for orchestrating fixed-role AI agents with approval gates, event-sourced audit trail, kanban boards, canvas, pixel-art office mode, and remote control via Telegram.

**Audience:** PM / agent lead, orchestration operator, developer integrating the Cursor SDK.

---

## Table of Contents

1. [What It Is and Who It Is For](#what-it-is-and-who-it-is-for)
2. [Architecture](#architecture)
3. [Quick Start](#quick-start)
4. [Main Screens](#main-screens)
5. [Workflows](#workflows)
6. [Environment Variables](#environment-variables)
7. [API Reference](#api-reference)
8. [Repository Structure](#repository-structure)
9. [Troubleshooting](#troubleshooting)
10. [Roadmap and Beyond MVP](#roadmap-and-beyond-mvp)
11. [Related Documents](#related-documents)

---

## What It Is and Who It Is For

**Cognis Visual Cogitator** is not a SaaS product — it is an internal **command center** for AI-assisted development. The operator sees project and agent status, plans work, **manually approves** task waves, inspects artifacts and metrics, and communicates with agents in the app or via Telegram.

| Role | What they do in the system |
|------|----------------------------|
| **Operator / PM** | Creates projects, plans, approvals, Mission Control monitoring, halt/resume |
| **Agent lead** | Assigns tasks, views agent boards, canvas, office mode |
| **Developer** | Connects Cursor SDK, sets repo `localPath`, extends code in the IDE |

### Key Capabilities (MVP Complete)

- Root orchestrator + 12 fixed agent roles (Orchestrator, PM, Architect, …)
- Subagent spawning
- Manual approval before agent runs
- Global and per-agent kanban boards
- Mission Control with live metrics
- Canvas: dependency graph, architecture stub, whiteboard notes
- Pixel-art office mode (Matrix-style)
- Artifacts, event timeline, metrics
- In-app operator ↔ agent chat
- Global halt/resume for all agents
- Cursor SDK backend (optional)
- Telegram: notifications, commands, orchestrator chat
- Discovery gates (G1/G2) for project docs
- Achievements (agent gamification)

---

## Architecture

### Stack

| Layer | Technology |
|-------|------------|
| App | Next.js 16 (App Router) |
| Database | PostgreSQL + Prisma |
| Queues | Redis + BullMQ |
| Realtime | Socket.IO (separate port, worker process) |
| History | Append-only event store + projection workers |

### Principles

1. **Events are the source of truth for history.** Boards and metrics are projections — they can be rebuilt.
2. **Approval before execution.** Without `ApprovalGranted`, a wave is not queued.
3. **Control plane here, execution in Cursor** (when `CURSOR_API_KEY` is set).

### Event Flow (Summary)

```
API / Orchestrator → emitSystemEvent → events (PostgreSQL)
                    → BullMQ projections → boards, metrics, Telegram, Socket.IO
                    → BullMQ orchestration → assign / run / review agents
```

Typical chain:

`ProjectCreated` → `ProjectPlanned` → `ApprovalRequested` → `ApprovalGranted` → `WaveQueued` → `AgentAssigned` → `AgentStarted` → `ArtifactProduced` → `ReviewPassed`/`ReviewRejected` → `TaskCompleted`/`TaskFailed`

More detail: [architecture.md](../architecture.md).

```mermaid
flowchart LR
  UI[Web UI / API] --> Emit[emitSystemEvent]
  Emit --> Store[(events)]
  Emit --> ProjQ[Projection queue]
  Emit --> OrchQ[Orchestration queue]
  ProjQ --> Boards[Boards / Metrics]
  ProjQ --> RT[Socket.IO]
  ProjQ --> TG[Telegram]
  OrchQ --> Agents[Agent runs]
  Agents --> SDK[Cursor SDK / Simulator]
```

---

## Quick Start

### Requirements

- Node.js 20+
- Docker Desktop (Postgres + Redis)

### 1. Install

```bash
npm install
cp .env.example .env
```

### 2. Infrastructure

Docker runs **Postgres on port 55432** and **Redis on 56379** (non-default ports to avoid conflicts with local services).

```bash
npm run docker:up
npm run db:push
npm run db:generate
```

Or in one command:

```bash
npm run setup
```

### 3. Run

**Recommended — web + worker in one command:**

```bash
npm run dev:all
```

**Or two terminals:**

```bash
# Terminal 1
npm run dev

# Terminal 2
npm run worker
```

Open [http://localhost:3000](http://localhost:3000).

**Default login** (from `.env`):

- Email: `admin@localhost`
- Password: `changeme`

**Health check:** [http://localhost:3000/api/health](http://localhost:3000/api/health)

### 4. Smoke Test

With the worker running:

```bash
npm run smoke
```

Creates a project → plan → approve → verifies tasks move to done.

### 5. Five-Minute Demo

1. `npm run setup` → `npm run dev:all`
2. **Projects** → New project (optional `repoUrl` or `localPath`)
3. Open project → **Plan Project**
4. **Request Approval** → **Approvals** → Approve
5. Watch Mission Control and agent pages
6. With `CURSOR_API_KEY` — real runs via Cursor SDK; otherwise the simulator

---

## Main Screens

| Route | Name | Purpose |
|-------|------|---------|
| `/` | **Mission Control** | Queue, approval latency, bottleneck, discovery strip, halt controls, agent chats |
| `/projects` | **Projects** | List and create projects |
| `/projects/[id]` | **Project detail** | Plan, approval, discovery gates, repo path, task graph, delete |
| `/agents` | **Agents** | Agent catalog with statuses |
| `/agents/[id]` | **Agent detail** | Board, logs, memory, artifacts, metrics, **operator chat**, achievements |
| `/approvals` | **Approvals** | Pending operator decisions |
| `/artifacts` | **Artifacts** | Artifact search |
| `/artifacts/[id]` | **Artifact detail** | Single artifact view |
| `/events` | **Events** | Paginated audit timeline |
| `/canvas` | **Canvas** | Dependency graph, architecture stub, whiteboard notes |
| `/office` | **Office** | Pixel-art office map; click a desk → agent panel and chat |
| `/settings` | **Settings** | Telegram, Socket.IO, Cursor SDK status, halt controls |
| `/login` | **Login** | Local authentication (single-user) |

### Mission Control (`/`)

Main dashboard: BullMQ queue health, blocked tasks, pending approvals, running agents, bottleneck hint, throughput trend, executor status (simulated vs cursor-sdk), discovery overview, links to recent agent chats.

### Office Mode (`/office`)

Dark-green pixel-art map in Matrix style. Not decoration: clicking an agent opens a panel with board, status, and compact chat. With multiple projects — project selector. Floor comms (simulated messages between agents) via `/api/office/comms`.

### Canvas (`/canvas`)

Project task graph visualization, architecture mode (stub), whiteboard notes (stored in `MemoryEntry` with key `canvas:note:*`).

---

## Workflows

### Create Project → Plan → Approval → Wave

```mermaid
sequenceDiagram
  participant Op as Operator
  participant API as API
  participant Orch as Orchestrator
  participant Appr as Approvals

  Op->>API: POST /api/projects
  Note over API: Creates agents + boards
  Op->>API: POST /api/projects/{id}/plan
  Note over Orch: Epics, tasks, DAG
  Op->>API: POST /api/projects/{id}/request-approval
  Op->>API: POST /api/approvals/{id}/approve
  Note over Appr: ApprovalGranted → WaveQueued
  Orch->>Orch: assign-agent → run-agent
```

**UI steps:**

1. **Projects** → create project (`name`, optional `repoUrl` **or** `localPath` — not both).
2. On project page → **Plan Project** (`POST /api/projects/[id]/plan`). Optionally `{ "async": true }` to queue in the background.
3. **Request Approval** — execution mode: `SEQUENTIAL`, `PARALLEL`, `DAG`, `MIXED`.
4. **Approvals** → Approve or Reject.
5. After approve the wave is queued automatically. Re-launch: `POST /api/projects/[id]/launch-wave`.

**Discovery gates (optional):**

For projects with docs in `docs/projects/<slug>/`:

- **G1** — `requirements-brief.md`
- **G2** — `architecture.md`, `task-breakdown.md`, `wave-plan.md`

`GET /api/projects/[id]/discovery` — status; `POST` with `{ "gate": "g1"|"g2", "queueWave": true }` — approve gate.

### Agent Chat

In-app chat **does not replace** orchestration and **does not bypass** the approval gate.

| Where | How |
|-------|-----|
| `/agents/[id]` | **Operator Chat** panel |
| `/office` | Click desk → compact chat |
| `/` | **Agent Chats** block |

**Flow:** `GET /api/agents/[id]/messages` → operator sends → `POST` with `{ "content": "..." }` → reply (Cursor SDK or role-based simulation) → `AgentMessageSent` / `AgentMessageReceived` events → Socket.IO room `aggregate:{agentId}`.

More detail: [agent-chat-flow.md](../agent-chat-flow.md).

### Halt / Resume All Agents

**Global halt** — emergency stop of all orchestration:

- Pauses all ACTIVE projects
- Cancels in-flight `AgentRun`
- Drains BullMQ orchestration queue
- Redis flag `cvw:system:halted`

| Action | API | UI |
|--------|-----|-----|
| Halt | `POST /api/system/halt` `{ "reason": "..." }` | Mission Control, Settings |
| Resume (clear halt) | `POST /api/system/resume` | Mission Control, Settings |
| Status | `GET /api/system/status` | — |

**Important:** `resume` only clears the global halt. Projects remain PAUSED — resume each: `POST /api/projects/[id]/resume` or Telegram `/resume <project-id>`.

**Per-project pause:** `POST /api/projects/[id]/pause` — without global halt.

**Telegram:** `/halt`, `/resume-all` (not to be confused with `/resume <project-id>`).

### Cursor SDK Integration

Control plane in the browser; worker sends tasks to Cursor via `@cursor/sdk`.

1. Get a key: [cursor.com/dashboard/integrations](https://cursor.com/dashboard/integrations)
2. In `.env`:

```env
CURSOR_API_KEY="cursor_..."
CURSOR_RUNTIME=local
CURSOR_MODEL="composer-2.5"
CURSOR_LOCAL_CWD="C:\\path\\to\\repo"
```

3. Restart the **worker** (not just `npm run dev`)
4. Check **Settings** — status should show `cursor-sdk`
5. Set project `localPath` (`PATCH /api/projects/[id]/repo`) or `CURSOR_LOCAL_CWD`

Without a key — simulated executor (demo, smoke).

More detail: [cursor-integration.md](../cursor-integration.md).

### Telegram

Lightweight remote control: event notifications, commands, chat with Root Orchestrator.

**Production (webhook):**

```bash
curl "https://api.telegram.org/bot$TOKEN/setWebhook?url=$APP_URL/api/telegram/webhook"
```

**Local dev (polling, no public URL):**

```env
TELEGRAM_BOT_TOKEN=your-token
TELEGRAM_DEFAULT_CHAT_ID=your-chat-id
TELEGRAM_POLLING=true
```

Restart `npm run worker`.

| Command | Action |
|---------|--------|
| `/start` | Register chat, help |
| `/status`, `/help` | Mission Control summary + halt status |
| `/project <id>` | Project details + deep link |
| `/agents` | Agent list |
| `/approve <request-id>` | Approve |
| `/reject <request-id>` | Reject |
| `/run <project-id>` | Queue wave |
| `/pause <project-id>` | Pause project |
| `/resume <project-id>` | Resume project + wave |
| `/halt [reason]` | Global halt |
| `/resume-all` | Clear global halt |
| `/blocked` | Blocked tasks |
| `/chat <text>` | Explicit orchestrator message |
| *(any text)* | Root Orchestrator chat (same history as control plane) |

Optional: `TELEGRAM_ORCHESTRATOR_AGENT_ID`, `TELEGRAM_PROJECT_ID` to bind chat context.

### Realtime (Socket.IO)

Socket.IO runs on a **separate port** (default 3001), in the worker process:

```env
SOCKET_PORT=3001
NEXT_PUBLIC_SOCKET_URL=http://localhost:3001
```

Client hook `useRealtimeRefresh` reconnects and calls `router.refresh()` on `update` events.

### Achievements

Gamification of agent progress (tasks done, review pass rate, role-specific, etc.). Catalog: `GET /api/achievements`. Per-agent: `GET /api/agents/[id]/achievements`. Toast notifications in app shell.

---

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | Yes | — | PostgreSQL connection string |
| `REDIS_URL` | Yes | — | Redis for BullMQ and Socket.IO pub/sub |
| `AUTH_SECRET` | Yes | — | Session signing secret |
| `ADMIN_EMAIL` | Yes | — | Single-user email |
| `ADMIN_PASSWORD` | Yes | — | Password |
| `NEXT_PUBLIC_APP_URL` | Yes | `http://localhost:3000` | Base URL (deep links, CORS) |
| `APP_NAME` | No | `Cognis Visual Cogitator` | Display name |
| `SOCKET_PORT` | No | `3001` | Socket.IO server port |
| `NEXT_PUBLIC_SOCKET_URL` | No | `http://localhost:3001` | Client Socket.IO URL |
| `TELEGRAM_BOT_TOKEN` | No | — | Telegram bot token |
| `TELEGRAM_DEFAULT_CHAT_ID` | No | — | Chat ID for notifications |
| `TELEGRAM_WEBHOOK_SECRET` | No | — | Webhook validation (production) |
| `TELEGRAM_POLLING` | No | `false` | `true` — long-poll in worker (local dev) |
| `TELEGRAM_ORCHESTRATOR_AGENT_ID` | No | — | Bind orchestrator agent |
| `TELEGRAM_PROJECT_ID` | No | — | Bind project for Telegram |
| `CURSOR_API_KEY` | No | — | Cursor SDK key |
| `CURSOR_RUNTIME` | No | `local` | `local` or `cloud` |
| `CURSOR_MODEL` | For local | `composer-2.5` | Model id for SDK |
| `CURSOR_LOCAL_CWD` | No | `process.cwd()` | Fallback workspace for local runs |
| `SMOKE_BASE_URL` | No | `http://localhost:3000` | URL for smoke test |
| `SMOKE_TIMEOUT_MS` | No | `120000` | Smoke orchestration timeout |

> **Do not commit** real keys or passwords. Keep them in `.env` only.

---

## API Reference

All routes under `/api`. Authentication — session cookie after `POST /api/auth/login`.

### Auth

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/auth/login` | POST | `{ "email", "password" }` — session |
| `/api/auth/logout` | POST | Log out |

### Health & System

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/health` | GET | Postgres + Redis checks; `status: ok\|degraded` |
| `/api/system/halt` | POST | Global halt; body: `{ "reason"?: string }` |
| `/api/system/resume` | POST | Clear global halt |
| `/api/system/status` | GET | `halted`, `reason`, last halt stats |

### Projects

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/projects` | GET | List projects |
| `/api/projects` | POST | Create: `{ name, description?, repoUrl? \| localPath? }` |
| `/api/projects/[id]` | GET | Details + task graph |
| `/api/projects/[id]` | DELETE | Delete; `?removeDocs=true` — remove on-disk docs |
| `/api/projects/[id]/plan` | POST | Decompose; `{ "async"?: true }` |
| `/api/projects/[id]/request-approval` | POST | `{ title?, description?, executionMode? }` |
| `/api/projects/[id]/launch-wave` | POST | `{ executionMode? }` — queue wave |
| `/api/projects/[id]/pause` | POST | Pause project |
| `/api/projects/[id]/resume` | POST | Resume + queue wave |
| `/api/projects/[id]/repo` | PATCH | `{ "localPath": "..." }` — repo path |
| `/api/projects/[id]/tasks` | GET | Task list |
| `/api/projects/[id]/tasks` | POST | Create task manually |
| `/api/projects/[id]/canvas` | GET | Task graph + whiteboard notes |
| `/api/projects/[id]/canvas` | POST | `{ "content": "..." }` — new note |
| `/api/projects/[id]/discovery` | GET | Discovery gate status |
| `/api/projects/[id]/discovery` | POST | `{ "gate": "g1"\|"g2", "queueWave"?: boolean }` |

### Approvals

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/approvals` | GET | List; `?status=PENDING\|APPROVED\|REJECTED` |
| `/api/approvals/[id]/approve` | POST | `{ executionMode? }` — grant + wave |
| `/api/approvals/[id]/reject` | POST | Reject |

### Agents

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/agents` | GET | `?projectId`, `?status` |
| `/api/agents/[id]` | GET | Details + metrics |
| `/api/agents/[id]/messages` | GET | Chat history |
| `/api/agents/[id]/messages` | POST | `{ "content": "..." }` — message + reply |
| `/api/agents/[id]/achievements` | GET | Agent achievements |

### Artifacts & Events

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/artifacts` | GET | `?type`, `?taskId`, `?agentId`, `?q`, `?limit` |
| `/api/artifacts/[id]` | GET | Artifact details |
| `/api/events` | GET | `?limit`, `?cursor`, `?eventType`, `?aggregateType`, `?aggregateId` |

### Mission Control

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/mission-control/stats` | GET | Queue, blocked, approvals, executor, trends |
| `/api/mission-control/discovery` | GET | Discovery overview (up to 5 projects) |

### Office & Achievements

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/office/comms` | GET | `?projectId` (required), `?limit`, `?after` — floor comms |
| `/api/achievements` | GET | Achievement catalog |

### Telegram

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/telegram/webhook` | POST | Webhook handler (production) |
| `/api/telegram/webhook` | GET | Health/info stub |

### Execution Modes (Approval / Wave)

`ExecutionMode` enum values: `SEQUENTIAL`, `PARALLEL`, `DAG`, `MIXED`.

---

## Repository Structure

```
c:\project\Curos Visual Worker\
├── docs/                    # Documentation
│   ├── README.md            # Docs index
│   ├── en/PROJECT.md        # This file
│   ├── ru/PROJECT.md        # Russian handbook
│   ├── blueprint.md
│   ├── architecture.md
│   ├── cursor-integration.md
│   ├── agent-chat-flow.md
│   └── projects/            # Discovery artifacts for specific projects
├── prisma/schema.prisma     # Domain model
├── scripts/
│   ├── smoke-mvp.ts         # E2E smoke
│   └── smoke-discovery.ts   # Discovery smoke
├── src/
│   ├── app/                 # Next.js routes (UI + API)
│   │   ├── api/             # REST endpoints
│   │   ├── agents/, projects/, office/, canvas/, …
│   ├── components/          # UI: boards, agents, office, discovery, system
│   ├── hooks/               # useRealtime, useProjectDiscovery, useFloorComms
│   ├── lib/
│   │   ├── orchestration/   # Orchestrator, wave, halt, cursor-sdk-backend
│   │   ├── approvals/       # Approval service
│   │   ├── agents/          # Queries, chat-service
│   │   ├── projects/        # create, discovery, local-path
│   │   ├── events/          # Emitter, store
│   │   ├── metrics/         # Compute, snapshots
│   │   ├── realtime/        # Socket.IO + Redis pub/sub
│   │   ├── telegram/        # Bot, polling, operator-bridge
│   │   └── achievements/    # Definitions, evaluator
│   └── workers/             # index.ts — projections + orchestration + socket + telegram
├── docker-compose.yml       # Postgres :55432, Redis :56379
├── .env.example
├── AGENTS.md                # Rules for coding agents
└── package.json
```

### npm Scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Next.js dev server (:3000) |
| `npm run worker` | Projections + orchestration + Socket.IO + Telegram polling |
| `npm run dev:all` | `dev` + `worker` in parallel |
| `npm run setup` | docker:up + db:push + db:generate |
| `npm run docker:up` / `docker:down` | Docker Compose |
| `npm run db:push` / `db:generate` / `db:migrate` / `db:studio` | Prisma |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run smoke` | E2E MVP smoke test |
| `npm run smoke:discovery` | Discovery smoke |
| `npm run spike:validate` | Spike validation script |
| `npm run docs:pdf` | Generate RU + EN PDF handbooks |
| `npm run docs:pdf:en` | Generate EN PDF only |
| `npm run docs:pdf:ru` | Generate RU PDF only |

### Agent Roles (Baseline)

Orchestrator, PM, Architect, Tech Lead, Backend, Frontend, Fullstack, QA, Reviewer, Researcher, DevOps, Documentation.

On project creation, an agent, global board, and per-agent board are created for each role.

### Board Columns

Backlog → Ready → In Progress → Blocked → Review → Done → Failed

---

## Troubleshooting

### JSON Parse Error / API Returns HTML

**Symptom:** `Unexpected token '<'` when fetching the API.

**Causes:** Next.js dev server not running; wrong URL; redirect to `/login`.

**Fix:** Ensure `npm run dev` or `npm run dev:all` is running; check `curl http://localhost:3000/api/health`; log in via the UI.

### EPERM / EACCES (Windows)

**Symptom:** File access errors during build or Prisma operations.

**Fix:** Close processes holding locks (another `next dev`, antivirus); run terminal as administrator if needed; verify `localPath` points to an existing folder with read/write permissions.

### Ports in Use

| Port | Service |
|------|---------|
| 3000 | Next.js |
| 3001 | Socket.IO (worker) |
| 55432 | Postgres (Docker) |
| 56379 | Redis (Docker) |

**Fix:** `docker compose down`; change `SOCKET_PORT` / `NEXT_PUBLIC_SOCKET_URL`; check `netstat` / Task Manager.

### Stale `.next` / Strange Errors After Update

```bash
# Stop dev
rm -rf .next
npm run build
```

On Windows PowerShell: `Remove-Item -Recurse -Force .next`

### Orchestration Does Not Start

1. **Worker not running** — need `npm run worker` or `dev:all`
2. **System halted** — `GET /api/system/status`; `POST /api/system/resume`
3. **Project PAUSED** — `POST /api/projects/[id]/resume`
4. **No approval** — approve in `/approvals` before wave

### Settings Shows "Simulated" Instead of Cursor SDK

1. Set `CURSOR_API_KEY` in `.env`
2. Restart the **worker** (SDK initializes on worker start)
3. Check log: `[executor] Cursor SDK backend active`

### Agent Edits the Wrong Repository

Set absolute `localPath` on the project page or `CURSOR_LOCAL_CWD` in `.env`. For cloud runtime, the project needs `repoUrl`.

### Realtime Does Not Update

1. Worker is running
2. `NEXT_PUBLIC_SOCKET_URL` points to worker port (3001)
3. No firewall block on localhost:3001

### Telegram Does Not Respond (Local)

1. `TELEGRAM_POLLING=true` in `.env`
2. Restart worker
3. Send `/start` to the bot — chat id will register

### Postgres / Redis Degraded in Health

```bash
npm run docker:up
docker ps   # cvw-postgres, cvw-redis healthy
```

Check `DATABASE_URL` and `REDIS_URL` in `.env` (ports 55432 and 56379).

### Verification Checklist

```bash
npm run lint
npm run build
curl http://localhost:3000/api/health
npm run smoke   # worker must be running
```

---

## Roadmap and Beyond MVP

### Delivered Phases

| Phase | Focus | Status |
|-------|-------|--------|
| 1 | Foundation — schema, events, queues, auth, Mission Control | ✅ |
| 2 | Orchestration — projects, approvals, orchestrator | ✅ |
| 3 | Operator UI — boards, artifacts, metrics, realtime | ✅ |
| 4 | Visual — canvas, office mode | ✅ |
| 5 | Telegram remote control | ✅ |

### Post-MVP Additions (In Code)

- In-app operator ↔ agent chat
- Global system halt/resume
- Cursor SDK backend
- Discovery gates (G1/G2)
- Achievements
- Office floor comms simulation

### Beyond MVP (Not Planned for Current Version)

- Multi-user RBAC
- Billing / multi-workspace
- Voice interface
- Auto-healing orchestration
- Advanced analytics beyond core metrics
- Changing the `Event` model contract without ADR

### Known Limitations

- Socket.IO on a separate port, not embedded in the Next.js server
- Cloud Cursor runs require a Git URL on the project
- Local runs require `localPath` or `CURSOR_LOCAL_CWD`
- Telegram webhook in production requires a public URL (use polling for dev)
- Resume after halt does not automatically restart all projects

---

## Related Documents

| Document | Link |
|----------|------|
| Docs index | [docs/README.md](../README.md) |
| Architecture (EN) | [architecture.md](../architecture.md) |
| Blueprint (EN) | [blueprint.md](../blueprint.md) |
| Cursor SDK | [cursor-integration.md](../cursor-integration.md) |
| Agent chat | [agent-chat-flow.md](../agent-chat-flow.md) |
| Rules for coding agents | [AGENTS.md](../../AGENTS.md) |
| Quick start (EN) | [README.md](../../README.md) |
| Russian handbook | [ru/PROJECT.md](../ru/PROJECT.md) |

---

*Cognis Visual Cogitator — private / internal use.*
