# Fridge Monitor — Build Plan

## Stack (and why it's this small)

| Piece    | Choice                                                                | Why                                                                                                                                                                                                                                                                                                                          |
| -------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Language | TypeScript everywhere                                                 | One language, shared types between server and client.                                                                                                                                                                                                                                                                        |
| Server   | Node 24 + Express                                                     | Node 24 runs `.ts` files as they are (no build step for the server).                                                                                                                                                                                                                                                         |
| Database | SQLite through the built-in `node:sqlite`                             | Nothing to install, nothing to compile, one file on disk.                                                                                                                                                                                                                                                                    |
| CSV      | `papaparse`                                                           | Finds the separator by itself and handles quoted cells.                                                                                                                                                                                                                                                                      |
| Client   | React + Vite + React Router                                           | As asked.                                                                                                                                                                                                                                                                                                                    |
| Styling  | Tailwind CSS v4 (`@tailwindcss/vite`)                                 | Mobile-first by default (plain classes = phone, `md:` = bigger screens), no CSS files to keep in sync with components, one Vite plugin and no config file. Chosen over plain CSS (more hand-written CSS to maintain) and over a component kit like MUI or Mantine (a heavy layer and its own look, for five simple screens). |
| Chart    | Recharts                                                              | `ReferenceLine` for 5°C, `ReferenceArea` for excursions and gaps.                                                                                                                                                                                                                                                            |
| Tests    | Vitest (+ Supertest for the API, Testing Library for a few UI pieces) | One test runner for everything.                                                                                                                                                                                                                                                                                              |
| Style    | ESLint + Prettier with `semi: true`                                   | Semicolons at the end of every statement, enforced by the tools.                                                                                                                                                                                                                                                             |

**One package, not a monorepo.** There is one `package.json` and one `npm install`. Uploads are sent as JSON (`{ name, content }`), because the files are a few KB each, so there is no multipart library. There is no ORM and no state library.

### Folder structure

Researched before writing the routes (sources at the end of this file).

- **Backend: split by business feature, layers only where they earn their place.** This follows Node.js Best Practices §1.1 ("structure your solution by components") and recent Express + TypeScript guides. Each feature folder holds its routes and repository, plus a service only when there is real logic (uploads, monitoring). Settings routes call the repository directly, with no empty service in between. Pure logic with no I/O lives in `domain/`. The Express app (`app.ts`) is built separately from the server start (`index.ts`), so tests use the app without opening a port. Errors are handled in one place (`http.ts`). Tests sit next to the code they test.
- **Frontend: Bulletproof React, slimmed down.** `app/` holds the shell and routes; there is one folder per screen under `features/`; shared UI goes in `components/` and the API client in `lib/`. There is no `hooks/`, `stores/` or `types/` tree until something needs one.
- **`src/shared/`**: the API types and display formatting that the server and the client both use.

```
package.json  vite.config.ts  tsconfig.json  eslint.config.js  Dockerfile  docker-compose.yml
src/
  shared/
    types.ts                   # API types used by both sides
    format.ts                  # dates, durations, "Above 5°C for 2 h 15 m…"
  server/
    index.ts                   # starts the server on 0.0.0.0, prints the Wi-Fi URL
    app.ts                     # builds the Express app (no listen: tests use it directly)
    db.ts                      # opens SQLite, schema, transactions
    http.ts                    # HttpError, input checks, the one error handler
    seed.ts                    # 12 branches, fridges and loggers on first run
    domain/                    # pure functions, no I/O, tested first
      config.ts  parseTimestamp.ts  parseLoggerFile.ts  analyze.ts
    features/
      settings/    settings.routes.ts  fridges.repository.ts  loggers.repository.ts
      readings/    readings.repository.ts
      uploads/     uploads.routes.ts   uploads.service.ts
      monitoring/  monitoring.routes.ts  monitoring.service.ts   # overview, fridge page, report
    test/api.ts                # test app on an in-memory DB + setup shortcuts
  client/
    index.html  main.tsx  index.css
    app/         App.tsx (layout, nav, routes)
    features/    overview/  fridge/  upload/  report/  settings/
    components/  StatusDot, PeriodPicker, … (used by more than one screen)
    lib/         api.ts (fetch wrapper), useApi.ts
scripts/generateSampleData.ts
sample-data/                   # made-up logger files, one week, 12 branches
docs/ SPEC.md PLAN.md
README.md NOTES.md CLAUDE.md
```

