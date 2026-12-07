# Working rules for this repo

Read [docs/SPEC.md](docs/SPEC.md) (rules) and [docs/PLAN.md](docs/PLAN.md) (structure) before changing anything.

## How we work

- **TDD.** Write the failing test first and commit it (`test: … (red)`), then make it pass (`feat: … (green)`). Domain logic and API changes always get tests; UI gets a component test when it has logic.
- **Don't over-engineer.** English only. No new layers, libraries or abstractions unless something needs them now. Services exist only where there is logic; routes may call repositories directly.
- **Code style.** TypeScript strict, semicolons at the end of every statement (Prettier `semi: true`), single quotes. Run `npm run lint && npm run typecheck && npm test` before committing.
- **Node runs `.ts` directly** (type stripping): import with the `.ts`/`.tsx` extension, and use no `enum`s, namespaces or constructor parameter properties (`erasableSyntaxOnly`).

## Where things go

- `src/server/domain/`: pure functions, no I/O. All thresholds live in `config.ts`.
- `src/server/features/<feature>/`: `*.routes.ts`, `*.repository.ts` (SQL), `*.service.ts` only when needed. Tests sit next to the code.
- `src/client/features/<screen>/`: one folder per screen. Shared UI goes in `components/`, the API client in `lib/`.
- `src/shared/`: types and formatting used by both sides.

## Data rules (do not break)

- Times are stored as local `YYYY-MM-DDTHH:mm:ss` text. All date parsing goes through `parseTimestamp`.
- Temperatures are stored in °C, rounded to 0.1. `NULL` = an error reading, never 0.
- Readings belong to a **logger**. A fridge gets readings through `assignments` (logger + time range).
