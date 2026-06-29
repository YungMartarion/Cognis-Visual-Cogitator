# Cognis Visual Cogitator

**Cognis Visual Cogitator** — internal AI agent control plane for orchestrating fixed-role agents in a Cursor-style development workflow.

> **Project handbook (EN):** [docs/en/PROJECT.md](docs/en/PROJECT.md) · **PDF (EN):** [docs/en/Cognis-Visual-Cogitator.pdf](docs/en/Cognis-Visual-Cogitator.pdf) · **Docs index:** [docs/README.md](docs/README.md) · **Handbook (RU):** [docs/ru/PROJECT.md](docs/ru/PROJECT.md)

Implements the [control plane blueprint](docs/blueprint.md): Mission Control dashboard, per-agent boards, canvas, pixel-art office mode, Telegram control, halt/resume, in-app agent chat, Cursor SDK, and an append-only event backbone.

## Stack

| Layer | Technology |
|-------|------------|
| App | Next.js 16 (App Router) |
| Database | PostgreSQL + Prisma |
| Queue | Redis + BullMQ |
| Realtime | Socket.IO on port 3001 (worker process) |
| Events | Append-only PostgreSQL event store + projection workers |

## Quick Start

### 1. Prerequisites

- Node.js 20+
- Docker Desktop (for Postgres + Redis)

### 2. Install & configure

```bash
npm install
cp .env.example .env
```

Docker maps **Postgres → 55432** and **Redis → 56379** (non-default ports to avoid conflicts with existing local services).

```bash
npm run docker:up
```

### 3. Apply database schema

```bash
npm run db:push
npm run db:generate
```

Or use the combined setup script:

```bash
npm run setup
```

### 4. Run the app

**Option A — single command (web + worker):**

```bash
npm run dev:all
```

**Option B — two terminals:**

Terminal 1 — web app:

```bash
npm run dev
```

Terminal 2 — background workers (projections + orchestration + Socket.IO + optional Telegram polling):

```bash
npm run worker
```