## Database

```
fridges(id, branch, name, limit_c DEFAULT 5, UNIQUE(branch, name) NOCASE)
loggers(id TEXT PK, unit 'C'|'F' DEFAULT 'C')
assignments(id, logger_id, fridge_id, start_ts, end_ts NULL)
readings(logger_id, ts, temp_c NULL /* NULL = ERR */, PRIMARY KEY (logger_id, ts))
```

## API

| Method              | Path                           | What it does                                                         |
| ------------------- | ------------------------------ | -------------------------------------------------------------------- |
| POST                | `/api/uploads?dryRun=true`     | Parse the files and return the preview. Nothing is saved.            |
| POST                | `/api/uploads`                 | Same request, saves the readings (`INSERT OR IGNORE`).               |
| GET                 | `/api/overview`                | Branches → fridges with status, latest reading and main problem.     |
| GET                 | `/api/fridges/:id?from&to`     | Readings, analysis and logger history.                               |
| GET                 | `/api/report?from&to&branch`   | Excursions and gaps per fridge.                                      |
| GET/POST/PUT/DELETE | `/api/fridges`, `/api/loggers` | Settings.                                                            |
| POST                | `/api/assignments`             | Put a logger in a fridge from a date (ends its previous assignment). |

## Steps (TDD: failing test → make it pass → tidy up)

1. **Scaffold**: package.json, TS config, Vitest, ESLint/Prettier (`semi: true`), `git init`.
2. **`parseTimestamp`** (tests first): ISO, `/` `.` `-`, `T`, seconds, AM/PM, 2-digit year, day-first vs month-first per file, invalid dates.
3. **`parseLoggerFile`** (tests first): columns in either order, header lines and text above them, no header at all, `;` / `,` / tab, `ERR`, °F header, logger ID from the file name or the text, duplicates, unsorted rows.
4. **`analyze`** (tests first, using the email's own rows): Tel Aviv 9.4 spike → brief; Rishon → ongoing → red; Jerusalem 2 h 15 m gap; slow 2-day warming → amber; an excursion that runs into a gap; status and sort order.
5. **DB + API** (Supertest on an in-memory DB, tests first): dry run saves nothing; a second upload of the same file adds nothing; TL-0417's move splits its readings between Walk-in and Display 2; Haifa is stored in °C; overview order.
6. **Sample data + seed**: a script that writes one week of CSV files in 3–4 different file layouts, covering every case in SPEC §2; the first run seeds 12 branches, their fridges and loggers.
7. **Client**: Overview → Fridge page (chart) → Upload → Report (print CSS) → Settings. A few component tests (tile colour, upload preview).
8. **Running it**: `npm install && npm start` (builds the client, the server serves it on port 3000 and prints `http://<laptop-ip>:3000` for the phone), `npm run dev`, `docker compose up`.
9. **Docs**: README (clone → running), NOTES.md (time spent, decisions, questions for Summer, what's not done, AI notes), CLAUDE.md (project rules for the AI tool).

I'll commit after each step, so the history shows the red → green steps.

## Sources (folder structure research)

- [Node.js Best Practices: structure by components](https://lkcozy.github.io/code-notes/node)
- [How to Structure a Production Node.js Application (2026)](https://oneuptime.com/blog/post/2026-01-26-structure-production-nodejs-application/view)
- [Organizing an Express.js project structure (LogRocket)](https://blog.logrocket.com/organizing-express-js-project-structure-better-productivity/comment-page-1)
- [Bulletproof React: project structure](https://github.com/doorahmie/bulletproof-react/blob/master/docs/project-structure.md)
- [Feature-based architecture in React](https://dev.to/alexey79/feature-based-architecture-in-react-a-structure-that-scales-without-turning-into-chaos-32mo)
