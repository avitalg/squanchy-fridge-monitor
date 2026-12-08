# Squanchy Bakery · Fridge Monitor

Summer uploads the weekly temperature logger files from all 12 branches and sees, on her phone, which fridges are fine and which are not. It also answers the Ministry of Health inspector: _"When did this fridge go above 5°C, and for how long?"_

## Quickstart

You need **Node.js 22.18 or newer** (Node 24 recommended). No accounts, no services: the database is SQLite built into Node.

```bash
npm install
npm run load-sample   # optional: the 16 rows from Summer's email, as logger files
npm start
```

Open http://localhost:3000. The app starts with no readings; see [Try it with Summer's rows](#try-it-with-summers-rows). On a phone on the same Wi-Fi, open `http://<your-laptop-ip>:3000` (on a Mac: `ipconfig getifaddr en0`).

The first run creates `data/fridges.db` with only what the email names: four loggers in four branches (Jerusalem, Tel Aviv, Haifa, Rishon LeZion). The email says there are twelve branches but doesn't name the other eight, so Summer adds them in Settings. To start over, stop the app and delete that file.

```bash
npm test             # all tests
npm run dev          # API on :3000, page with hot reload on :5173
```

Or with Docker: `docker compose up --build`, then open http://localhost:3000. The database lives in the `fridge-data` volume, so it survives restarts.

### Try it with Summer's rows

`sample-data/` holds the 16 rows of the sample table in Summer's email, as four logger files (one per logger), with nothing added or made up. They contain the problems she describes: a repeated row, a row out of order, `ERR`, a gap, a delivery spike, a slowly warming fridge, Haifa's different unit, and the Tel Aviv logger moving to Display 2. One command loads them:

```bash
npm run load-sample
```

Then `npm start` (or refresh the page if the app is already running). Running it again adds nothing. To try the Upload screen yourself instead, choose the four files in `sample-data/` and press **Save**. With Docker, do it this way.

| Fridge                      | You should see                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------- |
| Rishon LeZion / Cream cakes | Red: 4.6 → 5.4 → 6.3 → 7.1°C, still above 5°C at the last reading                           |
| Jerusalem / Dairy           | Amber: no data from 06:15 to 08:30, and nothing after 08:30 while TL-0417 reads on the 17th |
| Haifa / Dairy               | Amber: one `ERR`, then no data; 38.3 and 39.0 are °F, shown as 3.5 and 3.9°C                |
| Tel Aviv / Walk-in          | Amber: the 9.4°C spike is a door opening (not red), but no logger since TL-0417 moved       |
| Tel Aviv / Display 2        | Green: TL-0417's reading on the 17th                                                        |

## Architecture

React (Vite, Tailwind, TanStack Query) → Express REST API → SQLite (`node:sqlite`, one file). Node runs the TypeScript directly; there is no server build step.

- `src/server/domain/`: pure logic with no I/O: date parsing, logger-file parsing, analysis. Thresholds live in `config.ts`.
- `src/server/features/<feature>/`: routes and SQL for uploads, settings, readings and monitoring (overview, fridge page, report).
- `src/client/features/<screen>/`: one folder per screen. `src/shared/`: types and formatting used by both sides.
- **Readings belong to a logger.** A fridge gets readings through dated assignments, so when TL-0417 moved to Display 2 its data split at the move.

## Key trade-offs

- **SQLite, not Postgres.** It runs with nothing to install, and a year of readings for 21 loggers is about 730,000 rows. The cost: one server process, and synchronous queries, so date ranges are capped at a year.
- **Columns are found by content**, not configured per branch: the column with the most dates is the time, the numeric one is the temperature. That handles "the columns move around" without a setup screen.
- **The unit is a logger setting, not a guess.** Reading high values as °F would turn a broken fridge at 25°C into −3.9°C. The upload preview warns instead, with a one-tap "Use °F" for Summer to confirm.
- **The overview shows the last 7 days of data**, not of the calendar, because uploads are weekly.
- **The inspector report is a print-friendly page**, not a generated PDF: no extra library, and it works from a phone.

## Assumptions

- Logger files are CSV or text (comma, semicolon or tab), one logger per file, in local Israel time.
- 5°C is the default limit. Above it for 30 minutes or less, then back under, is a door opening. No reading for more than an hour is a gap. A rise of 1°C a day or more over the last 24 hours is a warning.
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
