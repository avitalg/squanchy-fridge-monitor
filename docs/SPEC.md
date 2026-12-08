# Fridge Monitor — Spec

Source: Summer Smith's email (Squanchy Bakery, 12 branches). The email is the whole spec; there are no follow-up questions. Every call I made where the email is silent is marked **[Decision]** here and will be copied to NOTES.md.

## 1. The problem in one paragraph

Each week every branch manager emails Summer one file per fridge logger. Summer pastes them into Excel and hunts for problems by hand. She needs to:

1. Upload the files and see, in one place, how every fridge is doing and where something is wrong. She uses her **phone** most of the time.
2. Answer the Ministry of Health inspector: _"When did this fridge go above 5°C, and for how long?"_
3. Spot a fridge that is **slowly warming** before the stock is lost (the Rishon dairy fridge).

## 2. What the data looks like (and what goes wrong)

From the sample table and the email:

| Mess in the data                            | Example                                          | How we handle it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Logger files hold only time and temperature | —                                                | The logger ID comes from the file name or file text (`TL-0512`). If it is not found, the upload preview asks Summer to pick one. Branch and fridge come from Settings, not from the file.                                                                                                                                                                                                                                                                                                                                   |
| Columns move around between branches        | Temp first in one file, time first in another    | Columns are found by **content**, not position: the column where most cells parse as a date is the time column, and the column where most cells are numbers (or `ERR`) is the temperature column. A header row and lines of text above it are skipped.                                                                                                                                                                                                                                                                      |
| Different date formats                      | `2026-09-14 06:00` and `14/09/2026 06:00`        | One date parser for every format (see §4).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Haifa's old logger shows a different unit   | 38.3, 39.0 (that is °F: 3.5°C, 3.9°C)            | Order: the header row (°F/Fahrenheit) wins, then the logger's saved unit. A logger with neither is read as °F when it has at least 96 readings and at least 90% of them are between 32 and 50 (a fridge in °C can't read that for a day unnoticed); the preview says "Read as °F, because 36–42 is too warm for a fridge in °C" and offers "Use °C for TL-0231". Otherwise it is °C, and when the values look like °F the preview warns and offers "Use °F for TL-0231", which saves it. All temperatures are stored in °C. |
| Error readings                              | `ERR`                                            | Stored as an error reading (no temperature). Counted and shown, never treated as 0.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Duplicate rows                              | TL-0512 06:15 appears twice                      | Unique per (logger, time). Re-uploading the same file adds nothing.                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Rows out of order                           | Tel Aviv 05:45 after 06:30                       | Readings are always sorted by time.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Gaps                                        | Jerusalem 06:15, then 08:30                      | No valid reading for more than 60 minutes = a gap. We say "no data from X to Y". We can't tell why (battery, dead logger, not saved), so we don't guess.                                                                                                                                                                                                                                                                                                                                                                    |
| Door opened for a delivery                  | Tel Aviv walk-in, one reading of 9.4             | A brief excursion (30 minutes or less, back under the limit after it). Listed, but it does **not** turn the fridge red.                                                                                                                                                                                                                                                                                                                                                                                                     |
| A fridge slowly warming                     | Rishon 4.6 → 5.4 → 6.3 → 7.1                     | Sustained excursion → red. Before it crosses the limit: a warming trend (§5) → amber.                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| A logger moved to another fridge            | TL-0417 moved from Walk-in to Display 2 on 17/09 | Readings belong to the **logger**. A logger is assigned to a fridge **from a date**. A reading counts for the fridge the logger was in at that time, so moving a logger never mixes two fridges' data.                                                                                                                                                                                                                                                                                                                      |
| Branch typed inconsistently                 | `Tel Aviv` and `tel aviv`                        | Branch and fridge are set once in Settings, so nobody types them per upload.                                                                                                                                                                                                                                                                                                                                                                                                                                                |

**[Decision]** Accepted file types: `.csv` / `.txt` (comma, semicolon or tab separated). The email never says what format the logger files are in. Small loggers usually export CSV, and "columns move around" sounds like different CSV exports. Excel `.xlsx` is out of scope. If a branch turns out to send `.xlsx`, the parser already works on rows of cells, so adding it means only reading the sheet into rows. _Question for Summer: can you forward one real file from each branch?_

**[Decision]** Times are local Israel time as written in the file. No time zones. The daylight-saving switch may add or hide one hour, once a year.

## 3. Screens (mobile first)

1. **Upload**: pick or drop several files at once. A preview for each file shows the logger, fridge, branch, unit, number of readings, date range and the problems found (error readings, duplicates, gaps, unknown logger, a logger in no fridge for some or all of the file's times, values that look like the wrong unit). Summer can pick the logger when it was not detected; each choice names the fridge the logger is in ("TL-0231 · Haifa Dairy"), because she knows fridges, not IDs. Until every file has a logger the Save button says "Choose a logger to save" instead of counting readings. On a phone, fields are 16px (an iPhone zooms into smaller ones) and buttons are at least 40px tall. Then **Save**.
2. **Overview**: one tile per fridge, grouped by branch, worst first. Tile colour:
   - **Red**: an excursion longer than 30 minutes, or the fridge is still above its limit at the last reading.
   - **Amber**: warming trend, a gap, or error readings, but no sustained excursion.
   - **Green**: no problems.
   - **Grey**: no data in the period, or no logger assigned.
     Each tile shows the latest temperature and the main problem in words ("Above 5°C for 2 h 15 m on Mon 14/09").
3. **Fridge page**: temperature chart with the limit line (5°C), excursions shaded red and gaps shaded grey. A list of excursions and gaps. The fridge's logger history (which logger, from when, to when). Date range picker.
4. **Inspector report**: choose a date range (and optionally a branch). For each fridge: every time it went above its limit, with start, end, duration and peak temperature, brief ones marked as such, plus the gaps where there is no data. A clean layout for printing or saving as PDF from the browser.
5. **Settings**: fridges only (branch, name, limit, default 5°C). A logger is moved from the Logger section of its new fridge's page ("TL-0417 is in Display 2 from 17/09/2026 06:00"; this ends its previous assignment automatically). Putting a logger in the fridge it is already in, from an **earlier** time, corrects the date it was put in (the form starts at "now", so a late upload would otherwise be stuck); it is refused only if it would reach back into a time the logger or the fridge was in another assignment. A move dated more than `MAX_MOVE_DAYS_AFTER_NEWEST_READING = 31` days after the newest reading is refused as a likely typo (a move can't be undone, and a date like 2099 would block every later move of that logger and fridge); the clock is not used, so with no readings yet any date is accepted. A logger's unit is set from the upload preview, where a wrong one shows up.

**[Decision]** The overview can be filtered by dates, branch and colour (the Problem / Check / OK chips). Summer has 12 branches, and most weeks nearly all fridges are green, so she needs to reach the one that isn't, or one branch, in a tap. The dates let the inspector's older questions use the same screen. Filters are kept in the URL (shareable, survive refresh and the back button) and only hide tiles: statuses are always computed from all the data, so a filter can't hide a problem from the colours or the counts.

**[Decision]** Accessibility and browser safety. Every page has its own title ("Upload · Squanchy Bakery"), one `h1`, a "Skip to content" link, and a link that is read as its text with the status first ("Problem: Rishon LeZion Cream cakes 7.1°C …"), because colour alone says nothing to a screen reader. Results and errors are announced (`role="status"` / `role="alert"`). Text is at least 4.5:1 against its background, motion stops when the system asks for less, and the page still reads at 200% text size. The server sends a Content-Security-Policy (own files only, no inline scripts), `nosniff`, `no-referrer` and `DENY` framing. A branch or fridge name is at most 60 characters.

**[Decision]** The overview period is the last 7 days up to the newest reading in the system, not up to "today". Uploads are weekly, so "today" would make everything grey between uploads.

## 4. Date parsing: one function for every format

- Take all the digit groups out of the text: `"14/09/2026 06:00"` → `14 09 2026 06 00`.
- If the first group has 4 digits, the order is year, month, day (`2026-09-14`, `2026/09/14`, `2026-09-14T06:00:00`).
- Otherwise it is day, month, year (Israeli order: `14/09/2026`, `14.09.2026`, `14-09-26`).
- **Per file:** if any row has a "month" above 12, the whole file is read as month, day, year (US export).
- Then hour, minute and optional second. `AM`/`PM` is respected. 2-digit years mean 20xx.
- Anything that doesn't make a real date (for example 31/02) is rejected and counted as a bad row.

This covers ISO, `/`, `.`, `-`, `T`, with or without seconds, 12 or 24 hour clock, without a list of format strings.

## 4a. Normalization: one shape in, one shape stored

Every reading is normalized on import, before it reaches the database or the analysis:

- **Time** → `YYYY-MM-DDTHH:mm:ss` (local time, no zone). `14/09/2026 06:00` and `2026-09-14 06:00` both become `2026-09-14T06:00:00`. Because of this, the same moment is recognised as a duplicate whichever format it came in, and sorting the text gives the right time order. The UI formats it for display (`Mon 14/09 06:00`).
- **Temperature** → °C, rounded to 0.1 (the precision the loggers report). °F is converted with `(F − 32) × 5 / 9`: Haifa's 38.3 becomes 3.5. `ERR` becomes `NULL`.

## 5. Analysis rules (all thresholds are named constants in one file)

For one fridge, a date range, and its limit (default 5°C):

- **Excursion**: readings in a row above the limit. Start = first reading above. End = first reading back at or under the limit. Duration = end − start. Peak = highest reading.
  - If the data ends while still above → "ongoing at last reading" (red).
  - If a gap starts during an excursion → the end is "unknown (no data)" and the excursion counts as sustained. When food safety is at stake we assume the worse case.
  - **[Decision]** An excursion that crosses the edge of the chosen dates is shown whole, with its real start and end, so a 75-minute excursion from 23:00 isn't cut at midnight into a 15-minute "door opening". Readings up to `EXCURSION_LOOKAROUND_DAYS = 2` days outside the dates are used for this only. Gaps, error readings, the trend and the latest reading count the chosen dates alone. An excursion longer than that look-around shows its start at the look-around's edge, at most 2 days before the chosen dates.
- **Brief excursion** ("door opening"): an excursion that ended within `BRIEF_EXCURSION_MINUTES = 30`.
- **Gap**: no valid reading (error readings don't count) for more than `GAP_MINUTES = 60`.
- **Warming trend**: the line of best fit over the last `TREND_WINDOW_HOURS = 24` of readings (at least 12 hours of data) rises by `TREND_MIN_C_PER_DAY = 1` °C a day or more. One door-opening spike barely moves a 96-point fit, so it does not set this off.
- **Status** = grey → red → amber → green, as in §3. Sort order: red, amber, grey, green; inside each colour, most minutes above the limit first.

## 6. Out of scope (written down on purpose)

Users, login and roles; email or push alerts; `.xlsx` import; importing Summer's old combined Excel sheet; a minimum temperature limit (freezing); time zones; translations (English only); deploying anywhere.
