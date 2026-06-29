# Cognis Visual Cogitator Documentation

Documentation index for **Cognis Visual Cogitator** — an internal control plane for orchestrating fixed-role AI agents.

## Main Documentation (EN)

| Document | Description |
|----------|-------------|
| [**en/PROJECT.md**](./en/PROJECT.md) | **Primary handbook (EN)** — quick start, screens, workflows, env, API, troubleshooting |
| [**en/Cognis-Visual-Cogitator.pdf**](./en/Cognis-Visual-Cogitator.pdf) | **PDF handbook (EN)** — export of `en/PROJECT.md`; `npm run docs:pdf:en` |

## Основная документация (RU)

| Документ | Описание |
|----------|----------|
| [**ru/PROJECT.md**](./ru/PROJECT.md) | **Главный справочник (RU)** — быстрый старт, экраны, workflow, env, API, troubleshooting |
| [**ru/Cognis-Visual-Cogitator.pdf**](./ru/Cognis-Visual-Cogitator.pdf) | **PDF-справочник (RU)** — экспорт `ru/PROJECT.md`; `npm run docs:pdf:ru` |

## Architecture & Product (EN)

| Document | Description |
|----------|-------------|
| [blueprint.md](./blueprint.md) | Product definition, MVP scope, domain model |
| [architecture.md](./architecture.md) | Modules, event flow, delivery phases, API summary |
| [cursor-integration.md](./cursor-integration.md) | Cursor IDE / SDK integration (EN + brief RU) |
| [agent-chat-flow.md](./agent-chat-flow.md) | In-app operator ↔ agent chat (EN + RU) |

## For Developers

| Document | Description |
|----------|-------------|
| [../AGENTS.md](../AGENTS.md) | Rules for AI agents working in this repository |
| [../README.md](../README.md) | Quick start (EN) |

## Project Artifacts (Examples)

The `docs/projects/` folder holds discovery documents, ADRs, and wave plans for specific projects (e.g. `operator-project-2026-06-28/`). These are **working artifacts**, not platform-wide documentation.

## Quick Links

- Start: `npm run setup` → `npm run dev:all`
- Health: `http://localhost:3000/api/health`
- English handbook: [en/PROJECT.md](./en/PROJECT.md)
- English PDF: [en/Cognis-Visual-Cogitator.pdf](./en/Cognis-Visual-Cogitator.pdf) (`npm run docs:pdf:en`)
- Russian handbook: [ru/PROJECT.md](./ru/PROJECT.md)
- Russian PDF: [ru/Cognis-Visual-Cogitator.pdf](./ru/Cognis-Visual-Cogitator.pdf) (`npm run docs:pdf:ru`)
- Both PDFs: `npm run docs:pdf`
