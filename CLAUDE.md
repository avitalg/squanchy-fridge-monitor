# Working rules for this repo

A fridge-temperature monitor for one user (Summer) on a laptop: weekly logger files in, red/amber/grey/green status out. [docs/SPEC.md](docs/SPEC.md) is the source of truth for behaviour; [docs/PLAN.md](docs/PLAN.md) for structure and API conventions. Read both before changing anything. When a change alters a rule, update SPEC.md in the same commit.

## Priorities, in order

1. **Correct for the inspector.** A wrong colour or a missed excursion is the worst bug here; a missing feature is not.
2. **Readable by a reviewer.** Plain loops and one obvious function beat clever pipelines and many tiny helpers. Don't split a function that reads well top to bottom.
3. **Small.** No new layers, libraries or abstractions until something needs them now. A service exists only where there is logic; routes may call repositories directly.

## Workflow

- **TDD.** Commit the failing test first (`test: … (red)`), then the fix (`feat:`/`fix: … (green)`). Other prefixes: `refactor:` (no behaviour change), `docs:`, `chore:`.
- **Every bug gets a test that reproduces it first**, at the lowest level that shows it (domain → API → component).
- **Done means:** `npm run lint && npm run typecheck && npm test` pass (the git hooks in `.githooks/` run them on every commit, and skip the tests for a `(red)` one; don't bypass them with `--no-verify`), SPEC/README/NOTES still match the behaviour, and UI changes were checked in a real browser (`npm run dev`), not only in tests.
- **Re-read a file before editing it.** Other sessions may change files concurrently. If a dev server is already running on :3000, use it; don't kill it.
- **Ask before** adding a dependency, changing the database schema, or changing an API response shape.

## Code style

- TypeScript strict, semicolons, single quotes, width 100 (Prettier enforces it; `npm run format` fixes it). English only.
- Node runs `.ts` directly (type stripping): import with the `.ts`/`.tsx` extension; no `enum`s, namespaces or constructor parameter properties (`erasableSyntaxOnly`).
- Names say what a thing is in Summer's words: `fridge`, `logger`, `reading`, `excursion`, `gap`. No `data`, `info`, `handle`, `utils`, `manager`.
- Comments explain _why_, never what the next line does.
- Never spread a list that can grow with the data (`push(...rows)`, `Math.max(...values)`): it overflows the stack at ~120k items. Use a loop, `reduce` or `flatMap`.

## Where things go

- `src/server/domain/`: pure functions, no I/O. Every threshold lives in `config.ts`; never inline a number like `5`, `30` or `60`.
- `src/server/features/<feature>/`: `*.routes.ts`, `*.repository.ts` (all SQL), `*.service.ts` only when needed. Tests sit next to the code; API tests use `createTestApi()` from `src/server/test/api.ts`.
- `src/client/features/<screen>/`: one folder per screen. Shared UI in `components/`; HTTP calls only through `lib/api.ts`, server state only through TanStack Query (`lib/queries.ts`). Component tests render with `renderWithClient`.
- `src/shared/`: types and formatting used by both sides. The words that describe a fridge's problem live in `format.ts`; status labels and colours in `components/status.ts`.

## API rules

- Validate input with the helpers in `src/server/http.ts` (`requireText`, `requireId`, `requireLoggerId`) and throw `HttpError`; never send an error response by hand. Errors go out as `application/problem+json`.
- Status codes: 400 bad input, 404 unknown URL id, 409 conflicts with stored data, 422 a valid body naming something that doesn't exist, 201 + `Location` on create. Every route ends with `.all(onlyAllow(...))`.
- SQL values always go through `?` parameters; never build SQL from input.
- Queries are synchronous (`node:sqlite`). Keep them indexed and bounded: date ranges are capped at `MAX_PERIOD_DAYS`, and multi-row writes go through `inTransaction`.

## Data rules (do not break)

- Times are stored as local `YYYY-MM-DDTHH:mm:ss` text and compared as strings. Dates from files and requests are parsed only by `parseTimestamp`. For arithmetic on a stored time, append `Z` (``Date.parse(`${ts}Z`)``) so the clock change never shifts it.
- Temperatures are stored in °C, rounded to 0.1. `NULL` means an error reading, never 0. The unit comes from the file's header, then the logger's setting. Only for a logger nobody has set is it guessed, and only by the narrow rule in SPEC §2 (`fahrenheitRange`): never widen it, because a wrong guess hides a broken fridge.
- Readings belong to a **logger**. A fridge gets readings only through `assignments` (logger + time range). Assignments never overlap, and a new one must start after the latest existing one.
- Uploads are idempotent: the same file twice saves nothing new.
- The sample week (`src/server/seed/sampleFiles.ts`) is a test fixture: if you change it, regenerate `sample-data/` with `npm run sample-data`, then update `sampleWeek.test.ts` and the README table.