Open [http://localhost:3000](http://localhost:3000)

Default login (from `.env`):

- Email: `admin@localhost`
- Password: `changeme`

Health check: [http://localhost:3000/api/health](http://localhost:3000/api/health)

## 5-Minute Demo

1. **Start infra + app** — `npm run setup`, then `npm run dev:all` (or `dev` + `worker` in separate terminals).
2. **Create project** — Projects → New project (optional repo URL).
3. **Plan** — Open project → Plan Project (seeds epics, tasks, global + per-agent boards).
4. **Approve** — Request Approval → Approvals → Approve (DAG mode).
5. **Watch execution** — Mission Control live stats update; agents run via Cursor SDK when `CURSOR_API_KEY` is set, otherwise structured executor stubs.
6. **Explore** — Agent detail boards, Artifacts, Events timeline, Canvas graph, Office mode (project selector when multiple projects exist).
7. **Smoke test** — With worker running: `npm run smoke` (creates project → plan → approve → asserts done > 0).

## MVP Checklist

| Capability | Status |
|------------|--------|
| Root orchestrator + fixed-role agents | ✅ |
| Subagent spawning | ✅ |
| Manual approval before launch | ✅ |
| Global + per-agent kanban boards | ✅ |
| Mission Control with live metrics | ✅ |
| Canvas (dependency graph, arch stub, notes) | ✅ |
| Pixel-art office mode (per-project agents) | ✅ |
| Artifact capture and inspection | ✅ |
| Event timeline / audit log | ✅ |
| Telegram notifications + commands | ✅ |
| Repo linkage on project create | ✅ |
| Core metrics (throughput, cycle time, fail rate, rework, review pass, blocked time, approval latency) | ✅ |
| Append-only events + projections | ✅ |
| Structured agent executor (SDK-ready interface) | ✅ |
| Cursor SDK backend (`@cursor/sdk`, optional) | ✅ |
| In-app operator ↔ agent chat | ✅ |
| Socket.IO realtime with reconnect | ✅ |
| E2E smoke script | ✅ |

### Out of MVP scope

Multi-user RBAC, billing, multi-workspace, voice, auto-healing orchestration.

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `REDIS_URL` | Yes | Redis for BullMQ + Socket.IO pub/sub |
| `AUTH_SECRET` | Yes | Session signing secret |
| `ADMIN_EMAIL` | Yes | Single-user login email |
| `ADMIN_PASSWORD` | Yes | Single-user login password |
| `NEXT_PUBLIC_APP_URL` | Yes | App base URL (deep links, CORS) |
| `APP_NAME` | No | Display name (default: `Cognis Visual Cogitator`) |
| `SOCKET_PORT` | No | Socket.IO port (default `3001`) |
| `NEXT_PUBLIC_SOCKET_URL` | No | Client Socket.IO URL |
| `TELEGRAM_BOT_TOKEN` | No | Telegram bot token |
| `TELEGRAM_DEFAULT_CHAT_ID` | No | Default chat for notifications |
| `TELEGRAM_WEBHOOK_SECRET` | No | Webhook validation (production) |
| `TELEGRAM_POLLING` | No | `true` = long-poll in worker (local dev, no public URL) |
| `CURSOR_API_KEY` | No | Cursor SDK API key — enables live agent runs (see [cursor-integration.md](docs/cursor-integration.md)) |
| `CURSOR_RUNTIME` | No | `local` (default) or `cloud` |
| `CURSOR_MODEL` | No | SDK model id (default `composer-2.5`) |
| `CURSOR_LOCAL_CWD` | No | Fallback repo path for local SDK runs |
| `SMOKE_BASE_URL` | No | Smoke test target (default `http://localhost:3000`) |
| `SMOKE_TIMEOUT_MS` | No | Smoke orchestration wait timeout |

## Runbook

### Dev (web + worker)

```bash
npm run dev:all
```

### Dev (web only)

```bash
npm run dev
```

Requires Postgres + Redis for full functionality.

### Worker (required for orchestration)

```bash
npm run worker
```

Starts:

- BullMQ projection worker (boards, metrics, Telegram notify, realtime publish)
- BullMQ orchestration worker (plan, assign, run agents, review)
- Socket.IO server on `SOCKET_PORT`

### Telegram

**Production (webhook):**

```bash
curl "https://api.telegram.org/bot$TOKEN/setWebhook?url=$APP_URL/api/telegram/webhook"
```

**Local dev (polling — no ngrok):**

```env
TELEGRAM_BOT_TOKEN=your-token
TELEGRAM_DEFAULT_CHAT_ID=your-chat-id
TELEGRAM_POLLING=true
```

Restart `npm run worker`. Commands: `/status`, `/project <id>`, `/agents`, `/approve <id>`, `/reject <id>`, `/run <project-id>`, `/pause`, `/resume`, `/blocked`

### Realtime

Socket.IO runs on a **separate port** (not embedded in Next.js). Set:

```env
SOCKET_PORT=3001
NEXT_PUBLIC_SOCKET_URL=http://localhost:3001
```

The client hook reconnects automatically on disconnect and refreshes the page on `update` events. Run `npm run worker` alongside `npm run dev`.

### Verification

```bash
npm run lint
npm run typecheck
npm run build
curl http://localhost:3000/api/health
npm run smoke   # worker must be running
```

**CI:** GitHub Actions runs the same gates on every push/PR to `main` (see [`.github/workflows/ci.yml`](.github/workflows/ci.yml) and [smoke DevOps runbook](docs/projects/smoke-1782673075284/runbook-devops.md)).

## UI Routes

| Route | Description |
|-------|-------------|
| `/` | Mission Control — queue health, approval latency, bottleneck hint, event stream |
| `/projects` | Project list and create |
| `/agents` | Agent directory with status badges |
| `/agents/[id]` | Per-agent board, logs, memory, artifacts, metrics + trend, **operator chat** |
| `/artifacts` | Searchable artifact library |
| `/events` | Paginated audit timeline |
| `/canvas` | Dependency graph, architecture stub, whiteboard notes |
| `/office` | Matrix pixel-art office map (project selector) |
| `/approvals` | Pending approval actions |
| `/settings` | Telegram, socket, orchestration config |

## API (selected)

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/projects` | GET, POST | List / create (seeds agents + boards) |
| `/api/projects/[id]/plan` | POST | Decompose project into epics + DAG tasks |
| `/api/projects/[id]/request-approval` | POST | Request operator approval |
| `/api/approvals/[id]/approve` | POST | Grant approval → queue wave |
| `/api/agents` | GET | List agents (`?projectId`) |
| `/api/agents/[id]/messages` | GET, POST | Agent chat history / send operator message |
| `/api/mission-control/stats` | GET | Queue health, bottleneck, approval latency |
| `/api/telegram/webhook` | POST | Telegram webhook handler |

See [architecture.md](docs/architecture.md) for full module map and event flow.

## Project Structure

```
src/
  app/              # Next.js routes (UI + API)
  components/       # Shared UI (boards, agents, office, canvas, metrics)
  hooks/            # useRealtimeRefresh (reconnect-aware)
  lib/
    orchestration/  # Orchestrator, wave engine, agent-executor, board-sync
    metrics/        # Metric computation + snapshots
    realtime/       # Socket.IO server + Redis pub/sub
    telegram/       # Bot commands, notifications, polling
  workers/          # Projection + orchestration + socket + telegram poll
scripts/
  smoke-mvp.ts      # End-to-end MVP smoke test
```

## Working from Cursor IDE

Use Cognis as the **control plane** and Cursor as the **execution surface** — plan and approve in the browser; agents run against your repo via the Cursor SDK.

1. Open this repo (and target product repos) in **Cursor IDE** on the same machine as `npm run worker`.
2. Set `CURSOR_API_KEY` in `.env` ([integrations dashboard](https://cursor.com/dashboard/integrations)).
3. Link projects to a repo **local path** (or set `CURSOR_LOCAL_CWD`).
4. Restart `npm run worker` — confirm **Settings → Cursor IDE Integration** shows configured.
5. Create project → Plan → Approve → watch agent runs produce real artifacts and logs.
6. Continue refinement in Cursor chat on the same repo; control plane retains audit history and boards.

Without `CURSOR_API_KEY`, orchestration uses the simulated executor (demo/smoke friendly).

## Communicating with agents

Use **in-app chat** to talk to fixed-role agents without launching an orchestration wave:

1. Open **Agents** → pick an agent, or click a desk in **Office mode** (`/office`).
2. Type in **Operator Chat · Чат с агентом** and press **Отправить / Send**.
3. Replies include project context, current task, and recent memory. With `CURSOR_API_KEY`, chat uses a lightweight Cursor SDK prompt; otherwise you get a role-based simulated reply.
4. History is stored in `AgentMessage`, emitted as `AgentMessageSent` / `AgentMessageReceived`, and refreshes live via Socket.IO room `aggregate:{agentId}`.

Chat does **not** bypass the approval gate — assign work through Plan → Approve → Wave for full runs.

Details: [docs/agent-chat-flow.md](docs/agent-chat-flow.md) (EN + RU).

See [docs/cursor-integration.md](docs/cursor-integration.md) for full setup and troubleshooting.

## Related Documents

- **[Project handbook (EN)](docs/en/PROJECT.md)** — comprehensive operator/developer reference
- **[Project guide (RU)](docs/ru/PROJECT.md)** — Russian handbook (same scope)
- [Docs index](docs/README.md) — all documentation
- [Blueprint](docs/blueprint.md) — product definition and MVP scope
- [Architecture](docs/architecture.md) — modules, event flow, agent model
- [Cursor IDE integration](docs/cursor-integration.md) — SDK setup (EN + RU)
- [Agent chat flow](docs/agent-chat-flow.md) — in-app operator ↔ agent chat (EN + RU)

## License

Private / internal use.
