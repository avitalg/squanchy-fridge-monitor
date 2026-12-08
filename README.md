# Squanchy Bakery · Fridge Monitor

Summer uploads the weekly temperature logger files from all 12 branches and sees, on her phone, which fridges are fine and which are not. It also answers the Ministry of Health inspector: _"When did this fridge go above 5°C, and for how long?"_

## Quickstart

You need **Node.js 22.18 or newer** (Node 24 recommended). No accounts, no services: the database is SQLite built into Node.

```bash
npm install
npm run load-sample   # optional: a made-up week of data to look at
npm start
```

Open http://localhost:3000. The app starts empty without the sample (see [Try it with the sample week](#try-it-with-the-sample-week)). On a phone on the same Wi-Fi, open `http://<your-laptop-ip>:3000` (on a Mac: `ipconfig getifaddr en0`).

The first run creates `data/fridges.db` with the 12 branches, their fridges and loggers. To start over, stop the app and delete the `data/` folder (SQLite keeps two small files next to the database).

The app listens on port 3000 and keeps its database in `data/fridges.db`; set `PORT` or `DB_PATH` to change either, for example to run a second copy alongside.

```bash
npm test             # all unit, API and component tests
npm run e2e          # Summer's week in a real (headless) phone browser, on its own port and database,
                     # with an accessibility check (WCAG 2.1 AA, axe) of every screen
npm run dev          # API on :3000, page with hot reload on :5173
```

`npm install` also turns on two git hooks in `.githooks/`: every commit runs `npm run lint` and `npm run typecheck`, then `npm test`. A commit whose subject ends in `(red)` adds a failing test on purpose, so it skips the tests. `git commit --no-verify` skips everything. The browser tests (`npm run e2e`) are left to you: they need a build and take about 30 seconds.

### Try it with the sample week

`sample-data/` is a made-up week (14–20 Sept 2026) in five file layouts, with every problem from Summer's email planted in it. One command loads it:

```bash
npm run load-sample
```

Then `npm start` (or refresh the page if the app is already running). Running it again adds nothing.

To try the Upload screen yourself instead, choose all the files in `sample-data/`, pick **TL-0702** for `export (3).csv` (it doesn't say which logger it's from), and press **Save**.

A new logger, branch or fridge can be made right there: choose **New logger…** if the file doesn't say which logger it is, and fill in the branch and fridge shown under a logger that is in no fridge yet (the ones we have are suggested; anything else is created).

| Fridge                      | You should see                                                          |
| --------------------------- | ----------------------------------------------------------------------- |
| Beersheba / Walk-in         | Red: above 5°C for 4 hours overnight                                    |
| Rishon LeZion / Cream cakes | Red: slowly warmed past 5°C (Summer's rows)                             |
| Rishon LeZion / Dairy       | Amber: warming 1.3°C a day, still under 5°C                             |
| Jerusalem / Dairy           | Amber: no data for 2 h 15 m (Summer's rows)                             |
| Netanya / Dairy             | Amber: no data for 5 hours (battery)                                    |
| Haifa / Dairy               | Amber: ERR readings; the °F logger is shown in °C                       |
| Tel Aviv / Walk-in          | Amber: the 9.4°C delivery spike is fine, but no logger since it moved   |
| Tel Aviv / Display 2        | Green: TL-0417 moved in on the 17th; its readings split between the two |
| Eilat / Dairy               | Grey: no file this week                                                 |

## Architecture

React (Vite, Tailwind, TanStack Query) → Express REST API → SQLite (`node:sqlite`, one file). Node runs the TypeScript directly; there is no server build step.

- `src/server/domain/`: pure logic with no I/O: date parsing, logger-file parsing, analysis. Thresholds live in `config.ts`.
- `src/server/features/<feature>/`: routes and SQL for uploads, settings, readings and monitoring (overview, fridge page, report).
- `src/client/features/<screen>/`: one folder per screen. `src/shared/`: types and formatting used by both sides.
- **Readings belong to a logger.** A fridge gets readings through dated assignments, so when TL-0417 moved to Display 2 its data split at the move.

## Key trade-offs

- **SQLite, not Postgres.** It runs with nothing to install, and a year of readings for 21 loggers is about 730,000 rows. The cost: one server process, and synchronous queries, so date ranges are capped at a year.
- **Columns are found by content**, not configured per branch: the column with the most dates is the time, the numeric one is the temperature. That handles "the columns move around" without a setup screen.
- **The unit comes from the file, the logger, or a narrow guess.** A new logger whose readings (at least a day) almost all sit at 32–50 is read as °F, and the preview says so with a one-tap "Use °C". Anything less clear only warns, because reading a broken 25°C fridge as °F would hide it.
- **The overview shows the last 7 days of data**, not of the calendar, because uploads are weekly.
- **The inspector report downloads as a PDF**, because the print dialog is awkward on a phone. The file is plain text in the standard Helvetica font, so there is no PDF library, and it says the same thing as the page.

## Assumptions

- Logger files are CSV or text (comma, semicolon or tab), one logger per file, in local Israel time.
- 5°C is the limit for every fridge. Above it for 30 minutes or less, then back under, is a door opening. No reading for more than an hour is a gap. A rise of 1°C a day or more over the last 24 hours is a warning.
- All of these are in [config.ts](src/server/domain/config.ts), and the open ones are questions for Summer in [NOTES.md](NOTES.md).

## What I'd improve next

1. **Accounts and a per-branch upload link**, so managers upload directly and Summer's inbox stops being the pipeline.
2. **Upload history with undo**, with the source files and logger IDs cited in the inspector report as an audit trail.
3. **Alerts once loggers can send data themselves.** With weekly files an alert would arrive days late, so this starts with the hardware question.

## More

- [docs/SPEC.md](docs/SPEC.md): every rule (gaps, spikes, trends, units, dates).
- [docs/PLAN.md](docs/PLAN.md): stack, folder structure, database, API conventions, research sources.
- [NOTES.md](NOTES.md): decisions, questions for Summer, what's not done, how I worked with the AI tool.
- [CLAUDE.md](CLAUDE.md): the working rules I gave the AI tool.
