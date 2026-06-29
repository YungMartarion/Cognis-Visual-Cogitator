# ADR-003 — Orchestrator Chat: bridge-first in-app workflow

**Status:** Accepted  
**Date:** 2026-06-29  
**Deciders:** Operator, Root Orchestrator  
**Related:** [ADR-002](../../operator-project-2026-06-28/adrs/002-bridge-before-chat.md), [agent-chat-flow.md](../../../agent-chat-flow.md)

---

## Context

Operators need a **Cursor Agent-like** conversation surface in the Control Plane: one chat per project where work orders create tasks, queue waves, and show live agent activity — **without Telegram**.

[ADR-002](../../operator-project-2026-06-28/adrs/002-bridge-before-chat.md) restricts in-app chat on `/agents/[id]` to lightweight Q&A (no bridge). Telegram already runs bridge-first via `handleTelegramOrchestratorChat`.

The operator approved Wave 1 at `/projects/[id]/chat` with full agent workflow parity to Telegram bridge behavior, in-app only.

---

## Decision

1. Add **`/projects/[id]/chat`** — dedicated Orchestrator Chat screen (conversation-first UX).
2. Route operator messages through **`POST /api/projects/[id]/orchestrator/messages`**, which calls shared **`handleOrchestratorChat`** (same bridge path as Telegram).
3. Resolve orchestrator via **`getAgentByRole(projectId, ORCHESTRATOR)`** — no Telegram session/env required.
4. **`/agents/[id]` chat for ORCHESTRATOR role** remains available but is secondary; link to project chat is preferred.
5. **Other agent roles** on `/agents/[id]` stay chat-only per ADR-002 — unchanged.
6. Bridge events use `source: "app"` when invoked from in-app orchestrator chat.

---

## Rationale

| Alternative | Why rejected |
|-------------|--------------|
| Extend `POST /api/agents/[id]/messages` with bridge flag | Would blur ADR-002 boundary for all agents |
| Global `/chat` without project in URL | Ambiguous project context; operator works per-project |
| Duplicate bridge logic in API route | Drift risk; Telegram and app must share one handler |
| Telegram required for orchestration | Explicit operator requirement: in-app only |

---

## Consequences

### Positive

- Single `handleOrchestratorChat` for Telegram + in-app (DRY).
- Live activity cards subscribe to `project:{projectId}` alongside message thread on `aggregate:{orchestratorId}`.
- Audit trail unchanged: `OperatorCommandReceived`, task/wave events.

### Negative

- Two chat surfaces for ORCHESTRATOR (agent page vs project chat) until agent page redirect/promotion is complete.
- Orchestration blocks on historical messages are not persisted in MVP — shown on POST response only.

---

## Implementation notes

- Shared handler: `src/lib/orchestration/orchestrator-chat.ts`
- API: `src/app/api/projects/[id]/orchestrator/messages/route.ts`
- UI: `src/components/agents/orchestrator-chat-panel.tsx`, `src/app/projects/[id]/chat/page.tsx`
- Telegram handler refactored to call shared core; transport stays Telegram-specific.

---

## Review trigger

Revisit if:
- Operator requests bridge on non-orchestrator agent chats.
- Orchestration blocks need persistence in message history.
- Streaming partial replies become available from Cursor SDK.
