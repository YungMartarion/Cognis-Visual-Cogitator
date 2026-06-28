# Cognis Visual Cogitator Blueprint

## Overview

This document defines an internal all-in-one workspace for orchestrating fixed-role AI agents in a Cursor-style development workflow. The product combines a global orchestration dashboard, a per-agent board system, an interactive canvas, Telegram control, and a pixel-art office visualization layer inspired by Claude Office.[cite:16][cite:17]

The target user is a PM or agent lead who needs to see what agents are doing, assign and approve work, launch orchestrated runs, inspect outputs, and track delivery performance in one place.[cite:16] The technical direction aligns with a Next.js fullstack application using PostgreSQL with Prisma, Redis with BullMQ for orchestration jobs, Socket.IO for realtime updates, and an append-only event log for auditability and replay.[cite:28][cite:29][cite:34][cite:36][cite:31][cite:37]

## Product Definition

The product is an internal control plane rather than a SaaS tool. Its core purpose is to coordinate AI-assisted software delivery across multiple specialized agents while keeping a human approval gate before agent execution.[cite:16]

The workspace should unify five responsibilities:

- Project-level orchestration and decomposition.
- Visibility into active, blocked, and completed agent work.
- Assignment and approval flows for orchestrated task waves.
- Artifact collection across specs, code, logs, and reviews.
- Operational telemetry such as throughput, cycle time, fail rate, rework, and approval latency.[cite:16]

## Core Experience

The workspace should expose four primary views:

| View | Purpose |
|------|---------|
| Global orchestration dashboard | Shows project status, orchestration plan, dependency health, queue state, and approvals. |
| Agent boards | Gives each fixed-role agent its own kanban flow, logs, memory, artifacts, and metrics. |
| Canvas | Visualizes dependency graph, architecture map, mind map, whiteboard notes, and agent-to-task graph. |
| Pixel-art office | Presents a dark green, Matrix-style office map that doubles as a visual operating surface for inspecting agents and opening their boards. |

The pixel-art office is not only decorative. It should act as a working screen where the operator can inspect an agent, open related tasks, and navigate into board, logs, and artifacts.[cite:16]

## Workflow Model

The target flow is:

1. A project is created and linked to a repo.[cite:16]
2. The root orchestrator decomposes the project into epics, tasks, and dependency edges.[cite:16]
3. A human approves the orchestration plan before agents start.[cite:16]
4. Agent lead or orchestrator assigns work in sequential, parallel, DAG-based, or mixed execution modes.[cite:16]
5. Agents execute tasks, produce artifacts, and may spawn subagents in MVP when needed.[cite:16]
6. Reviewer agents inspect outputs and either pass or return work for rework.[cite:16]
7. The operator tracks progress in boards, canvas, and office mode while receiving Telegram updates and approval requests.[cite:16]

This design mirrors the user’s preferred architecture-first and Jira-like flow, but places orchestration and agent observability at the center rather than classic human-only task management.[cite:17][cite:23]

## Agent Model

The initial version should support fixed-role agents. The final role list can be expanded, but the baseline model should cover PM, architect, tech lead or agent lead, backend, frontend, fullstack, QA, reviewer, researcher, DevOps, and documentation roles.[cite:16]

Every agent entity should include:

- Role and display identity.
- Current status.
- Personal task board.
- Memory and context store.
- Chat log and execution timeline.
- Artifact list.
- Metrics snapshot.
- Parent-child relationship metadata for spawned subagents.[cite:16]

A root orchestrator sits above all execution and coordinates the overall task graph. Agents may spawn subagents in MVP, which implies the domain model must represent both ownership and execution lineage.[cite:16]

## Task and Board Model

The board columns requested for the interface are backlog, ready, in progress, blocked, review, done, and failed.[cite:16] These columns describe workflow visibility, but the system also needs internal lifecycle states so orchestration and approval logic remain explicit.

Recommended task lifecycle states:

