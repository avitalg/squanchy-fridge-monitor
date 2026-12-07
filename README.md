# Squanchy Bakery · Fridge Monitor

Upload the weekly temperature logger files from all 12 branches and see, in one place and on a phone, which fridges are fine and which are not. It also answers the Ministry of Health inspector's question: _"When did this fridge go above 5°C, and for how long?"_

## Run it

You need **Node.js 22.18 or newer** (Node 24 recommended). Nothing else: the database is SQLite built into Node, and there are no accounts or paid services.

```bash
npm install
npm start
```

Open http://localhost:3000. The server also prints an address like `http://10.0.0.17:3000`: open that on a phone on the same Wi-Fi.

The first run creates `data/fridges.db` with Summer's 12 branches, their fridges and their loggers already set up.

### Or with Docker

```bash
docker compose up --build
```

Then open http://localhost:3000. Data is kept in a Docker volume. To reach it from a phone, use your laptop's Wi-Fi address with port 3000.

## Try it with the sample week

`sample-data/` holds one made-up week (14–20 Sept 2026) of logger files in five different layouts. Every problem from Summer's email is planted in them:

1. Go to **Upload** and choose every file in `sample-data/` at once.
2. Look at the preview. `export (3).csv` does not say which logger it came from: pick **TL-0702** for it.
3. Press **Save**, then open **Fridges**.

| Where                       | What you should see                                                     |
| --------------------------- | ----------------------------------------------------------------------- |
| Beersheba / Walk-in         | Red: above 5°C for 4 hours overnight                                    |
| Rishon LeZion / Cream cakes | Red: slowly warmed past 5°C on Monday morning (Summer's rows)           |
| Rishon LeZion / Dairy       | Amber: warming 1.3°C a day, still under 5°C                             |
| Jerusalem / Dairy           | Amber: no data for 2 h 15 m (Summer's rows)                             |
| Netanya / Dairy             | Amber: no data for 5 hours (battery)                                    |
| Haifa / Dairy               | Amber: ERR readings. The °F logger is shown in °C                       |
| Tel Aviv / Walk-in          | Green: the 9.4°C delivery spike is listed but not a problem             |
| Tel Aviv / Display 2        | Green: TL-0417 moved in on the 17th; its readings split between the two |
| Eilat / Dairy               | Grey: no file this week                                                 |

To regenerate the files: `npm run sample-data`.

## Develop

```bash
npm run dev        # server with reload on :3000, client with hot reload on :5173
npm test           # all tests (Vitest)
npm run lint       # ESLint + Prettier check
npm run typecheck  # TypeScript
```

| Setting   | Default           |
| --------- | ----------------- |
| `PORT`    | `3000`            |
| `DB_PATH` | `data/fridges.db` |

To start over, stop the app and delete `data/fridges.db`.

## Where things are

- [docs/SPEC.md](docs/SPEC.md): what it does and every rule (gaps, spikes, trends, units, dates).
- [docs/PLAN.md](docs/PLAN.md): stack, folder structure, database and API.
- [NOTES.md](NOTES.md): decisions, open questions for Summer, what's not done.
- [CLAUDE.md](CLAUDE.md): working rules for the AI coding assistant.
