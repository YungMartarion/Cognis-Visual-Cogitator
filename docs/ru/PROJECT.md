# Cognis Visual Cogitator — справочник проекта

Внутренняя control plane для оркестрации AI-агентов с фиксированными ролями, approval gates, event-sourced аудитом, kanban-досками, canvas, pixel-art office mode и удалённым управлением через Telegram.

**Аудитория:** PM / agent lead, оператор оркестрации, разработчик, подключающий Cursor SDK.

---

## Содержание

1. [Что это и для кого](#что-это-и-для-кого)
2. [Архитектура](#архитектура)
3. [Быстрый старт](#быстрый-старт)
4. [Основные экраны](#основные-экраны)
5. [Рабочие процессы](#рабочие-процессы)
6. [Переменные окружения](#переменные-окружения)
7. [API reference](#api-reference)
8. [Структура репозитория](#структура-репозитория)
9. [Troubleshooting](#troubleshooting)
10. [Roadmap и вне MVP](#roadmap-и-вне-mvp)
11. [Связанные документы](#связанные-документы)

---

## Что это и для кого

**Cognis Visual Cogitator** — не SaaS, а внутренний «центр управления» для AI-assisted разработки. Оператор видит статус проектов и агентов, планирует работу, **вручную одобряет** запуск волн задач, инспектирует артефакты и метрики, общается с агентами в приложении или через Telegram.

| Роль | Что делает в системе |
|------|----------------------|
| **Оператор / PM** | Создаёт проекты, Plan, approval, мониторинг Mission Control, halt/resume |
| **Agent lead** | Назначает задачи, смотрит доски агентов, canvas, office mode |
| **Разработчик** | Подключает Cursor SDK, указывает `localPath` репозитория, дорабатывает код в IDE |

### Ключевые возможности (MVP complete)

- Root orchestrator + 12 фиксированных ролей агентов (Orchestrator, PM, Architect, …)
- Subagent spawning
- Ручной approval перед запуском агентов
- Глобальная и per-agent kanban-доски
- Mission Control с live-метриками
- Canvas: граф зависимостей, architecture stub, whiteboard notes
- Pixel-art office mode (Matrix-стиль)
- Артефакты, event timeline, метрики
- In-app чат оператор ↔ агент
- Глобальный halt/resume всех агентов
- Cursor SDK backend (опционально)
- Telegram: уведомления, команды, orchestrator chat
- Discovery gates (G1/G2) для проектных docs
- Achievements (геймификация агентов)

---

## Архитектура

### Стек

| Слой | Технология |
|------|------------|
| App | Next.js 16 (App Router) |
| БД | PostgreSQL + Prisma |
| Очереди | Redis + BullMQ |
| Realtime | Socket.IO (отдельный порт, процесс worker) |
| История | Append-only event store + projection workers |

### Принципы

1. **События — источник истины для истории.** Доски и метрики — проекции, их можно пересобрать.
2. **Approval перед execution.** Без `ApprovalGranted` волна не ставится в очередь.
3. **Control plane здесь, execution в Cursor** (при наличии `CURSOR_API_KEY`).

### Поток событий (кратко)

```
API / Orchestrator → emitSystemEvent → events (PostgreSQL)
                    → BullMQ projections → boards, metrics, Telegram, Socket.IO
                    → BullMQ orchestration → assign / run / review agents
```

Типичная цепочка:

`ProjectCreated` → `ProjectPlanned` → `ApprovalRequested` → `ApprovalGranted` → `WaveQueued` → `AgentAssigned` → `AgentStarted` → `ArtifactProduced` → `ReviewPassed`/`ReviewRejected` → `TaskCompleted`/`TaskFailed`

Подробнее: [architecture.md](../architecture.md).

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

## Быстрый старт

### Требования

- Node.js 20+
- Docker Desktop (Postgres + Redis)

### 1. Установка

```bash
npm install
cp .env.example .env
```

### 2. Инфраструктура

Docker поднимает **Postgres на порту 55432** и **Redis на 56379** (нестандартные порты, чтобы не конфликтовать с локальными сервисами).

```bash
npm run docker:up
npm run db:push
npm run db:generate
```

Или одной командой:

```bash
npm run setup
```

### 3. Запуск

**Рекомендуется — web + worker одной командой:**

```bash
npm run dev:all
```

**Или два терминала:**

```bash
# Терминал 1
npm run dev

# Терминал 2
npm run worker
```

Откройте [http://localhost:3000](http://localhost:3000).

**Логин по умолчанию** (из `.env`):

- Email: `admin@localhost`
- Password: `changeme`

**Health check:** [http://localhost:3000/api/health](http://localhost:3000/api/health)

### 4. Smoke-тест

При запущенном worker:

```bash
npm run smoke
```

Создаёт проект → plan → approve → проверяет, что задачи перешли в done.

### 5. Демо за 5 минут

1. `npm run setup` → `npm run dev:all`
2. **Projects** → New project (опционально `repoUrl` или `localPath`)
3. Открыть проект → **Plan Project**
4. **Request Approval** → **Approvals** → Approve
5. Смотреть Mission Control и страницы агентов
6. При `CURSOR_API_KEY` — реальные run'ы через Cursor SDK; иначе симулятор

---

## Основные экраны

| Маршрут | Название | Назначение |
|---------|----------|------------|
| `/` | **Mission Control** | Очередь, approval latency, bottleneck, discovery strip, halt controls, agent chats |
| `/projects` | **Projects** | Список и создание проектов |
| `/projects/[id]` | **Project detail** | Plan, approval, discovery gates, repo path, task graph, delete |
| `/agents` | **Agents** | Каталог агентов со статусами |
| `/agents/[id]` | **Agent detail** | Доска, логи, память, артефакты, метрики, **operator chat**, achievements |
| `/approvals` | **Approvals** | Ожидающие решения оператора |
| `/artifacts` | **Artifacts** | Поиск по артефактам |
| `/artifacts/[id]` | **Artifact detail** | Просмотр одного артефакта |
| `/events` | **Events** | Пагинированный audit timeline |
| `/canvas` | **Canvas** | Граф зависимостей, architecture stub, заметки whiteboard |
| `/office` | **Office** | Pixel-art карта офиса; клик по столу → панель агента и чат |
| `/settings` | **Settings** | Telegram, Socket.IO, Cursor SDK status, halt controls |
| `/login` | **Login** | Локальная аутентификация (single-user) |

### Mission Control (`/`)

Главный дашборд: здоровье очереди BullMQ, заблокированные задачи, pending approvals, running agents, подсказка bottleneck, тренд throughput, статус executor (simulated vs cursor-sdk), discovery overview, ссылки на недавние чаты агентов.

### Office mode (`/office`)

Тёмно-зелёная pixel-art карта в стиле Matrix. Не декорация: клик по агенту открывает панель с доской, статусом и компактным чатом. При нескольких проектах — селектор проекта. Floor comms (симулированные сообщения между агентами) через `/api/office/comms`.

### Canvas (`/canvas`)

Визуализация task graph проекта, режим architecture (stub), whiteboard notes (хранятся в `MemoryEntry` с ключом `canvas:note:*`).

---

## Рабочие процессы

### Создание проекта → Plan → Approval → Wave

```mermaid
sequenceDiagram
  participant Op as Оператор
  participant API as API
  participant Orch as Orchestrator
  participant Appr as Approvals

  Op->>API: POST /api/projects
  Note over API: Создаёт агентов + доски
  Op->>API: POST /api/projects/{id}/plan
  Note over Orch: Эпики, задачи, DAG
  Op->>API: POST /api/projects/{id}/request-approval
  Op->>API: POST /api/approvals/{id}/approve
  Note over Appr: ApprovalGranted → WaveQueued
  Orch->>Orch: assign-agent → run-agent
```

**Шаги в UI:**

1. **Projects** → создать проект (`name`, опционально `repoUrl` **или** `localPath` — не оба сразу).
2. На странице проекта → **Plan Project** (`POST /api/projects/[id]/plan`). Опционально `{ "async": true }` для фоновой постановки в очередь.
3. **Request Approval** — режим execution: `SEQUENTIAL`, `PARALLEL`, `DAG`, `MIXED`.
4. **Approvals** → Approve или Reject.
5. После approve волна ставится автоматически. Повторный запуск: `POST /api/projects/[id]/launch-wave`.

**Discovery gates (опционально):**

Для проектов с docs в `docs/projects/<slug>/`:

- **G1** — `requirements-brief.md`
- **G2** — `architecture.md`, `task-breakdown.md`, `wave-plan.md`

`GET /api/projects/[id]/discovery` — статус; `POST` с `{ "gate": "g1"|"g2", "queueWave": true }` — одобрение gate.

### Чат с агентами

In-app чат **не заменяет** orchestration и **не обходит** approval gate.

| Где | Как |
|-----|-----|
| `/agents/[id]` | Панель **Operator Chat · Чат с агентом** |
| `/office` | Клик по столу → компактный чат |
| `/` | Блок **Agent Chats** |

**Поток:** `GET /api/agents/[id]/messages` → оператор пишет → `POST` с `{ "content": "..." }` → ответ (Cursor SDK или симуляция по роли) → события `AgentMessageSent` / `AgentMessageReceived` → Socket.IO room `aggregate:{agentId}`.

Подробнее: [agent-chat-flow.md](../agent-chat-flow.md).

### Остановка всех агентов (halt / resume)

**Глобальный halt** — экстренная остановка всей оркестрации:

- Пауза всех ACTIVE проектов
- Отмена in-flight `AgentRun`
- Слив очереди BullMQ orchestration
- Redis-флаг `cvw:system:halted`

| Действие | API | UI |
|----------|-----|-----|
| Halt | `POST /api/system/halt` `{ "reason": "..." }` | Mission Control, Settings |
| Resume (снять halt) | `POST /api/system/resume` | Mission Control, Settings |
| Статус | `GET /api/system/status` | — |

**Важно:** `resume` только снимает глобальный halt. Проекты остаются в PAUSED — возобновить каждый: `POST /api/projects/[id]/resume` или Telegram `/resume <project-id>`.

**Per-project pause:** `POST /api/projects/[id]/pause` — без глобального halt.

**Telegram:** `/halt`, `/resume-all` (не путать с `/resume <project-id>`).

### Cursor SDK интеграция

Control plane в браузере; worker отправляет задачи в Cursor через `@cursor/sdk`.

1. Получить ключ: [cursor.com/dashboard/integrations](https://cursor.com/dashboard/integrations)
2. В `.env`:

```env
CURSOR_API_KEY="cursor_..."
CURSOR_RUNTIME=local
CURSOR_MODEL="composer-2.5"
CURSOR_LOCAL_CWD="C:\\path\\to\\repo"
```

3. Перезапустить **worker** (не только `npm run dev`)
4. Проверить **Settings** — статус `cursor-sdk`
5. У проекта указать `localPath` (`PATCH /api/projects/[id]/repo`) или `CURSOR_LOCAL_CWD`

Без ключа — simulated executor (демо, smoke).

Подробнее: [cursor-integration.md](../cursor-integration.md).

### Telegram

Тонкий remote control: уведомления о событиях, команды, чат с Root Orchestrator.

**Production (webhook):**

```bash
curl "https://api.telegram.org/bot$TOKEN/setWebhook?url=$APP_URL/api/telegram/webhook"
```

**Local dev (polling, без публичного URL):**

```env
TELEGRAM_BOT_TOKEN=your-token
TELEGRAM_DEFAULT_CHAT_ID=your-chat-id
TELEGRAM_POLLING=true
```

Перезапустить `npm run worker`.

| Команда | Действие |
|---------|----------|
| `/start` | Регистрация чата, справка |
| `/status`, `/help` | Сводка Mission Control + halt status |
| `/project <id>` | Детали проекта + deep link |
| `/agents` | Список агентов |
| `/approve <request-id>` | Одобрить |
| `/reject <request-id>` | Отклонить |
| `/run <project-id>` | Поставить волну в очередь |
| `/pause <project-id>` | Пауза проекта |
| `/resume <project-id>` | Возобновить проект + wave |
| `/halt [reason]` | Глобальный halt |
| `/resume-all` | Снять глобальный halt |
| `/blocked` | Заблокированные задачи |
| `/chat <text>` | Явное сообщение orchestrator |
| *(любой текст)* | Root Orchestrator chat (та же история, что в control plane) |

Опционально: `TELEGRAM_ORCHESTRATOR_AGENT_ID`, `TELEGRAM_PROJECT_ID` для привязки чата.

### Realtime (Socket.IO)

Socket.IO работает на **отдельном порту** (по умолчанию 3001), в процессе worker:

```env
SOCKET_PORT=3001
NEXT_PUBLIC_SOCKET_URL=http://localhost:3001
```

Клиентский хук `useRealtimeRefresh` переподключается и вызывает `router.refresh()` на событиях `update`.

### Achievements

Геймификация прогресса агентов (tasks done, review pass rate, role-specific и т.д.). Каталог: `GET /api/achievements`. Per-agent: `GET /api/agents/[id]/achievements`. Toast-уведомления в app shell.

---

## Переменные окружения

| Переменная | Обязательна | По умолчанию | Описание |
|------------|-------------|--------------|----------|
| `DATABASE_URL` | Да | — | PostgreSQL connection string |
| `REDIS_URL` | Да | — | Redis для BullMQ и Socket.IO pub/sub |
| `AUTH_SECRET` | Да | — | Секрет подписи сессии |
| `ADMIN_EMAIL` | Да | — | Email единственного пользователя |
| `ADMIN_PASSWORD` | Да | — | Пароль |
| `NEXT_PUBLIC_APP_URL` | Да | `http://localhost:3000` | Base URL (deep links, CORS) |
| `APP_NAME` | Нет | `Cognis Visual Cogitator` | Отображаемое имя |
| `SOCKET_PORT` | Нет | `3001` | Порт Socket.IO server |
| `NEXT_PUBLIC_SOCKET_URL` | Нет | `http://localhost:3001` | URL для клиента Socket.IO |
| `TELEGRAM_BOT_TOKEN` | Нет | — | Токен Telegram-бота |
| `TELEGRAM_DEFAULT_CHAT_ID` | Нет | — | Chat ID для уведомлений |
| `TELEGRAM_WEBHOOK_SECRET` | Нет | — | Валидация webhook (production) |
| `TELEGRAM_POLLING` | Нет | `false` | `true` — long-poll в worker (local dev) |
| `TELEGRAM_ORCHESTRATOR_AGENT_ID` | Нет | — | Привязка orchestrator agent |
| `TELEGRAM_PROJECT_ID` | Нет | — | Привязка проекта для Telegram |
| `CURSOR_API_KEY` | Нет | — | Ключ Cursor SDK |
| `CURSOR_RUNTIME` | Нет | `local` | `local` или `cloud` |
| `CURSOR_MODEL` | Для local | `composer-2.5` | Model id для SDK |
| `CURSOR_LOCAL_CWD` | Нет | `process.cwd()` | Fallback workspace для local runs |
| `SMOKE_BASE_URL` | Нет | `http://localhost:3000` | URL для smoke-теста |
| `SMOKE_TIMEOUT_MS` | Нет | `120000` | Таймаут smoke orchestration |

> **Не коммитьте** реальные ключи и пароли. Храните их только в `.env`.

---

## API reference

Все маршруты под префиксом `/api`. Аутентификация — session cookie после `POST /api/auth/login`.

### Auth

| Endpoint | Method | Описание |
|----------|--------|----------|
| `/api/auth/login` | POST | `{ "email", "password" }` — сессия |
| `/api/auth/logout` | POST | Выход |

### Health & System

| Endpoint | Method | Описание |
|----------|--------|----------|
| `/api/health` | GET | Postgres + Redis checks; `status: ok\|degraded` |
| `/api/system/halt` | POST | Глобальный halt; body: `{ "reason"?: string }` |
| `/api/system/resume` | POST | Снять глобальный halt |
| `/api/system/status` | GET | `halted`, `reason`, stats последнего halt |

### Projects

| Endpoint | Method | Описание |
|----------|--------|----------|
| `/api/projects` | GET | Список проектов |
| `/api/projects` | POST | Создать: `{ name, description?, repoUrl? \| localPath? }` |
| `/api/projects/[id]` | GET | Детали + task graph |
| `/api/projects/[id]` | DELETE | Удалить; `?removeDocs=true` — удалить docs на диске |
| `/api/projects/[id]/plan` | POST | Декомпозиция; `{ "async"?: true }` |
| `/api/projects/[id]/request-approval` | POST | `{ title?, description?, executionMode? }` |
| `/api/projects/[id]/launch-wave` | POST | `{ executionMode? }` — поставить волну |
| `/api/projects/[id]/pause` | POST | Пауза проекта |
| `/api/projects/[id]/resume` | POST | Возобновить + queue wave |
| `/api/projects/[id]/repo` | PATCH | `{ "localPath": "..." }` — путь к репозиторию |
| `/api/projects/[id]/tasks` | GET | Список задач |
| `/api/projects/[id]/tasks` | POST | Создать задачу вручную |
| `/api/projects/[id]/canvas` | GET | Граф задач + whiteboard notes |
| `/api/projects/[id]/canvas` | POST | `{ "content": "..." }` — новая заметка |
| `/api/projects/[id]/discovery` | GET | Статус discovery gates |
| `/api/projects/[id]/discovery` | POST | `{ "gate": "g1"\|"g2", "queueWave"?: boolean }` |

### Approvals

| Endpoint | Method | Описание |
|----------|--------|----------|
| `/api/approvals` | GET | Список; `?status=PENDING\|APPROVED\|REJECTED` |
| `/api/approvals/[id]/approve` | POST | `{ executionMode? }` — grant + wave |
| `/api/approvals/[id]/reject` | POST | Отклонить |

### Agents

| Endpoint | Method | Описание |
|----------|--------|----------|
| `/api/agents` | GET | `?projectId`, `?status` |
| `/api/agents/[id]` | GET | Детали + metrics |
| `/api/agents/[id]/messages` | GET | История чата |
| `/api/agents/[id]/messages` | POST | `{ "content": "..." }` — сообщение + ответ |
| `/api/agents/[id]/achievements` | GET | Достижения агента |

### Artifacts & Events

| Endpoint | Method | Описание |
|----------|--------|----------|
| `/api/artifacts` | GET | `?type`, `?taskId`, `?agentId`, `?q`, `?limit` |
| `/api/artifacts/[id]` | GET | Детали артефакта |
| `/api/events` | GET | `?limit`, `?cursor`, `?eventType`, `?aggregateType`, `?aggregateId` |

### Mission Control

| Endpoint | Method | Описание |
|----------|--------|----------|
| `/api/mission-control/stats` | GET | Queue, blocked, approvals, executor, trends |
| `/api/mission-control/discovery` | GET | Discovery overview (до 5 проектов) |

### Office & Achievements

| Endpoint | Method | Описание |
|----------|--------|----------|
| `/api/office/comms` | GET | `?projectId` (required), `?limit`, `?after` — floor comms |
| `/api/achievements` | GET | Каталог достижений |

### Telegram

| Endpoint | Method | Описание |
|----------|--------|----------|
| `/api/telegram/webhook` | POST | Webhook handler (production) |
| `/api/telegram/webhook` | GET | Health/info stub |

### Execution modes (approval / wave)

Значения enum `ExecutionMode`: `SEQUENTIAL`, `PARALLEL`, `DAG`, `MIXED`.

---

## Структура репозитория

```
c:\project\Curos Visual Worker\
├── docs/                    # Документация
│   ├── README.md            # Индекс docs
│   ├── ru/PROJECT.md        # Этот файл
│   ├── blueprint.md
│   ├── architecture.md
│   ├── cursor-integration.md
│   ├── agent-chat-flow.md
│   └── projects/            # Discovery-артефакты конкретных проектов
├── prisma/schema.prisma     # Доменная модель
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
├── AGENTS.md                # Правила для coding agents
└── package.json
```

### npm scripts

| Script | Назначение |
|--------|------------|
| `npm run dev` | Next.js dev server (:3000) |
| `npm run worker` | Projections + orchestration + Socket.IO + Telegram polling |
| `npm run dev:all` | `dev` + `worker` параллельно |
| `npm run setup` | docker:up + db:push + db:generate |
| `npm run docker:up` / `docker:down` | Docker Compose |
| `npm run db:push` / `db:generate` / `db:migrate` / `db:studio` | Prisma |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run smoke` | E2E MVP smoke test |
| `npm run smoke:discovery` | Discovery smoke |
| `npm run spike:validate` | Spike validation script |

### Роли агентов (baseline)

Orchestrator, PM, Architect, Tech Lead, Backend, Frontend, Fullstack, QA, Reviewer, Researcher, DevOps, Documentation.

При создании проекта для каждой роли создаётся агент, глобальная доска и per-agent доска.

### Колонки досок

Backlog → Ready → In Progress → Blocked → Review → Done → Failed

---

## Troubleshooting

### JSON parse error / API возвращает HTML

**Симптом:** `Unexpected token '<'` при fetch к API.

**Причины:** Next.js dev server не запущен; неверный URL; редирект на `/login`.

**Решение:** Убедитесь, что `npm run dev` или `npm run dev:all` работает; проверьте `curl http://localhost:3000/api/health`; авторизуйтесь в UI.

### EPERM / EACCES (Windows)

**Симптом:** Ошибки доступа к файлам при build или Prisma.

**Решение:** Закройте процессы, держащие lock (другой `next dev`, антивирус); запустите терминал от администратора при необходимости; проверьте, что `localPath` указывает на существующую папку с правами чтения/записи.

### Порты заняты

| Порт | Сервис |
|------|--------|
| 3000 | Next.js |
| 3001 | Socket.IO (worker) |
| 55432 | Postgres (Docker) |
| 56379 | Redis (Docker) |

**Решение:** `docker compose down`; измените `SOCKET_PORT` / `NEXT_PUBLIC_SOCKET_URL`; проверьте `netstat` / Task Manager.

### Stale `.next` / странные ошибки после обновления

```bash
# Остановить dev
rm -rf .next
npm run build
```

На Windows PowerShell: `Remove-Item -Recurse -Force .next`

### Orchestration не запускается

1. **Worker не запущен** — нужен `npm run worker` или `dev:all`
2. **System halted** — `GET /api/system/status`; `POST /api/system/resume`
3. **Проект PAUSED** — `POST /api/projects/[id]/resume`
4. **Нет approval** — approve в `/approvals` перед wave

### Settings показывает «Simulated» вместо Cursor SDK

1. Задайте `CURSOR_API_KEY` в `.env`
2. Перезапустите **worker** (SDK инициализируется при старте worker)
3. Проверьте лог: `[executor] Cursor SDK backend active`

### Агент правит не тот репозиторий

Укажите абсолютный `localPath` на странице проекта или `CURSOR_LOCAL_CWD` в `.env`. Для cloud runtime нужен `repoUrl` на проекте.

### Realtime не обновляется

1. Worker запущен
2. `NEXT_PUBLIC_SOCKET_URL` указывает на worker port (3001)
3. Нет блокировки firewall для localhost:3001

### Telegram не отвечает (local)

1. `TELEGRAM_POLLING=true` в `.env`
2. Перезапуск worker
3. Напишите боту `/start` — chat id зарегистрируется

### Postgres / Redis degraded в health

```bash
npm run docker:up
docker ps   # cvw-postgres, cvw-redis healthy
```

Проверьте `DATABASE_URL` и `REDIS_URL` в `.env` (порты 55432 и 56379).

### Verification checklist

```bash
npm run lint
npm run build
curl http://localhost:3000/api/health
npm run smoke   # worker должен быть запущен
```

---

## Roadmap и вне MVP

### Реализованные фазы

| Фаза | Фокус | Статус |
|------|-------|--------|
| 1 | Foundation — schema, events, queues, auth, Mission Control | ✅ |
| 2 | Orchestration — projects, approvals, orchestrator | ✅ |
| 3 | Operator UI — boards, artifacts, metrics, realtime | ✅ |
| 4 | Visual — canvas, office mode | ✅ |
| 5 | Telegram remote control | ✅ |

### Post-MVP additions (в коде)

- In-app operator ↔ agent chat
- Global system halt/resume
- Cursor SDK backend
- Discovery gates (G1/G2)
- Achievements
- Office floor comms simulation

### Вне MVP (не планируется в текущей версии)

- Multi-user RBAC
- Billing / multi-workspace
- Voice interface
- Auto-healing orchestration
- Продвинутая аналитика сверх core metrics
- Изменение контракта `Event` model без ADR

### Известные ограничения

- Socket.IO на отдельном порту, не встроен в Next.js server
- Cloud Cursor runs требуют Git URL на проекте
- Local runs требуют `localPath` или `CURSOR_LOCAL_CWD`
- Telegram webhook в production требует публичный URL (для dev — polling)
- Resume после halt не автоматически перезапускает все проекты

---

## Связанные документы

| Документ | Ссылка |
|----------|--------|
| Индекс документации | [docs/README.md](../README.md) |
| Архитектура (EN) | [architecture.md](../architecture.md) |
| Blueprint (EN) | [blueprint.md](../blueprint.md) |
| Cursor SDK | [cursor-integration.md](../cursor-integration.md) |
| Agent chat | [agent-chat-flow.md](../agent-chat-flow.md) |
| Правила для coding agents | [AGENTS.md](../../AGENTS.md) |
| Quick start (EN) | [README.md](../../README.md) |

---

*Cognis Visual Cogitator — private / internal use.*
