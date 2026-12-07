# paddock-pulse

An AI race engineer for endurance racing. It combines **predictive maintenance**, **race intelligence** and **strategy** in one assistant that explains its recommendations.

```
paddock-pulse/
├── backend/    Python 3.12+ · FastAPI · NumPy/pandas · (Gemini from Phase 6)
└── frontend/   Next.js 16 · React 19 · TypeScript · Tailwind 4
```

## Data: what is real and what is simulated

| Data | Source | Real? |
|---|---|---|
| Every lap of every car (62 cars, 24h): lap and sector times, pit stops, drivers, flags (green / safety car / FCY) | FIA WEC official timing (Al Kamel Systems), via the open [MotorsportDB](https://github.com/tobi/imsa_data) CSVs | ✅ real |
| Trackside weather (air and track temperature, humidity, wind, rain intensity) | same | ✅ real |
| Final classification and retirements | same | ✅ real |
| On-board sensors of "our" car: temperatures, pressures, vibration, tyres, brakes, ERS, energy | **simulated**; teams never publish this | 🔧 synthetic, driven by the real laps/stints/weather |
| Faults (cooling leak, gearbox wear, …) | injected by scenarios, with hidden ground truth | 🔧 synthetic |

Default race: **24 Hours of Le Mans 2024**, focus car **#6 Porsche Penske 963**. Le Mans 2023 is also downloaded, as historical data for later phases.
The data is downloaded by a script and is **not committed** to the repo.

---

## Setup (one time)

Prerequisites: Python 3.12+, [uv](https://docs.astral.sh/uv/), Node.js 20/22+.

```bash
# backend
cd backend
uv sync                              # creates .venv and installs everything
uv run python -m app.data.fetch      # downloads the real Le Mans 2024 + 2023 data (~6 MB)

# frontend
cd ../frontend
npm ci
```

## Run (two terminals)

```bash
# terminal 1 - backend  -> http://localhost:8000   (API docs: http://localhost:8000/docs)
cd backend
uv run uvicorn app.api.main:app --reload --port 8000

# terminal 2 - frontend -> http://localhost:3000
cd frontend
npm run dev
```

Open http://localhost:3000, pick a scenario and press **Start scenario**.

## Test

```bash
# backend: all tests (unit + real-data checks), lint
cd backend
uv run pytest                          # 79 tests
uv run pytest --cov=app                # with coverage report
uv run pytest -m "not realdata"        # only fast unit tests (no download needed)
uv run ruff check . && uv run ruff format --check .

# frontend: unit/component tests, types, lint, production build
cd frontend
npm test
npm run typecheck
npm run lint
npm run build
```

---

## Phases

| # | Phase | Status |
|---|---|---|
| 1 | Real-data race replay + car/sensor simulator + fault injection + live API + console | ✅ done |
| 2 | Live dashboard (charts, timing tower, track map, weather) | ⏳ next |
| 3 | Predictive maintenance (multivariate anomaly detection, fault classification, time-to-failure) | |
| 4 | Strategy engine (rival models, safety-car/rain probability, Monte Carlo) | |
| 5 | Combined decision engine (technical and strategy in one cost model, human approval) | |
| 6 | AI race engineer agent (**Gemini** + tools + retrieval over race history) | |
| 7 | Learning loop, evaluation, demo polish | |

### Phase 1: what to check

1. `uv run pytest` passes, including the `test_realdata.py` checks against the real race (Ferrari #50 wins on 311 laps, the safety-car periods, rain, and so on).
2. Backend: `GET /api/health` shows both datasets as `true`.
3. In the UI, start **"Cooling leak meets a safety car"** at 120x:
   - The race clock starts at 05:15:00, with the real Hypercar standings and #6 highlighted.
   - The event log shows real rival pit stops, driver changes and #6's lap times.
   - Around 06:37 the flag turns **SAFETY CAR** (this is real).
   - Coolant pressure slowly falls and pump vibration rises, while coolant **temperature never reaches its alarm**. That is the "threshold monitoring is too late" problem.
   - At **07:30:00** the car fails: status FAILED and it drops out of the standings.
   - Tick **"show hidden fault truth"** to see the real fault progress. Phases 3–6 never get to see this.
4. Try **"False alarm: coolant sensor drift"**. Only coolant temperature moves; pressure and vibration stay normal.

### Scenarios (`backend/app/scenarios/*.json`)

| id | What happens |
|---|---|
| `lm24-baseline` | Clean race, healthy sensors |
| `lm24-cooling-leak-sc` | Coolant leak from 5h30 → fails 7h30; a real safety car arrives at ~6h37 |
| `lm24-slow-puncture` | Rear-left slow puncture at 2h10 (25 min) |
| `lm24-gearbox-night` | Gearbox bearing wear from 13h (5 h to failure) |
| `lm24-brake-fr-late` | Front-right brake degradation from 19h |
| `lm24-hybrid-heat` | ERS battery overheating from 9h |
| `lm24-sensor-drift` | Sensor drift only (false alarm, no real problem) |

### API summary

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health`, `/api/datasets`, `/api/scenarios`, `/api/channels`, `/api/fault-types` | catalogues |
| POST | `/api/session` `{scenario_id, speed, start_at_s?, autoplay?}` | start a replay |
| POST | `/api/session/control` `{action: play\|pause\|seek\|speed, value?}` | control the replay |
| GET | `/api/session/frame?t=` | telemetry frame |
| GET | `/api/session/race?t=&class=` | standings, flag, weather |
| GET | `/api/session/events?t0=&t1=&scope=focus\|all` | race events |
| GET | `/api/session/telemetry?t0=&t1=&dt=&channels=` | history for charts |
| GET | `/api/session/truth?t=` | hidden fault ground truth (debug) |
| WS | `/ws/stream?hz=10&truth=false` | live ticks: frame + events (+ standings every 1 s) |
