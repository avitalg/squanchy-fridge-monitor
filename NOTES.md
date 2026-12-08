# Notes

## Time spent

- _TODO: fill in._

## Decisions Summer didn't ask for, and why

- **Readings belong to the logger, not the fridge.** A logger is assigned to a fridge from a date. When TL-0417 moved to Display 2, its readings split cleanly at the move. A move must come after the logger's and the fridge's last move; a back-dated one is refused (409) rather than silently overlapping two loggers in one fridge. Correcting a past move isn't built yet. Nothing is typed per row any more, so `tel aviv` vs `Tel Aviv` can't happen.
- **Columns are found by content, not position or header names.** The column with the most dates is the time; the temperature column is the numeric one, preferring a header with "temp" or "°". Text lines above the header are skipped. This handles "the columns move around" without a format per branch.
- **One date rule for every format** ([parseTimestamp.ts](src/server/domain/parseTimestamp.ts)). A 4-digit first number means year-month-day; otherwise it's day-month-year (Israel). A whole file switches to month-first only if one of its dates can't be day-first. Everything is stored as `YYYY-MM-DDTHH:mm:ss`.
- **The unit is a logger setting, not a guess.** Guessing "°F if the values are above 20" would turn a broken fridge at 25°C into −3.9°C, hiding exactly the problem we're looking for. So each logger has a unit (TL-0231 is °F). A header that says °F wins. When values look like the other unit, the upload preview _warns_ and offers a "Use °F" button; Summer decides. Everything is stored in °C.
- **Spike vs. slowly dying.** Above the limit for ≤ 30 min, then back under = a short spike (a door opened). It's listed and shaded, but stays green. Longer than that, or still above at the last reading = red. A rise of ≥ 1°C a day over the last 24 hours = amber, so the Rishon dairy case shows up _before_ it crosses 5°C. All thresholds are in [config.ts](src/server/domain/config.ts).
- **Gaps: no valid reading for more than 60 minutes,** including after a logger's last reading, up to the newest data in the system. A logger that dies on Tuesday turns its fridge amber instead of staying green. We say "no data from X to Y" and don't guess why. If an excursion runs into a gap, its end is "unknown" and it counts as red: for food safety, assume the worse case.
- **`ERR` is an error reading, never 0.** It's counted, shown, and treated as missing. **Cells like `3.8 °C` or `+4.0` are read as numbers,** although the sample files don't have them: if a branch's logger writes the unit into the cell, rejecting it would turn a real temperature into an error reading. A unit inside a cell is ignored; the header or the logger's unit decides it.
- **Date ranges are capped at a year.** SQLite in Node is synchronous, so one huge request would make the phone wait. A year is enough for an inspector.
- **Uploading the same file twice adds nothing** (one reading per logger per time), so branch managers can resend safely.
- **A preview before saving.** Each file shows the logger, fridge, unit and problems it was read as. A file without a logger ID asks Summer to pick one.
- **CSV and TXT only, no Excel.** Branch managers send one file per logger; Summer's combined Excel sheet is the manual step this app replaces, so it isn't an input. The email never says what format the loggers export, and small loggers usually export CSV. Reading Excel would need a new library and a guess at the layout of a sheet we've never seen, and a wrong guess puts readings under the wrong fridge. The parser works on rows of cells, so if a branch really sends `.xlsx`, adding it means only reading the sheet into rows. Until then, "Save as CSV" works. It's the first question for Summer below.
- **Readings from a logger that isn't in a fridge yet are kept,** with a warning. They show up as soon as it's put in a fridge (from that fridge's page).
- **The overview shows the last 7 days of data, not of the calendar.** Uploads are weekly, so "today" would show grey between uploads.
- **The inspector report** is a print-friendly page ("Print or save as PDF"), not a generated PDF: no extra library, and it works from a phone.
- **Small stack:** one `package.json`, Node runs TypeScript directly, SQLite built into Node, Tailwind for mobile-first styling, Recharts for the chart. No ORM, global state store or UI kit.
- **Client data goes through TanStack Query** (compared with our own hook, React Router loaders and SWR in PLAN.md, "Client data"). Going back to the overview is instant. The phone refreshes when Summer comes back to the tab, which matters when she uploads from the laptop. After any save, every screen loads again, because an upload or a settings change can change any fridge's colour. Filters, period and branch stay in the URL.

## What I'd ask Summer before this goes live

1. Can you forward one real file from each branch? Format (CSV vs Excel), separators and logger IDs are guesses from the sample table.
2. How do you know which logger a file came from today: the file name, the sender, a label on the logger?
3. Is 5°C right for every fridge? Do cream cakes or display fridges have other limits? Is there a _minimum_ (freezing)?
4. Is a door-opening spike of up to 30 minutes OK, or is there a rule from the Ministry?
5. What does the inspector want to see: a printed page, a PDF by email, a period of how long?
6. Did the Tel Aviv walk-in get a new logger after TL-0417 moved? Right now it has none, so it shows amber: "no data since Thu 17/09".
7. Should the branch managers upload directly, so the files don't go through your inbox?
8. Do you want an alert (SMS/WhatsApp) when a fridge goes red, rather than finding out on Sunday?

## What's not done / with one more hour

- **Not done:** users and login (anyone on the Wi-Fi can use it), alerts, `.xlsx` import, importing the old combined Excel sheet, a minimum temperature, time zones (a daylight-saving switch can add or hide one hour once a year), deleting a bad upload, correcting a past logger move, flagging silence at the _start_ of a period (only the end is checked).
- **With one more hour:** a "delete this upload" button; Playwright end-to-end tests for upload → overview → report; showing the warming trend in the inspector report too; a per-branch limit default.

## How I worked with the AI tool (Claude Code)

- **Process:** I asked for a spec and plan first ([docs/SPEC.md](docs/SPEC.md), [docs/PLAN.md](docs/PLAN.md)) and reviewed them before any code. Then I had it work test-first: every feature has a `test: … (red)` commit followed by a `feat: … (green)` commit (see `git log`). Working rules for the tool are in [CLAUDE.md](CLAUDE.md).
- **Things I pushed back on:**
  - It planned **plain CSS with no UI kit**. I asked it to check for a better way, and it switched to Tailwind (mobile-first by default, nothing extra to maintain). See commit [`e82d0aa`](https://github.com/avitalg/squanchy-fridge-monitor/commit/e82d0aa) and the Styling row in PLAN.md.
  - Its **first folder structure** was flat (`db.ts` with every query, one `app.ts` with every route, one big API test file). I asked it to research backend and frontend structure, and it moved to feature folders before writing the routes. See commits [`22070d0`](https://github.com/avitalg/squanchy-fridge-monitor/commit/22070d0) and [`dac6e7d`](https://github.com/avitalg/squanchy-fridge-monitor/commit/dac6e7d), with sources at the end of PLAN.md.
  - I asked it to confirm that **units and dates are normalized** to one form. That became the "Normalization" section of SPEC.md (§4a).
  - I asked it to **research client data management**. It compared its own `useApi` hook with React Router loaders, SWR and TanStack Query, and moved to TanStack Query. The research also showed a real bug in the old hook: a failed settings save (unit, delete) was never shown.
- **Bugs found in review, not by the first tests:** I had it review the project as a hiring manager would. That found a logger that went quiet still showing green (Tel Aviv walk-in), a back-dated move silently hiding history, and two stack overflows on a year of data. The failing tests are in [`927e566`](https://github.com/avitalg/squanchy-fridge-monitor/commit/927e566), the fixes in [`bbd39de`](https://github.com/avitalg/squanchy-fridge-monitor/commit/bbd39de).
- **A second review, as a senior engineer would do it,** found two more. An excursion that crossed midnight was cut at the edge of the chosen dates: a 75-minute excursion from 23:00 showed in the next day's report as a 15-minute door opening, and the fridge as green ([`eedb2a2`](https://github.com/avitalg/squanchy-fridge-monitor/commit/eedb2a2) red, [`7febca9`](https://github.com/avitalg/squanchy-fridge-monitor/commit/7febca9) green). The chart also never drew a logger's silence after its last reading, so the Tel Aviv walk-in was amber with nothing on its chart to show why. That one was only visible in a browser ([`375e661`](https://github.com/avitalg/squanchy-fridge-monitor/commit/375e661)).
- **A bug it made and caught:** the upload page's Save button counted readings from a file with no logger, even though that file isn't saved. It was found by running the real app in a browser, not by the tests. Fixed in commit [`c1f5e04`](https://github.com/avitalg/squanchy-fridge-monitor/commit/c1f5e04).
- **A fix that only covered the case I reported:** I uploaded a file whose readings clashed with saved ones, and the page told me they were "already saved". I caught it by using the app. The tool fixed that one case ([`aee01a9`](https://github.com/avitalg/squanchy-fridge-monitor/commit/aee01a9) red, [`377c1bb`](https://github.com/avitalg/squanchy-fridge-monitor/commit/377c1bb) green). The fix kept the real mistake: the tool assumed "0 new readings" means "already saved". I then asked it to write five upload cases and check each one by hand in the browser. A file with no logger chosen yet still said "already saved", so Summer would think there was nothing left to do. The tool fixed the wording ([`a2b7177`](https://github.com/avitalg/squanchy-fridge-monitor/commit/a2b7177) red, [`3d00bda`](https://github.com/avitalg/squanchy-fridge-monitor/commit/3d00bda) green). When I tried it with a demo file, the page was still confusing: "1 file · 0 new readings · 1 with something to check… Nothing new to save", for a file whose card showed 672 new readings. The real fix was to not count anything yet: until every file has a logger, the page only says "Choose a logger for the file marked below." ([`974d1fd`](https://github.com/avitalg/squanchy-fridge-monitor/commit/974d1fd) red, [`77d4356`](https://github.com/avitalg/squanchy-fridge-monitor/commit/77d4356) green). I also removed the "N with something to check" count, since each file's card already shows its problems ([`a137c8e`](https://github.com/avitalg/squanchy-fridge-monitor/commit/a137c8e) red, [`8e5b1f8`](https://github.com/avitalg/squanchy-fridge-monitor/commit/8e5b1f8) green). Since then, after each bug fix I ask what wrong assumption caused it, and I try the fix myself, not only check that the new test passes.

## Anything else

- The sample week ([src/server/seed/sampleFiles.ts](src/server/seed/sampleFiles.ts)) is also a test: [sampleWeek.test.ts](src/server/seed/sampleWeek.test.ts) uploads it and checks that every case from the email gets the right colour.
- Docker was tested by building the image, uploading the sample week and restarting the container: the overview matched the README table and the data survived the restart.
