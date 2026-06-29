# Agent Chat Flow / Чат с агентами

## English

### Overview

Cognis Visual Cogitator lets the **operator talk to fixed-role agents inside the app** — separate from Telegram remote control and separate from full orchestrated task runs (which still require approval).

In-app chat is for:

- Quick questions and status checks
- Role-aligned guidance before assigning work
- A persistent thread per agent (audit + artifacts)

Full task execution still flows through **Plan → Approve → Wave → Agent run** (Cursor SDK or simulated executor).

### UX flow

```mermaid
sequenceDiagram
  participant Op as Operator
  participant UI as Agent page / Office
  participant API as POST /api/agents/[id]/messages
  participant DB as AgentMessage
  participant SDK as Cursor SDK (optional)
  participant RT as Socket.IO

  Op->>UI: Open agent (directory, office, mission control)
  UI->>API: GET messages (history)
  Op->>UI: Type message → Send
  API->>DB: Save OPERATOR_TO_AGENT
  API->>DB: Emit AgentMessageSent
  alt CURSOR_API_KEY set
    API->>SDK: Agent.prompt (chat context)
    SDK-->>API: Reply text
  else No API key
    API->>API: Simulated role reply
  end
  API->>DB: Save AGENT_TO_OPERATOR + LOG artifact
  API->>DB: Emit AgentMessageReceived
  API->>RT: publishRealtime (aggregate room)
  RT-->>UI: update → refresh thread
```

### Where to chat

| Surface | URL / action |
|---------|----------------|
| Agent detail | `/agents/[id]` — full chat panel |
| Office mode | `/office` — click desk → compact chat in side panel |
| Mission Control | `/` — **Agent Chats** links to agents with recent messages |

### API

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/agents/[id]/messages` | GET | Chat history (ascending) |
| `/api/agents/[id]/messages` | POST | `{ "content": "..." }` — operator message + agent reply |

Events: `AgentMessageSent`, `AgentMessageReceived` on aggregate `Agent:{id}`.

### Context included in replies

When generating a reply, the service loads:

- Project name
- Current in-progress / assigned / in-review task
- Recent agent-scoped memory entries
- Last ~12 chat messages

### Cursor SDK vs simulated

| Mode | When | Behavior |
|------|------|----------|
| **Cursor SDK** | `CURSOR_API_KEY` in `.env`, worker running | `Agent.prompt()` with project workspace (`repo.localPath` or `CURSOR_LOCAL_CWD`) |
| **Simulated** | No API key | Structured bilingual reply by agent role + task/memory context |

Chat uses a **lightweight prompt** — it does not create an `AgentRun` or bypass the approval gate. Orchestrated runs remain unchanged.

### Realtime

Clients subscribe to Socket.IO room `aggregate:{agentId}`. New messages trigger `update` events via Redis pub/sub (same path as other domain events).

### vs Telegram vs Cursor IDE

| Channel | Purpose |
|---------|---------|
| **In-app chat** | Operator ↔ agent thread inside Cognis; logged in `AgentMessage` + events |
| **Telegram** | Remote notifications, approvals, commands (`/status`, `/approve`, …) |
| **Cursor IDE** | Full repo execution for approved tasks via SDK backend on orchestration runs |

---

## Русский

### Обзор

В **Cognis Visual Cogitator** оператор может **общаться с агентами внутри приложения** — это не Telegram и не полноценный orchestrated run (который по-прежнему требует approval).

Чат нужен для:

- Быстрых вопросов и уточнений
- Консультаций в роли агента до назначения задачи
- Постоянной истории переписки (аудит + артефакты LOG)

Полное выполнение задач: **Plan → Approve → Wave → Run** (Cursor SDK или симуляция).

### Где открыть чат

| Экран | Как |
|-------|-----|
| Карточка агента | `/agents/[id]` — панель **Operator Chat · Чат с агентом** |
| Office mode | `/office` — клик по столу → компактный чат в панели |
| Mission Control | `/` — блок **Agent Chats · Чаты** |

### Поток

1. Оператор открывает агента.
2. Загружается история (`GET /api/agents/[id]/messages`).
3. Сообщение → **Отправить / Send**.
4. Сохраняется сообщение оператора, событие `AgentMessageSent`.
5. Генерируется ответ (SDK или симуляция по роли).
6. Ответ сохраняется, создаётся LOG-артефакт, событие `AgentMessageReceived`.
7. Socket.IO обновляет UI в комнате `aggregate:{agentId}`.

### Cursor SDK

Если задан `CURSOR_API_KEY` и настроен путь к репозиторию (`localPath` проекта или `CURSOR_LOCAL_CWD`), ответы идут через `Agent.prompt()` с контекстом проекта, задачи и памяти.

Без ключа — структурированный ответ-симуляция с пометкой `[simulated · без CURSOR_API_KEY]`.

Чат **не заменяет** approval-gated orchestration.

### Сравнение каналов

| Канал | Назначение |
|-------|------------|
| **Чат в приложении** | Диалог оператор ↔ агент, история в БД |
| **Telegram** | Уведомления и команды с телефона |
| **Cursor IDE** | Реальная работа в репозитории по одобренным задачам |

См. также [cursor-integration.md](./cursor-integration.md).
