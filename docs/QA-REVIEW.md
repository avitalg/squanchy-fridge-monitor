# QA review and test plan

Reviewer: Claude Code, acting as senior QA engineer / technical reviewer. Date: 2026-12-08.
Inputs: the Triolla assignment PDF (Summer's email), `docs/SPEC.md`, `docs/PLAN.md`, `README.md`, `NOTES.md`, `CLAUDE.md`, and the code at `b1faa9c`.

**How findings were checked.** ✅ = reproduced (a scratch Vitest probe against the domain/API, or Chromium against a built app on a scratch DB, with nothing left in the repo). 📖 = from reading the code only.
**Baseline:** `npm run lint`, `npm run typecheck` and `npm test` all pass on Node 22.23.5: 24 files, 232 tests.

Severity follows CLAUDE.md's priorities:

- **S1**: a wrong colour or a missed excursion, gap or problem (the inspector's question).
- **S2**: a dead end or misleading screen, or inconsistent URL behaviour.
- **S3**: wording, or docs that disagree with the code.

---

## Status after the fixes (2026-12-08)

Decisions came from the questions in §3. Every fix was test-first: a `test: … (red)` commit, then the fix (`… (green)`). Now: `npm test` has 26 files and 310 tests, and `npm run e2e` runs 13 steps in a phone-sized Chromium, one of them an axe check (WCAG 2.1 A and AA) of every screen with data on it: no violations. Lint and typecheck are clean.

| Finding                               | Status                               | What changed / where it is tested                                                                                                                                        |
| ------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F1 date typo takes the default period | **Fixed**                            | Saved, but readings after today are ignored for the default dates and the move check (`newestReadingTs`). `monitoring.test.ts`, `settings.test.ts`                       |
| F2 upload timing shows as amber       | **Open, waiting for Summer's owner** | Unchanged; see the re-explanation in the reply. No test asserts either way yet                                                                                           |
| F3 no gap at the start                | **Fixed**                            | Measured from the last reading before the dates (2-day look-around). `analyze.test.ts`, `monitoring.test.ts`                                                             |
| F4 only ERR shows grey                | **Fixed**                            | Amber, "N error readings"; ERR marked on the chart and in the legend. `analyze`, `FridgeTile`, `reportPdf`, `TempChart` tests, E6                                        |
| F5 mixed batch Save                   | **Fixed**                            | Save waits for every file. `UploadPage.test.tsx`, E2                                                                                                                     |
| F6 move-form typo                     | **Fixed**                            | "TL-05120 is new. Create it?" first. `FridgePage.test.tsx`, E9                                                                                                           |
| F7 "Use °F" offered for a warm fridge | Open                                 | Not decided; low risk because it is an offer, not a guess                                                                                                                |
| U1–U7 URL and filters                 | **Fixed**                            | One set of rules (SPEC "Filters in the URL", `components/urlFilters.ts`). `urlFilters`, `PeriodPicker`, `OverviewPage`, `FridgePage`, `ReportPage`, `App` tests, E5, E10 |
| U8 4xx retried once                   | Open                                 | Cosmetic (about a second of "Loading…")                                                                                                                                  |
| W1 "for until the data stops"         | **Fixed**                            | "Above 5°C until the data stops on …". `format.test.ts`                                                                                                                  |
| W2 trend rounded before compared      | **Pinned**                           | Kept on purpose: the rule is judged on the number shown. Written in SPEC §5                                                                                              |
| W3 Hebrew prints as `?` in the PDF    | Open                                 | Needs an embedded font (a dependency); ask first                                                                                                                         |
| D1, D2, D5, D7, D8, D9, D11           | **Fixed**                            | SPEC, PLAN, NOTES, README                                                                                                                                                |
| D6 NOTES "Time spent"                 | Open                                 | Only the author knows it                                                                                                                                                 |
| A1–A6                                 | **Pinned**                           | Each has a test that states today's behaviour (`analyze`, `parseLoggerFile`, `parseTimestamp` tests)                                                                     |

Not in the E2E suite: E11 (data edge cases) is covered one level down, in the domain and API tests listed above; E12 checks the phone layout and runs axe, but not 200% text; E14 (a year of readings) and M1–M3 (reviewing the deliverables) are manual.

## 1. Audit and gap analysis

### 1.1 Requirements check (assignment → SPEC/PLAN → code)

| #   | Requirement (from the assignment)                                       | SPEC/PLAN          | Code                                                                           | Verdict                                                             |
| --- | ----------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| R1  | Upload the weekly logger files (several at once)                        | §3.1               | `UploadPage`, `POST /api/uploads`                                              | Covered. Mixed-batch rule differs from SPEC (F5)                    |
| R2  | See in one place how every fridge is doing and where it's wrong         | §3.2               | `OverviewPage`, `GET /api/overview`                                            | Covered. Upload timing and typo dates can skew colours (F1, F2, F4) |
| R3  | Answer "when did this fridge go above 5°C, and for how long?"           | §3.4, §5           | `ReportPage`, `reportPdf.ts`, `analyze.ts`                                     | Covered. A gap at the start of the dates is not reported (F3)       |
| R4  | A fridge slowly dying for two days must be noticed                      | §5 trend, §3.2 red | `findTrend`, `findExcursions`                                                  | Covered at ≥1°C/day, or once it crosses 5°C (A3)                    |
| R5  | One door-opening spike is fine                                          | §5 brief           | `brief` flag                                                                   | Covered                                                             |
| R6  | Gaps of a few hours: show them, the cause is unknown                    | §2, §5             | `findGaps`                                                                     | Covered for gaps inside the dates; not at their start (F3)          |
| R7  | Haifa's logger shows numbers differently (°F, `14/09/2026`)             | §2, §4, §4a        | `parseTimestamp`, `fahrenheitRange`, `toCelsius`                               | Covered                                                             |
| R8  | A Tel Aviv logger moved to Display 2                                    | §2, §3.5           | `assignments`, `fridgeReadings`                                                | Covered. A typo in the move form can't be undone (F6)               |
| R9  | Columns move around between branches                                    | §2                 | `parseLoggerFile` finds columns by content                                     | Covered                                                             |
| R10 | `ERR` readings                                                          | §2                 | `NULL` temperature                                                             | Covered. A period of only ERR shows grey instead of amber (F4)      |
| R11 | Duplicate rows                                                          | §2                 | Primary key + `INSERT OR IGNORE`                                               | Covered                                                             |
| R12 | Rows out of order                                                       | §2                 | Sorted on parse                                                                | Covered                                                             |
| R13 | Logger, branch and fridge are not in the file; `tel aviv` vs `Tel Aviv` | §2, §3.1           | Logger ID from the file name or text; `COLLATE NOCASE`; branch spelling reused | Covered                                                             |
| R14 | Summer mostly uses her phone                                            | §3, PLAN           | Tailwind mobile-first, bottom nav, 16px fields, 40px buttons                   | Covered (Chromium phone viewport only, not a real iPhone)           |
| R15 | Scale: ~3,000 rows a week, 12 branches                                  | PLAN               | SQLite, batched inserts, 366-day cap                                           | Covered (a year-long test exists)                                   |
| R16 | Runs on a laptop from the README, no accounts or paid services          | README             | `npm install && npm start`                                                     | Covered. `PORT` and `DB_PATH` are not documented (D11)              |
| R17 | README gets from clone to running in minutes                            | README             | —                                                                              | Covered. The report page is a dead end before any upload (U2)       |
| R18 | NOTES.md: time spent, decisions, questions, not done, AI tools          | NOTES              | —                                                                              | **Time spent is still `TODO`** (D6). Everything else is there       |
| R19 | Repo as worked in (plans, specs, tool instructions, history)            | SPEC/PLAN/CLAUDE   | red/green commits                                                              | Covered. Every commit NOTES cites exists                            |
| R20 | Made-up data in plausible logger-file shapes                            | README table       | `sample-data/` (20 files, 5 layouts)                                           | Covered. `sampleWeek.test.ts` checks the README table               |
| R21 | Public GitHub repository                                                | —                  | —                                                                              | ✅ The GitHub API reports `visibility: public`                      |

### 1.2 Findings: correctness and risk

| ID     | Sev | What happens                                                                                                                                                                                                                                                                                                                                                                  | Where                                                                           | Check                       |
| ------ | --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------- |
| **F1** | S1  | **One row with a typo in its date takes over the default period.** A file containing `14/09/2062 06:00` is accepted (any year ≥ 1000 parses). The newest reading becomes 2062, so the overview, fridge page and report default to 08–14/09/2062 and every fridge shows grey, red ones included. It also widens the "31 days after the newest reading" move check.             | `parseTimestamp.ts:39`, `monitoring.service.ts:25-41`, `settings.routes.ts:124` | ✅ probe P7                 |
| **F2** | S1  | **Upload timing shows up as amber.** Silence after a logger's last reading is measured up to the newest reading in the whole system. If Haifa downloads its files on Sunday and Eilat on Wednesday, Haifa shows "No data for 3 d" (amber) when nothing is wrong. Twelve branch managers won't all download on the same day.                                                   | `monitoring.service.ts:40` (`dataEnd`), `analyze.ts:31-42`                      | ✅ probe P6                 |
| **F3** | S1  | **A gap at the start of the chosen dates is never reported.** Gaps are counted only from readings inside the dates. The readings fetched from just before the dates are used only to finish excursions. A logger silent from Monday to Wednesday, with the previous week saved, shows green with no gap in the report. NOTES lists this as not done; SPEC doesn't mention it. | `analyze.ts:158`                                                                | 📖                          |
| **F4** | S1  | **A logger that wrote only `ERR` shows grey ("No data") and is listed under "Waiting for files"**, as if no file had been uploaded. SPEC says error readings make a fridge amber.                                                                                                                                                                                             | `analyze.ts:115-117`, `OverviewPage.tsx:111-112`                                | ✅ probe P2                 |
| **F5** | S2  | **Mixed upload batch.** With one file that has a logger and one that doesn't, Save is enabled and saves only the first file, then says "Saved N new readings from **2 files**". SPEC §3.1: "Until every file has a logger the Save button says 'Choose a logger to save'."                                                                                                    | `UploadPage.tsx:161, 226-231`                                                   | 📖 (SPEC and code disagree) |
| **F6** | S2  | **A typo in the move-logger form can't be undone.** `TL-05120` silently creates a new logger, ends the real logger's assignment in this fridge, and every later move must come after it. The real logger's readings between the two moves then belong to no fridge.                                                                                                           | `loggers.repository.ts:47-56`, `MoveLoggerForm.tsx`                             | 📖                          |
| F7     | S3  | With a logger set to °C, any median above 20 offers a one-tap "Use °F". A broken fridge at 25°C gets that offer, and taking it hides the fault. The automatic guess is narrow; this suggestion isn't.                                                                                                                                                                         | `uploads.service.ts:30-36`                                                      | 📖                          |

### 1.3 Findings: URL parameters and filters (the consistency you asked about)

Parameters in use today:

| Param       | Overview `/`                                 | Fridge `/fridges/:id`  | Report `/report`                                  | API                                         |
| ----------- | -------------------------------------------- | ---------------------- | ------------------------------------------------- | ------------------------------------------- |
| `from`,`to` | read; reset by "Back to last 7 days"         | read; no reset         | read; no reset                                    | both or neither, else 400; at most 366 days |
| `branch`    | client side, **exact case**, unknown ignored | passed through, unused | server side, **any case**, unknown → empty report | report only; array → ignored                |
| `status`    | client side, `red/amber/grey/green`          | passed through, unused | —                                                 | —                                           |
| `times`     | —                                            | —                      | client side, `all/over/door`, unknown → `all`     | —                                           |

| ID     | Sev | What happens                                                                                                                                                                                                                                                                                                                                                   | Where                                                                         | Check                  |
| ------ | --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------- |
| **U1** | S2  | **Bad dates in the URL trap you on an error.** Invalid dates, or a range over 366 days (the date picker allows one), replace the whole overview with "Choose at most 366 days". The date picker is gone, and the logo and "Fridges" keep the bad query. Only another tab or the browser's back button gets out. The fridge page behaves the same way.          | `OverviewPage.tsx:89-91`, `App.tsx:81`, `PeriodPicker.tsx:17-24`              | ✅ Chromium            |
| **U2** | S2  | **The report is a dead end before the first upload.** It says "Choose dates for the report" but shows no date picker, because the picker is drawn only once data has loaded. This is the first-run state the README describes. The API is inconsistent here too: `/report` returns 400 where `/overview` returns 200 with `period: null`.                      | `monitoring.routes.ts:55-58`, `ReportPage.tsx:97-99`                          | ✅ Chromium            |
| **U3** | S2  | **`branch` means different things on different screens.** `/?branch=haifa` is ignored: all branches show. `/report?branch=haifa` filters to Haifa, while the dropdown shows "All branches" and the PDF heading prints "· haifa". `/report?branch=Nowhere` gives an empty report with "· Nowhere", the dropdown on "All branches", and no "no fridges" message. | `OverviewPage.tsx:96-97`, `monitoring.service.ts:96`, `ReportPage.tsx:59,104` | ✅ Chromium + probe P8 |
| **U4** | S2  | The dates and branch go from the overview to a fridge page and back, but **not to the Report**. The "Report" link is a bare `/report`, so Haifa for 14–16/09 on the overview becomes all branches for the last 7 days.                                                                                                                                         | `App.tsx:81-82`                                                               | ✅ Chromium            |
| U5     | S2  | Changing dates on a fridge page and going back changes the overview's dates. SPEC §3 says the overview comes back "as it was left". Either this is intended (dates are shared) or it's a bug.                                                                                                                                                                  | `FridgePage.tsx:99`, `PeriodPicker.tsx:17-24`                                 | 📖 (question)          |
| U6     | S3  | `?from=…` without `to` is silently ignored by the client (shows the default week), while the API answers 400 for the same query.                                                                                                                                                                                                                               | `PeriodPicker.tsx:76-81`, `monitoring.routes.ts:15-21`                        | ✅                     |
| U7     | S3  | "Back to last 7 days" exists only on the overview; the fridge page and the report have no way back to the default dates.                                                                                                                                                                                                                                       | —                                                                             | 📖                     |
| U8     | S3  | Every 4xx is retried once (`retry: 1`), so a bad request shows "Loading…" for about a second before its error.                                                                                                                                                                                                                                                 | `queryClient.ts:12`                                                           | ✅                     |

### 1.4 Findings: wording

| ID  | Sev | What happens                                                                                                                                                                      | Where                  | Check       |
| --- | --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ----------- |
| W1  | S3  | The tile and fridge header read **"Above 5°C for until the data stops on Mon 14/09"** when an excursion runs into a gap.                                                          | `format.ts:46-50`      | ✅ probe P1 |
| W2  | S3  | The trend is rounded before it's compared: 0.95°C/day becomes 1.0 and turns the fridge amber. SPEC says "1°C a day or more".                                                      | `analyze.ts:111,161`   | ✅ probe P3 |
| W3  | S3  | In the PDF, any character outside ASCII except ° · – — prints as `?`. That includes Hebrew and é, so a branch or fridge typed in Hebrew in the upload preview comes out as `???`. | `reportPdf.ts:188-204` | 📖          |

### 1.5 Documentation sync

| ID  | Docs say                                                                              | Code does                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | SPEC §3.1: "a new fridge gets the default 5°C limit, changed later in Settings"       | There is no limit setting (SPEC §3.5, `config.ts`). Leftover sentence                                                                            |
| D2  | SPEC §3.2: one tile per fridge, "grouped by branch, worst first"                      | Since `8a33b1a`: "Needs attention" cards, then "Waiting for files" and "All good" rows; not grouped by branch. "Waiting for files" isn't in SPEC |
| D3  | SPEC §5 gap: "no valid reading for more than 60 minutes"                              | Also counts silence after the last reading, up to the newest data (only NOTES says so). §3.2 "grey" doesn't mention the all-ERR case (F4)        |
| D4  | SPEC §2: the temperature column is "the column where most cells are numbers (or ERR)" | A header matching `temp\|°\|celsius\|fahrenheit\|deg` wins first; ERR isn't counted                                                              |
| D5  | NOTES: a back-dated move is refused; "Correcting a past move isn't built yet"         | Correcting the start date of the current assignment is built (`settings.routes.ts:135-149`, SPEC §3.5). Say which kind of correction is missing  |
| D6  | NOTES: "Time spent: TODO"                                                             | The assignment asks for it                                                                                                                       |
| D7  | PLAN API: `POST /api/assignments` returns 201 + `Location`                            | A date correction returns 200 with no `Location`. `/report` without dates (default week, or 400 when empty) isn't documented either              |
| D8  | PLAN: "Node 24"                                                                       | README and `engines` say ≥ 22.18, and tests pass on 22.23. Pick one                                                                              |
| D9  | README: "To start over, stop the app and delete that file"                            | WAL leaves `fridges.db-wal` and `-shm` behind. Say "delete the `data/` folder"                                                                   |
| D10 | SPEC §1.3 calls the slow-warming case "the Rishon dairy fridge"                       | The email's rows are Rishon **Cream cakes**; Rishon Dairy is a made-up amber case                                                                |
| D11 | README doesn't mention `PORT` or `DB_PATH`                                            | Both are read in `src/server/index.ts`. E2E tests and side-by-side runs need them                                                                |

### 1.6 Ambiguities to settle (or write down) before testing

- **A1.** If the last reading in a file is a door-opening spike, the fridge counts as "still above" and shows red until the next upload. This is worst case on purpose, but it's the most likely false red.
- **A2.** A brief excursion is measured from the first reading above to the first back under. With 15-minute readings, a fridge can be above for up to ~45 minutes and still count as brief (NOTES question 4 covers the threshold, not the sampling).
- **A3.** A drift slower than 1°C a day is caught only when it crosses 5°C. The threshold is a guess.
- **A4.** A US-style file from the 1st to the 12th of a month has no day above 12, so it is read silently as day-first, with wrong dates.
- **A5.** Daylight saving: the spring change makes a 75-minute gap (amber) once a year; the autumn change drops the repeated hour as duplicates.
- **A6.** If the file name and the file's text name different loggers, the file name wins, without a warning.

---

## 2. Test plan

### 2.1 Strategy and environment

- **Levels** (per CLAUDE.md, test at the lowest level that shows the bug):
  - domain: pure functions, Vitest
  - API: Supertest via `createTestApi()`, in-memory SQLite
  - component: Testing Library via `renderWithClient`
  - E2E: Playwright, against the built app
- **Workflow:** every finding that becomes a fix starts with a `test: … (red)` commit.
- **Prerequisites:** Node ≥ 22.18 (verified on 22.23.5), then `npm ci`. Gate: `npm run lint && npm run typecheck && npm test`.
- **Environment variables:** `PORT` (default 3000) and `DB_PATH` (default `data/fridges.db`); there are no others. E2E runs use `DB_PATH=$(mktemp -d)/e2e.db` and their own `PORT`, so they never touch Summer's DB or a dev server on :3000.
- **Data:**
  - `sample-data/` for E2E uploads; `npm run load-sample` for a quick seeded state.
  - For domain and API tests: `csv()` from `src/server/test/api.ts`, plus a new `loggerWeek(id, start, hours, temp)` builder.
  - A "year of 21 loggers" generator for performance checks.
- **Browsers:** Chromium (preinstalled), at 390×844 (phone) and 1280×800. Firefox, WebKit and a real iPhone are out of scope here and should be noted as such.
- **Needs your approval:** `@playwright/test` as a devDependency (CLAUDE.md: ask before adding a dependency). Optional: `@axe-core/playwright` for accessibility checks.

### 2.2 Unit and integration tests to add

The **Finding** column links each test to §1. "red" means the test reproduces a finding and should fail until it's fixed.

**Domain (Vitest)**

| ID    | Target              | Cases                                                                                                                                                                                                               | Finding                |
| ----- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| T-D1  | `analyze`           | A period of only ERR → amber, "N error readings"                                                                                                                                                                    | F4 (red)               |
| T-D2  | `analyze`           | Silence from the last reading before the dates to the first inside them → a gap starting at that earlier reading                                                                                                    | F3 (red, once decided) |
| T-D3  | `analyze`           | Brief-excursion boundary with 15-minute data: 2 readings above → 30 min, brief; 3 → 45 min, red; exactly 30 recovered → brief                                                                                       | R5                     |
| T-D4  | `analyze`           | ERR run under 60 min inside an excursion → still one excursion; over 60 min → `no-data` and red                                                                                                                     | R6, R10                |
| T-D5  | `analyze`           | Single last reading above → `ongoing`, red (pins A1)                                                                                                                                                                | A1                     |
| T-D6  | `analyze`           | Excursion longer than the 2-day look-around starts at the look-around edge (SPEC §5; no test today)                                                                                                                 | R3                     |
| T-D7  | `analyze`           | Trend: 0.95 → not warming; 1.00 → warming (compare before rounding)                                                                                                                                                 | W2 (red)               |
| T-D8  | `analyze`           | `dataEnd` before the last reading → no negative or zero-length gap                                                                                                                                                  | R6                     |
| T-D9  | `analyze`, parser   | Daylight saving: spring 01:45→03:00 and autumn repeated hour → behaviour pinned and written in SPEC                                                                                                                 | A5                     |
| T-D10 | `parseTimestamp`    | Table: ISO with `T` and seconds; `/` `.` `-`; 2-digit year; 12 AM → 00, 12 PM → 12; 24:00 rejected; 31/02 rejected; 29/02/2028 accepted, 29/02/2027 rejected; time before date → `null` (pinned); year 999 rejected | R7                     |
| T-D11 | `detectDateOrder`   | A US file with every day ≤ 12 → day-first (pins A4)                                                                                                                                                                 | A4                     |
| T-D12 | `parseLoggerFile`   | Summer's 16 email rows, split per logger, give the expected readings (golden test)                                                                                                                                  | R7, R9–R12             |
| T-D13 | `parseLoggerFile`   | UTF-8 BOM; quoted `"3,8"` with comma separators; header only; empty file; a numeric "Logger" column with no header next to Temp; file name and text naming different loggers (A6)                                   | R9, A6                 |
| T-D14 | `describeProblem`   | Excursion into a gap → "Above 5°C until the data stops on …" (no "for until")                                                                                                                                       | W1 (red)               |
| T-D15 | `toCelsius` + limit | 41.0°F → 5.0 (OK); 41.2°F → 5.1 (above)                                                                                                                                                                             | R7                     |

**API (Supertest)**

| ID    | Endpoint                                            | Cases                                                                                                                                                                                           | Finding  |
| ----- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| T-A1  | `POST /uploads` → `GET /overview`                   | A file with a row dated years ahead: the preview flags it and the default period is not taken over                                                                                              | F1 (red) |
| T-A2  | `GET /overview`                                     | Two branches whose files end on different days → behaviour as decided (Q2)                                                                                                                      | F2 (red) |
| T-A3  | `GET /overview`, `/fridges/:id/readings`, `/report` | One period table run against all three: neither date; only `from`; only `to`; `from > to`; `2026-02-30`; `2026-9-1`; 366 vs 367 days; repeated `from`. Same status and same `detail` everywhere | U6       |
| T-A4  | `GET /report`                                       | No readings yet → 200 with `period: null`, like the overview                                                                                                                                    | U2 (red) |
| T-A5  | `GET /report?branch=`                               | Different case, extra spaces, unknown branch, repeated param → the agreed contract (Q4)                                                                                                         | U3 (red) |
| T-A6  | all three GETs                                      | Consistency over the sample week and a custom period: one fridge has the same status, excursions and gaps on the overview, fridge page and report                                               | R2, R3   |
| T-A7  | `POST /assignments`                                 | Date correction → 200 (pinned and documented); unknown logger → as decided (Q7)                                                                                                                 | D7, F6   |
| T-A8  | `POST /uploads`                                     | Mixed batch, one file with no logger → only that file is skipped, and its preview says so                                                                                                       | F5       |
| T-A9  | `POST /uploads`                                     | The same readings in an ISO file and a `dd/mm/yyyy` file → 0 new the second time                                                                                                                | R11      |
| T-A10 | `PUT`/`DELETE /fridges/:id`                         | Rename onto an existing fridge → 409; branch in another case → existing spelling kept; delete → logger is free, and its next upload says "not in a fridge"                                      | R13      |
| T-A11 | `POST /uploads`                                     | Body over 20 MB → 413 problem+json; `files: []` → 400                                                                                                                                           | PLAN     |

**Component (Testing Library)**

| ID   | Screen           | Cases                                                                                                           | Finding  |
| ---- | ---------------- | --------------------------------------------------------------------------------------------------------------- | -------- |
| T-C1 | Overview, Fridge | With an API 400 for the dates, the error appears inline, the date picker stays, and "Back to last 7 days" works | U1 (red) |
| T-C2 | PeriodPicker     | `from > to` and more than 366 days are refused in the form, with a message, before any request                  | U1 (red) |
| T-C3 | Report           | A date picker is shown when there are no readings yet                                                           | U2 (red) |
| T-C4 | Report           | `?branch=haifa` → dropdown shows Haifa and the URL is normalised; unknown branch → as decided                   | U3 (red) |
| T-C5 | App nav          | Report ↔ Overview carry `from`, `to` and `branch`, not `status` or `times` (if Q4 is approved)                  | U4 (red) |
| T-C6 | Fridge → back    | Changing dates on the fridge page: the behaviour you decide (Q4), pinned                                        | U5       |
| T-C7 | Upload           | Mixed batch: button and summary follow the decided rule                                                         | F5 (red) |
| T-C8 | MoveLoggerForm   | Unknown logger ID → a confirmation before the move                                                              | F6 (red) |
| T-C9 | Overview         | A fridge with only ERR is not listed under "Waiting for files"                                                  | F4 (red) |

### 2.3 End-to-end user flows (Playwright, phone viewport unless noted)

| ID  | Flow                                                                                                                                                             | Checks                                                                                                                        | Covers              |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| E1  | **First run.** Empty DB → overview says "No readings yet" → the upload link works → the report page can choose dates                                             | Nothing is a dead end                                                                                                         | R16, R17, U2        |
| E2  | **Sample week through the UI.** Choose all 20 `sample-data/` files → pick TL-0702 for `export (3).csv` → Save                                                    | Saved count matches `load-sample` (13,413); all 9 rows of the README table show the right colour and wording on the overview  | R1, R2, R5–R13, R20 |
| E3  | **Idempotency.** Upload the same 20 files again                                                                                                                  | "already saved", Save disabled, DB row count unchanged                                                                        | R11                 |
| E4  | **Inspector.** Report → 14–20/09 → Rishon LeZion → "Over 30 minutes"                                                                                             | Cream cakes shows start, end ("still above"), duration and peak; Download PDF gives a file whose name and text match the page | R3                  |
| E5  | **Filters and URL round trip.** Overview → "Problem" chip → branch → open a fridge → back by each of the 4 routes (← All fridges, logo, menu, phone Fridges)     | URL and filters the same each time; also after refresh and browser Back                                                       | R2, U4, U5          |
| E6  | **Fridge page.** Tel Aviv Walk-in, then Display 2                                                                                                                | 9.4°C spike tagged "Door opening"; chart has the limit line and shading; logger history splits at 17/09 06:00                 | R5, R8              |
| E7  | **Haifa °F.** Upload `haifa dairy.csv`                                                                                                                           | Preview shows the unit and where it came from; temperatures in °C (38.3°F → 3.5°C); ERR counted                               | R7, R10             |
| E8  | **New logger.** A file with no ID → "New logger…" → type `tl 0900` → branch `tel aviv`, new fridge                                                               | Becomes TL-0900; no second Tel Aviv branch; the fridge shows on the overview                                                  | R13                 |
| E9  | **Move and correct.** Display 2 → Change → TL-0417 at an earlier date (corrected), then a date in 2099 (refused, with a message)                                 | History correct; error announced                                                                                              | R8                  |
| E10 | **Bad URLs.** `/?from=2025-01-01&to=2026-09-20`, `/?from=2026-09-14`, `/report?branch=haifa`, `/report?branch=Nowhere`, `/fridges/abc`, `/fridges/9999`, `/nope` | Every page explains the problem and offers a way out                                                                          | U1, U3, U6          |
| E11 | **Data edge cases.** A typo-dated row; two branches downloaded on different days; a logger with only ERR                                                         | Colours as decided in Q1–Q3                                                                                                   | F1, F2, F4          |
| E12 | **Mobile and accessibility.** At 390 px, then 200% text                                                                                                          | No horizontal scroll; buttons ≥ 40 px; fields 16 px; one `h1` and a title per page; skip link; axe clean if approved          | R14                 |
| E13 | **Security headers** on `/`, `/api/overview` and an error response                                                                                               | CSP, `nosniff`, `no-referrer`, `DENY`; no `X-Powered-By`                                                                      | SPEC §3             |
| E14 | **Scale** (desktop, scripted). A year of 21 loggers (~735k rows)                                                                                                 | Overview < 2 s; a fridge's year view renders; report for 366 days works                                                       | R15                 |

### 2.4 Manual review checklist (deliverables)

- **M1.** Follow the README on a clean clone; time it.
- **M2.** NOTES.md covers every item the assignment asks for (D6: time spent).
- **M3.** SPEC, README and NOTES match the behaviour after the fixes (CLAUDE.md "done means").

### 2.5 Traceability matrix

| Req | Requirement                        | Existing tests (file)                                                                   | New tests                      | Status after plan |
| --- | ---------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------ | ----------------- |
| R1  | Upload many files                  | `uploads.test.ts`, `UploadPage.test.tsx`, `FilePreviewCard.test.tsx`                    | T-A8, T-C7, E2                 | Full              |
| R2  | One view of every fridge's status  | `monitoring.test.ts`, `OverviewPage.test.tsx`, `sampleWeek.test.ts`                     | T-A1, T-A2, T-A6, T-C9, E2, E5 | Full              |
| R3  | Inspector: when, and how long      | `analyze.test.ts` (edges), `ReportPage.test.tsx`, `reportPdf.test.ts`                   | T-D6, T-A6, E4                 | Full              |
| R4  | Slowly dying fridge                | `analyze.test.ts` (trend, Rishon)                                                       | T-D7                           | Full              |
| R5  | Door spike is fine                 | `analyze.test.ts` (Tel Aviv)                                                            | T-D3, E6                       | Full              |
| R6  | Gaps, cause unknown                | `analyze.test.ts` (Jerusalem, silence)                                                  | T-D2, T-D4, T-D8               | Full              |
| R7  | Haifa: °F and date format          | `parseLoggerFile.test.ts`, `parseTimestamp.test.ts`, `uploads.test.ts`                  | T-D10, T-D11, T-D15, E7        | Full              |
| R8  | Logger moved                       | `settings.test.ts` (TL-0417 split), `FridgePage.test.tsx`                               | T-A7, T-C8, E6, E9             | Full              |
| R9  | Columns move around                | `parseLoggerFile.test.ts`                                                               | T-D12, T-D13                   | Full              |
| R10 | ERR readings                       | `analyze.test.ts` (Haifa)                                                               | T-D1, T-D4, T-C9, E7           | Full              |
| R11 | Duplicates / re-upload             | `uploads.test.ts`, `parseLoggerFile.test.ts`                                            | T-A9, E3                       | Full              |
| R12 | Rows out of order                  | `parseLoggerFile.test.ts`                                                               | T-D12                          | Full              |
| R13 | Logger, branch, fridge not in file | `settings.test.ts`, `PutInFridge.test.tsx`                                              | T-A10, E8                      | Full              |
| R14 | Phone use                          | `FilePreviewCard`/`UploadPage` (sizes), `App.test.tsx` (accessibility)                  | E12                            | Full (Chromium)   |
| R15 | Scale                              | `monitoring.test.ts` (a year without stack overflow), `uploads.test.ts` (batching)      | E14                            | Full              |
| R16 | Laptop, no accounts                | —                                                                                       | E1, M1                         | Full              |
| R17 | README to running                  | —                                                                                       | E1, M1                         | Full              |
| R18 | NOTES content                      | —                                                                                       | M2                             | Manual            |
| R19 | Repo as worked in                  | —                                                                                       | M3 (commit refs verified)      | Manual            |
| R20 | Plausible made-up data             | `sampleWeek.test.ts`                                                                    | E2                             | Full              |
| R21 | Public repository                  | —                                                                                       | verified via the GitHub API    | Done              |
| —   | URL and filter consistency         | `App.test.tsx`, `FridgePage.test.tsx`, `OverviewPage.test.tsx`, `PeriodPicker.test.tsx` | T-A3, T-A5, T-C1–T-C6, E5, E10 | Full              |

---

## 3. Questions for you (each one changes what the tests assert)

1. **F1, a typo-dated row.** Recommended: the preview flags readings dated after the day of the upload and doesn't save them, so the default period follows real data only. Alternative: save them, but leave them out when choosing the default period.
2. **F2, upload timing.** Recommended: measure a logger's silence against the newest reading **in its own branch**. Managers download a branch's loggers together, so a dead logger is still caught when its neighbours have later data. Cost: a branch with one fridge (Ra'anana, Eilat) loses the check.
3. **F3 and F4.** Report a gap at the start of the dates (using the reading just before them), and make an all-ERR period amber? Recommended: yes to both.
4. **URL contract (U1–U7).** Recommended:
   - `from`, `to` and `branch` mean the same thing on Overview, Fridge and Report, and the nav carries them between Overview and Report. `status` stays on the overview; `times` stays on the report.
   - `branch` is matched in any case and rewritten in the URL to the stored spelling. An unknown branch is dropped from the URL with a short note.
   - Bad dates leave the page up, with an inline error, the date picker and "Back to last 7 days" (also on the fridge page and report).
   - The picker refuses `from > to` and more than 366 days before sending.
   - A date change on a fridge page **does** carry back to the overview (today's behaviour), and SPEC says so.
   - The client and the API both answer only-`from` with an error (or both ignore it).
5. **F5, mixed uploads.** Follow SPEC (no Save until every file has a logger), or change SPEC to allow a partial save that says "1 file not saved"? Recommended: follow SPEC.
6. **F6, unknown logger in the move form.** Ask "TL-05120 is new. Create it?" before moving. Recommended: yes.
7. **Playwright.** May I add `@playwright/test` (and optionally `@axe-core/playwright`) as devDependencies for the E2E suite?

### Assumptions I made

- "spec.md / plan.md" are `docs/SPEC.md` and `docs/PLAN.md`; the PDF is the original assignment.
- A consistent URL means: a missing param is the default, the same name means the same thing on every screen, and a bad value never leaves you without a way out.
- Severity follows CLAUDE.md: a wrong colour or a missed problem outranks UX and docs.
- Browser checks used Chromium at a phone size, not Safari on a real iPhone.