- `draft`
- `decomposed`
- `awaiting_approval`
- `approved`
- `queued`
- `assigned`
- `in_progress`
- `blocked`
- `in_review`
- `rejected`
- `done`
- `failed`
- `canceled`

Each task card should support the following fields because they were explicitly requested:

- Title
- Description
- Acceptance criteria
- Files
- PR links
- Owner agent
- Parent task
- Priority
- Estimate
- Artifacts
- Logs[cite:16]

The system should support both a global board and a board per agent. This preserves a central PM view while allowing local execution context per specialist agent, similar in spirit to the user’s Jira-like project and card flow requirements.[cite:17]

## Orchestration Engine

The orchestration engine should support four execution patterns in MVP:

- Sequential execution for dependent steps.
- Parallel execution for independent task sets.
- Dependency-based DAG execution for complex graphs.
- Mixed mode for realistic delivery waves.[cite:16]

A Redis plus BullMQ queue is a practical fit for this layer because BullMQ is designed for background job orchestration and recurring or scheduled work patterns.[cite:34][cite:40] Socket.IO is also a practical fit because it can share the same underlying server with Next.js for realtime state propagation across boards, dashboards, and visual office mode.[cite:36]

A recommended orchestration pipeline is:

1. `ProjectCreated`
2. `ProjectPlanned`
3. `ApprovalRequested`
4. `ApprovalGranted`
5. `WaveQueued`
6. `AgentAssigned`
7. `AgentStarted`
8. `SubagentSpawned`
9. `ArtifactProduced`
10. `ReviewRequested`
11. `ReviewPassed` or `ReviewRejected`
12. `TaskCompleted` or `TaskFailed`
13. `ProjectCompleted`

## Event-Sourced Backbone

The user requested an append-only log for agent and task events.[cite:16] That design is well matched to agent systems because an event stream preserves intent, execution history, replayability, and auditability while allowing read models to be projected separately for dashboard views.[cite:31][cite:37]

A practical split is:

- **Event store:** append-only `events` table in PostgreSQL.
- **Operational tables:** normalized current-state tables for fast queries.
- **Projection workers:** BullMQ consumers that update dashboards, metrics, and graph views from the event stream.[cite:34][cite:37]

This approach is stronger than storing only mutable current state because the product explicitly needs audit trail, replay, Telegram notifications, metrics, and multi-view synchronization.[cite:16][cite:31]

## Domain Model

Recommended top-level entities:

| Entity | Role |
|--------|------|
| `Project` | Top-level delivery object linked to one or more repos. |
| `Repo` | Source repository metadata and integration target. |
| `Epic` | Large planning unit within a project. |
| `Task` | Executable unit with dependencies and board placement. |
| `TaskDependency` | DAG edge between tasks. |
| `Agent` | Fixed-role execution actor. |
| `AgentRun` | One concrete execution attempt by an agent. |
| `SubagentLink` | Parent-child spawn relationship between agents or runs. |
| `Board` | Global or per-agent workflow container. |
| `BoardColumn` | Workflow stage definition. |
| `Artifact` | Produced output such as spec, code, diff, PR, log, or screenshot. |
| `ApprovalRequest` | Manual gate before execution. |
| `Review` | Reviewer decision and notes. |
| `Event` | Append-only system event. |
| `TelegramMessage` | Outbound or inbound bot interaction log. |
| `MetricSnapshot` | Materialized metrics for UI rendering. |

## Artifact Model

Artifacts should be first-class because the workspace is not only about task movement; it is about preserving useful work products and evidence. The minimum artifact types for MVP should include markdown/spec, architecture decisions, code, diffs, PR references, logs, review notes, test reports, and screenshots.[cite:16]

Recommended artifact types:

- `plan`
- `spec`
- `adr`
- `code_patch`
- `commit_ref`
- `pr_ref`
- `test_report`
- `review_note`
- `log`
- `screenshot`

Each artifact should support versioning and provenance metadata so the operator can see who produced it, from which task, in which run, and in what sequence.[cite:31][cite:37]

## Memory Model

