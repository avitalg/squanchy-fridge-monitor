# Fridge Monitor — Build Plan

## Stack (and why it's this small)

| Piece       | Choice                                                                                                               | Why                                                                                                                                                                                                                                                                               |
| ----------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Language    | TypeScript everywhere                                                                                                | One language, shared types between server and client.                                                                                                                                                                                                                             |
| Server      | Node ≥ 22.18 + Express                                                                                               | Node 22.18 and later run `.ts` files as they are (no build step for the server).                                                                                                                                                                                                  |
| Database    | SQLite through the built-in `node:sqlite`                                                                            | Nothing to install, nothing to compile, one file on disk.                                                                                                                                                                                                                         |
| CSV         | `papaparse`                                                                                                          | Finds the separator by itself and handles quoted cells.                                                                                                                                                                                                                           |
| Client      | React + Vite + React Router                                                                                          | As asked.                                                                                                                                                                                                                                                                         |
| Styling     | Tailwind CSS v4 (`@tailwindcss/vite`)                                                                                | Mobile-first (plain classes = phone, `md:` = bigger screens). One Vite plugin, no Tailwind config file. `index.css` only imports Tailwind and the shared select arrow. Chosen over a component kit like MUI or Mantine (a heavy layer and its own look, for five simple screens). |
| Client data | TanStack Query (`@tanstack/react-query`)                                                                             | See "Client data" below.                                                                                                                                                                                                                                                          |
| Chart       | Recharts                                                                                                             | `ReferenceLine` for 5°C, `ReferenceArea` for excursions and gaps.                                                                                                                                                                                                                 |
| Tests       | Vitest (+ Supertest for the API, Testing Library for a few UI pieces); Playwright (+ axe) for the end-to-end journey | One test runner for everything that runs without a browser; `npm run e2e` walks Summer's week in a phone-sized Chromium and checks each screen for WCAG 2.1 AA problems.                                                                                                          |
| Style       | ESLint + Prettier with `semi: true`                                                                                  | Semicolons at the end of every statement, enforced by the tools.                                                                                                                                                                                                                  |

**One package, not a monorepo.** There is one `package.json` and one `npm install`. Uploads are sent as JSON (`{ name, content }`), because the files are a few KB each, so there is no multipart library. There is no ORM.

### Folder structure

Researched before writing the routes (sources at the end of this file).

- **Backend: split by business feature, layers only where they earn their place.** This follows Node.js Best Practices §1.1 ("structure your solution by components"). A feature has a service only when there is real logic (uploads, monitoring). Settings routes call the repository directly. Pure logic with no I/O lives in `domain/`. Tests sit next to the code they test, and call `app.ts` without opening a port.
- **Frontend: Bulletproof React, slimmed down.** There is no `hooks/`, `stores/` or `types/` tree until something needs one.

```
package.json  vite.config.ts  tsconfig.json  eslint.config.js
src/
  shared/
    types.ts                   # API types used by both sides
    format.ts                  # dates, durations, "Above 5°C for 2 h 15 m…"
  server/
    index.ts                   # starts the server
    app.ts                     # builds the Express app (no listen: tests use it directly)
    db.ts                      # opens SQLite, schema, transactions
    http.ts                    # HttpError, input checks, the one error handler
    seed/                      # 12 branches, fridges and loggers on first run
      seed.ts  sampleFiles.ts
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
    components/  StatusBadge, PeriodPicker, controls, … (used by more than one screen)
    lib/         api.ts (fetch wrapper), queries.ts (query keys + loaders), queryClient.ts (cache rules)
scripts/generateSampleData.ts
sample-data/                   # made-up logger files, one week, 12 branches
docs/ SPEC.md PLAN.md
README.md NOTES.md CLAUDE.md
```

### Client data

Overview, a fridge page, the report and settings come from the server, and can change from another device (a laptop upload, then the phone). Filters, the period, the branch and (on the report) which times to list live in the URL, so a refresh keeps them. The rules (defaults, what is dropped, what travels between screens) are in SPEC §3, "Filters in the URL", and live in one place, `components/urlFilters.ts`.

| Option                           | Good                                                                                                                        | Not so good here                                                                                                                                                                 |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Our own `useApi` hook (before)   | No dependency.                                                                                                              | No cache: going back to the overview shows "Loading…" again. Doesn't refresh when the phone comes back to the tab. Settings are loaded three times. Each screen reloads by hand. |
| React Router loaders and actions | No new library; reloads after a form action on its own.                                                                     | Needs the data router and every form rewritten as an action. Still no cache and no refresh on focus. The upload preview (dry run, then save) doesn't fit one form action.        |
| SWR                              | Small (~4 KB).                                                                                                              | Writes and "reload everything after a save" are left to us.                                                                                                                      |
| **TanStack Query (chosen)**      | Cache with background refresh, refresh on focus and reconnect, one request per key, mutations with pending and error state. | ~13 KB gzipped.                                                                                                                                                                  |

Rules:

- **One place for keys and loaders**: `lib/queries.ts` holds a `queryOptions` per GET endpoint (`overview`, `fridge(id, period)`, `report(period, branch)`, `settings`). Screens call `useQuery(queries.x(...))` and don't build keys themselves.
- **Every save reloads everything.** A save to the server (an upload, any settings change) can change every fridge's colour, so after any successful mutation the whole cache is marked stale and the open screens reload. One rule in `queryClient.ts` instead of a list of keys to keep in sync. The upload preview saves nothing, so it says `meta: { invalidates: false }`.
- **Cache rules**: data counts as fresh for 30 seconds, then reloads in the background when a screen opens, when the tab comes back into focus, or when the network comes back. One retry.
- **Keep the old screen while the next one loads** only where it's the same thing: a new period on the overview, a new period of the same fridge, or a new period or branch in the report (`placeholderData`). Another fridge shows "Loading…".
- **Not used for** form fields or the upload's file list: that's local `useState`.

