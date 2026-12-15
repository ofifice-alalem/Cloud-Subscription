# Project Rules — Cloud Subscription Management System

## Stack & Environment
- **Backend:** Node.js 20 + Express + TypeScript + Prisma + MariaDB (`mysql` provider)
- **Frontend:** React 18 + Vite + TypeScript + Tailwind CSS 3 + shadcn/ui
- **Language & Layout:** Arabic-first, full RTL (`ps-*`, `pe-*`, `start-*`, `end-*`, `border-s`, `border-e`), local `Tajawal` font
- **Hosting Target:** Linux local dev -> Libyan Spider (Rodan) shared hosting (NO Docker, NO Redis, NO microservices)

## Design & Architecture Rules
- Reuse shared components in `frontend/src/components/` (`ui/`, `layout/`, `cards/`, `data-display/`, `forms/`, `overlays/`).
- Use centralized CSS variables / semantic tokens in `frontend/src/styles/globals.css` — never hardcode HEX/RGB/RGBA in components.
- Verify library APIs against installed versions (`package.json` / official docs) before using them.

## Token Efficiency Rules
- Read only files relevant to the current task; use `StartLine`/`EndLine` instead of full-file reads.
- Do not re-read unchanged files or dump full command logs.
- Summarize test and build results concisely.
- Never sacrifice correctness, accessibility, or verification to save tokens.