The requested memory scope includes architecture decisions, code knowledge, and markdown/spec context.[cite:16] A hybrid model is the strongest fit:

- **Shared workspace memory** for project-wide architecture, conventions, domain rules, and accepted decisions.
- **Agent memory** for personal execution history, role-specific heuristics, and local working context.
- **Run context** for temporary context bound to one execution wave.

This hybrid structure prevents every agent from re-learning stable project knowledge while preserving specialized local context needed for deeper execution.[cite:16]

## Telegram Control

Telegram should be treated as a thin remote control surface rather than a full UI. The requested scope includes notifications, bot commands, approve or reject actions, status inspection, and orchestration launch.[cite:16]

Recommended Telegram commands:

- `/status`
- `/project <id>`
- `/agents`
- `/approve <request-id>`
- `/reject <request-id>`
- `/run <project-id>`
- `/pause <project-id>`
- `/resume <project-id>`
- `/blocked`

Telegram messages should deep-link back into the relevant project, board, approval screen, or agent run inside the web app.

## Metrics

The requested agent metrics are throughput, cycle time, fail rate, rework count, review pass rate, blocked time, and token cost.[cite:16] The requested orchestration metrics are epic lead time, parallelism efficiency, bottlenecks, dependency wait time, and approval latency.[cite:16]

These metrics should be derived from the event stream rather than edited manually. That gives consistency across dashboard cards, trend charts, and per-agent inspection views.[cite:31][cite:37]

Recommended metric layers:

| Scope | Metrics |
|-------|---------|
| Agent | Throughput, cycle time, fail rate, rework count, review pass rate, blocked time, token cost. |
| Task graph | Dependency wait time, retry count, stuck nodes, queue age. |
| Project | Epic lead time, approval latency, wave completion time, bottleneck distribution, parallelism efficiency. |

## Frontend Information Architecture

A Next.js fullstack app should organize the interface into these primary areas:

1. **Home / Mission Control** — global orchestration dashboard.
2. **Projects** — project list and project detail pages.
3. **Project Board** — top-level kanban and execution view.
4. **Agent Directory** — roster of all fixed-role agents.
5. **Agent Detail** — board, logs, metrics, memory, artifacts.
6. **Canvas** — graph and whiteboard surface.
7. **Office Mode** — pixel-art Matrix-style visual map.
8. **Approvals** — pending human decisions.
9. **Artifacts** — searchable output library.
10. **Events** — audit log and replay timeline.
11. **Settings** — roles, integrations, Telegram, orchestration defaults.

The user has already shown a preference for dashboard-centric experiences, which supports making Mission Control the default landing view.[cite:26]

## Visual Direction

The requested aesthetic is a dark green Matrix-like pixel-art office.[cite:16] That should become a controlled design system choice rather than a novelty overlay.

Visual principles:

- Deep green-black background surfaces.
- Bright green status accents reserved for live system signals.
- Pixel-art agent avatars and environment tiles.
- Monospace secondary typography for telemetry and logs.
- Clear contrast between decorative office mode and operational data panels.
- Minimal use of color outside green, amber, and red status cues.

The office layer should open panels rather than replace them. Clicking an agent desk, room, or node should transition into the detailed board and execution panel for that agent.

## Recommended Technical Architecture

A practical MVP architecture is:

- **App shell:** Next.js fullstack application.[cite:28]
- **Database:** PostgreSQL via Prisma for relational graph and queryable state.[cite:28]
- **Queue:** Redis + BullMQ for orchestration jobs and projections.[cite:34]
- **Realtime:** Socket.IO for board, event, and office updates.[cite:36]
- **Event backbone:** append-only PostgreSQL event table with projection workers.[cite:31][cite:37]
- **Bot integration:** Telegram bot webhook or polling handler within the application backend.

Recommended internal modules:

- `projects`
- `repos`
- `agents`
- `orchestration`
- `approvals`
- `boards`
- `canvas`
- `artifacts`
- `events`
- `metrics`
- `telegram`
- `office-view`
- `auth-local`

## Prisma Schema Outline