## Database

```
fridges(id, branch, name, UNIQUE(branch, name) NOCASE)
loggers(id TEXT PK, unit 'C'|'F' DEFAULT 'C')
assignments(id, logger_id, fridge_id, start_ts, end_ts NULL)
readings(logger_id, ts, temp_c NULL /* NULL = ERR */, PRIMARY KEY (logger_id, ts))
```

## API

| Method           | Path                                | What it does                                                                                                                                           |
| ---------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| POST             | `/api/uploads?dryRun=true`          | Parse the files and return the preview. Nothing is saved.                                                                                              |
| POST             | `/api/uploads`                      | Same request, saves the readings (`INSERT OR IGNORE`). Sending the same file again adds nothing.                                                       |
| GET              | `/api/overview?from&to`             | Branches → fridges with status, latest reading and main problem. Last 7 days of data when the dates are left out.                                      |
| GET              | `/api/report?from&to&branch`        | Excursions and gaps per fridge, for the inspector. Without dates: the default week, or 400 when nothing is saved yet.                                  |
| GET, POST        | `/api/fridges`                      | List fridges; add one (201 with `Location` and the new fridge).                                                                                        |
| GET, PUT, DELETE | `/api/fridges/:id`                  | One fridge: branch, name, current logger.                                                                                                              |
| GET              | `/api/fridges/:id/readings?from&to` | The fridge's readings for a period, their analysis and its logger history.                                                                             |
| GET              | `/api/loggers`                      | List loggers with their unit and current fridge.                                                                                                       |
| GET, PUT         | `/api/loggers/:id`                  | One logger. PUT `{ unit }` creates it (201) or changes it (204).                                                                                       |
| POST             | `/api/assignments`                  | Put a logger in a fridge from a date (ends its previous assignment). 201 with `Location`; correcting the current start to an earlier time answers 200. |
| GET              | `/api/assignments/:id`              | One assignment: logger, fridge, start, end.                                                                                                            |

### API conventions

Checked against the Zalando and Microsoft REST guidelines and the HTTP RFCs (sources below). Each rule has a test in [app.test.ts](../src/server/app.test.ts) or the feature's tests.

- **Resources are plural nouns, the method is the verb.** Moving a logger is a new `assignment`, not `POST /loggers/:id/move`. Read-only views (`overview`, `report`, `readings`) are GETs with filters in the query.
- **One representation per URI.** `GET /fridges/:id` returns the same shape `PUT /fridges/:id` takes; the fridge page's data has its own URI (`/readings`).
- **Status codes:**
  - 200 for reads and uploads (an upload adds readings, not a resource you can fetch).
  - 201 with `Location` and the new item for a create, and for a PUT that creates.
  - 204 for an update or delete.
  - 400 for a bad value, 404 when the URL names nothing, 409 for a duplicate, 413 for too much at once.
  - 415 for a body that isn't JSON, 422 when the body points at something that doesn't exist.
  - 405 with `Allow` for a method the path doesn't support; OPTIONS lists the methods.
- **Errors are [RFC 9457](https://datatracker.ietf.org/doc/html/rfc9457) problem details** (`application/problem+json`, `{ type, title, status, detail }`). `detail` is written for Summer, and the client shows it as it is. A 500 never includes the stack.
- **Safe to retry.** PUT and DELETE are idempotent, and so is the upload: one reading per logger per time.
- **No `X-Powered-By` header.**
- **Kept on purpose:**
  - The `/api` prefix (Zalando advises against it), because the same server serves the React pages and the prefix keeps the two apart.
  - No version in the URL: the client and server always ship together.
  - `dryRun` as a query flag on the same POST, like the Kubernetes API.
  - Times without a time zone (`YYYY-MM-DDTHH:mm:ss`), because loggers write local time (SPEC §4a).

## Sources (REST API research)

- [Zalando RESTful API Guidelines](https://opensource.zalando.com/restful-api-guidelines/)
- [Microsoft REST API Guidelines](https://github.com/microsoft/api-guidelines/blob/vNext/azure/Guidelines.md)
- [Azure: API implementation best practices](https://learn.microsoft.com/azure/architecture/best-practices/api-implementation)
- [RFC 9457: Problem Details for HTTP APIs](https://datatracker.ietf.org/doc/html/rfc9457)
- [MDN: 201 Created](https://developer.mozilla.org/docs/Web/HTTP/Reference/Status/201)

## Sources (client data research)

- [TanStack Query: comparison with SWR, RTK Query and React Router](https://tanstack.com/query/v4/docs/framework/react/comparison)
- [SWR vs TanStack Query (LogRocket)](https://blog.logrocket.com/swr-vs-tanstack-query-react)
- [Fetching data in React the right way](https://dev.to/ishaaan/fetching-data-in-react-the-right-way-3plm)

## Sources (folder structure research)

- [Node.js Best Practices: structure by components](https://lkcozy.github.io/code-notes/node)
- [How to Structure a Production Node.js Application (2026)](https://oneuptime.com/blog/post/2026-01-26-structure-production-nodejs-application/view)
- [Organizing an Express.js project structure (LogRocket)](https://blog.logrocket.com/organizing-express-js-project-structure-better-productivity/comment-page-1)
- [Bulletproof React: project structure](https://github.com/doorahmie/bulletproof-react/blob/master/docs/project-structure.md)
- [Feature-based architecture in React](https://dev.to/alexey79/feature-based-architecture-in-react-a-structure-that-scales-without-turning-into-chaos-32mo)
