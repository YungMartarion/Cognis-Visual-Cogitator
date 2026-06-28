# Cursor IDE Integration

Connect **Cognis Visual Cogitator** to your **Cursor IDE** so orchestrated agent tasks run as real Cursor agents against your repo, while the control plane keeps approval gates, boards, artifacts, and the event audit trail.

## Overview

```
Control plane (browser)          Worker process                 Cursor
─────────────────────           ──────────────                 ──────
Create project → Plan →    →    BullMQ run-agent job    →    Agent.prompt(...)
Approve wave                      cursor-sdk-backend            local cwd = repo
Inspect artifacts/logs            persistExecutionResult          edits + summary
Continue in IDE chat              emit ArtifactProduced
```

When `CURSOR_API_KEY` is set, the orchestration worker swaps the simulated executor for the Cursor SDK backend (`src/lib/orchestration/cursor-sdk-backend.ts`). Without a key, behavior is unchanged: structured stub output for demos and smoke tests.

## Prerequisites

- This repository open in **Cursor IDE** (recommended for local runtime)
- Node.js 20+ and running worker (`npm run worker`)
- A Cursor API key from [Dashboard → Integrations](https://cursor.com/dashboard/integrations)

## Step-by-step setup

### 1. Open the project in Cursor

```text
File → Open Folder → c:\project\Curos Visual Worker
```

Use the same machine that runs `npm run worker` when using **local** runtime (default).

### 2. Configure environment

Copy and edit `.env`:

```bash
cp .env.example .env
```

Add:

```env
CURSOR_API_KEY="cursor_..."      # from Cursor dashboard
CURSOR_RUNTIME=local             # local | cloud
CURSOR_MODEL="composer-2.5"    # required for local runs
CURSOR_LOCAL_CWD=""              # optional fallback workspace path
```

**Local runtime (recommended for IDE workflow):**

- Set `CURSOR_RUNTIME=local` (default)
- Point the worker at your target repo using either:
  - **Project repo `localPath`** when creating/linking a project (preferred), or
  - **`CURSOR_LOCAL_CWD`** as a fallback absolute path

**Cloud runtime:**

- Set `CURSOR_RUNTIME=cloud`
- Ensure the project has at least one repo with a **Git URL** (cloned on Cursor's VM)
- Optional: cloud agents can open PRs; PR URLs appear as `PR_REF` artifacts

Never commit real API keys. Keep them in `.env` only.

### 3. Restart the worker

The SDK backend is initialized at worker boot:

```bash
npm run worker
```

You should see:

```text
[executor] Cursor SDK backend active (runtime=local, model=composer-2.5)
```

If the key is missing:

```text
[executor] Simulated backend active — set CURSOR_API_KEY to dispatch tasks to Cursor IDE
```

### 4. Verify in Settings

Open [http://localhost:3000/settings](http://localhost:3000/settings):

- **Configured** — green status, mode `cursor-sdk`
- **Not configured** — amber warning with setup steps

### 5. Run orchestration

1. Create a project (optionally set repo URL and local path)
2. Plan → Request approval → Approve
3. Watch Mission Control / agent detail pages as runs complete
4. Inspect **Artifacts** and **Agent run logs** for Cursor output

## How tasks flow to Cursor

1. **Approval granted** → wave queued → `assign-agent` → `run-agent` BullMQ jobs
2. `runAgent()` in `orchestrator.ts` creates an `AgentRun`, emits `AgentStarted`
3. `executeAgentTask()` calls the active backend:
   - **Simulated** — instant spec/log stubs
   - **Cursor SDK** — `Agent.prompt()` with role-specific prompt built from task title, description, and acceptance criteria
4. Results persisted via `persistExecutionResult()`:
   - `AgentRun.log` — SDK run id, status, token usage, assistant output
   - **Artifacts** — role output (SPEC/ADR/TEST_REPORT/etc.), LOG, optional PR_REF
   - **Memory entries** — run summary + Cursor run id for traceability
5. Events emitted: `ArtifactProduced`, then review flow continues

### Role → prompt mapping

Each fixed-role agent receives tailored guidance (architect → ADRs, QA → tests, backend → server changes, etc.). The SDK runs in **agent** mode against the resolved workspace.

### Error handling

| Situation | Behavior |
|-----------|----------|
| No `CURSOR_API_KEY` | Simulated executor; Settings shows "Not configured" |
| Invalid key / startup failure | Run log artifact with error; orchestration continues with error recorded |
| Cloud runtime without repo URL | Config error logged before SDK call |
| SDK run `status: error` | Output and log stored; inspect agent run in UI |

## Working from Cursor IDE (day-to-day)

This matches agentic development: **control plane orchestrates; IDE executes.**

1. **Keep Cursor open** on the target repo (same path as `localPath` / `CURSOR_LOCAL_CWD`)
2. **Use the web UI** for planning, approvals, boards, and metrics
3. **Let waves dispatch** — each task triggers a Cursor agent run on the worker
4. **Review artifacts** in `/artifacts` and run logs on `/agents/[id]`
5. **Continue manually in Cursor** for follow-up work:
   - Open the repo chat in Cursor on the same branch
   - Reference task acceptance criteria from the control plane
   - Cursor SDK local runs share the workspace; you can refine changes the agent started

For multi-turn work on the same agent session, use Cursor's native chat in the IDE. The control plane stores each orchestrated run as a discrete `AgentRun` with its SDK run id in memory (`run:{runId}:cursor-run-id`).

## Environment reference

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `CURSOR_API_KEY` | For live runs | — | User or service-account API key |
| `CURSOR_RUNTIME` | No | `local` | `local` or `cloud` |
| `CURSOR_MODEL` | Local: yes | `composer-2.5` | Model id for SDK |
| `CURSOR_LOCAL_CWD` | No | `process.cwd()` | Fallback workspace path |

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| Settings still shows "Simulated" | Set `CURSOR_API_KEY`, restart **worker** (not just `npm run dev`) |
| "startup failed" in run log | Check API key, network, Cursor CLI availability for local runs |
| Agent edits wrong directory | Set project repo `localPath` or `CURSOR_LOCAL_CWD` to absolute repo path |
| Cloud run fails | Ensure repo URL is set on the project; check GitHub access for the key |

## Related code

| File | Purpose |
|------|---------|
| `src/lib/orchestration/agent-executor.ts` | `AgentExecutorBackend` interface |
| `src/lib/orchestration/cursor-sdk-backend.ts` | Cursor SDK implementation |
| `src/lib/orchestration/cursor-config.ts` | Env parsing + Settings status |
| `src/lib/orchestration/init-executor.ts` | Worker boot wiring |
| `src/workers/index.ts` | Calls `initAgentExecutor()` |

## External docs

- [Cursor SDK — TypeScript](https://cursor.com/docs/sdk/typescript)
- [Cursor MCP](https://cursor.com/docs/mcp) — optional tools for SDK agents

---

## Настройка (кратко на русском)

**Cognis Visual Cogitator** может отправлять задачи агентов в **Cursor IDE** через официальный SDK. Без ключа работает симулятор (удобно для демо и smoke-тестов).

### Что нужно

1. Репозиторий открыт в **Cursor IDE** (для локального режима)
2. Запущен воркер: `npm run worker` (или `npm run dev:all`)
3. API-ключ: [cursor.com/dashboard/integrations](https://cursor.com/dashboard/integrations)

### Шаги

1. Скопируйте `.env.example` → `.env`
2. Добавьте в `.env`:

```env
CURSOR_API_KEY="cursor_..."
CURSOR_RUNTIME=local
CURSOR_MODEL="composer-2.5"
CURSOR_LOCAL_CWD="C:\\path\\to\\your\\repo"
```

3. Перезапустите воркер. В логе должно быть:
   `[executor] Cursor SDK backend active (runtime=local, model=...)`

4. Проверьте **Settings** (`/settings`) — статус «Configured», режим `cursor-sdk`.

5. Создайте проект → Plan → Approve → смотрите артефакты и логи на `/agents/[id]`.

### Локальный vs облачный режим

| Режим | Когда использовать |
|-------|-------------------|
| `local` (по умолчанию) | Тот же ПК, что и Cursor; укажите `localPath` у репо проекта или `CURSOR_LOCAL_CWD` |
| `cloud` | Агент в облаке Cursor; нужен Git URL репозитория в проекте |

### Если не работает

| Симптом | Решение |
|---------|---------|
| В Settings «Simulated» | Задайте `CURSOR_API_KEY`, перезапустите **worker**, не только `npm run dev` |
| Ошибка startup в логе run | Проверьте ключ, сеть, путь к workspace |
| Агент правит не ту папку | Абсолютный путь в `localPath` или `CURSOR_LOCAL_CWD` |

### Быстрый dev одной командой

```bash
npm run dev:all
```

Запускает Next.js и воркер (орchestration + Socket.IO) параллельно.