A minimal schema outline should include:

- `Project`
- `Repo`
- `Epic`
- `Task`
- `TaskDependency`
- `Agent`
- `AgentRun`
- `Board`
- `BoardColumn`
- `BoardCard`
- `Artifact`
- `ApprovalRequest`
- `Review`
- `Event`
- `MetricSnapshot`
- `TelegramInteraction`

The `Event` model should include at least:

- `id`
- `aggregateType`
- `aggregateId`
- `eventType`
- `sequence`
- `payload` as JSON
- `causationId`
- `correlationId`
- `createdAt`

The read-model tables can then materialize current state for boards, dashboards, and graphs while keeping the source of truth immutable.[cite:31][cite:37]

## MVP Scope

The MVP should include all core control-plane capabilities requested by the user.[cite:16] That means the MVP is feature-rich, but it still has clear exclusions.

### Included in MVP

- Root orchestrator.
- Fixed-role agents.
- Subagent spawning.
- Manual approval before launch.
- Global orchestration dashboard.
- Per-agent boards.
- Canvas with graph and whiteboard modes.
- Pixel-art office mode.
- Artifact capture and inspection.
- Chat log and event timeline.
- Telegram notifications and commands.
- Repo linkage.
- Core metrics dashboard.
- Append-only audit/event system.[cite:16]

### Excluded from MVP

- Multi-user collaboration.[cite:16]
- RBAC.[cite:16]
- Billing.[cite:16]
- Voice interface.[cite:16]
- Advanced analytics beyond the requested core metrics.[cite:16]
- Fine-grained permissions.[cite:16]
- Auto-healing orchestration.[cite:16]
- Multi-workspace support.[cite:16]

## Delivery Roadmap

### Phase 1: Foundation

- Create Next.js fullstack app shell.
- Set up Prisma with PostgreSQL models.
- Add Redis and BullMQ.
- Build append-only event table and projection workers.
- Implement local auth for single-user internal access.

### Phase 2: Orchestration Core

- Create project, repo, epic, task, and dependency models.
- Build approval workflow before launch.
- Implement root orchestrator and queue-driven execution engine.
- Add subagent spawning support.

### Phase 3: Operator UI

- Build Mission Control dashboard.
- Build per-agent detail pages and boards.
- Build artifact browser and event timeline.
- Add metrics cards and project drilldowns.

### Phase 4: Visual Layer

- Build canvas modes for dependency graph, architecture map, and notes.
- Build pixel-art office mode in dark green Matrix styling.
- Connect office interactions to agent detail, board, and logs.

### Phase 5: Remote Control

- Add Telegram bot integration.
- Support status, launch, approve, reject, pause, and resume commands.
- Add deep links from Telegram back into the app.

## Key Product Decisions

The following decisions appear stable based on the project requirements gathered so far:

| Topic | Decision |
|-------|----------|
| Product type | Internal all-in-one workspace |
| Primary operator | PM / agent lead |
| Main visual surfaces | Dashboard, office map, boards, canvas |
| Agent strategy | Fixed-role agents with subagent spawning |
| Approval gate | Manual approval before launching agents |
| Orchestration style | Sequential, parallel, DAG, mixed |
| Backend stack | Next.js fullstack + Prisma + Postgres + Redis/BullMQ + Socket.IO |
| Persistence model | Append-only event log plus projections |
| Remote control | Telegram notifications and bot commands |
| Visual style | Dark green Matrix-inspired pixel-art office |

## Risks and Design Notes

The main delivery risk is scope density. The MVP contains many surfaces, so the first implementation should prioritize orchestration reliability, event correctness, and board visibility before polishing office-mode visuals.[cite:16]

A second risk is mixing mutable state and event state without clear ownership. The safest design is to treat events as the authoritative history and read models as disposable projections that can be rebuilt.[cite:31][cite:37]

A third risk is letting the pixel-art layer become a toy. It should remain a navigation and observability surface tied directly to live task and agent state, not a separate novelty mode.[cite:16]
