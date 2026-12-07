# paddock-pulse

An AI race engineer for endurance racing. It combines **predictive maintenance**, **race intelligence** and **strategy** in one assistant that explains its recommendations.

```
paddock-pulse/
├── backend/    Python 3.12+ · FastAPI · NumPy/pandas · OpenAI race engineer
└── frontend/   Next.js 16 · React 19 · TypeScript · Tailwind 4
```

## Data: what is real and what is simulated

| Data | Source | Real? |
|---|---|---|
| Every lap of every car (62 cars, 24h): lap and sector times, pit stops, drivers, flags (green / safety car / FCY) | FIA WEC official timing (Al Kamel Systems), via the open [MotorsportDB](https://github.com/tobi/imsa_data) CSVs | ✅ real |
| Trackside weather (air and track temperature, humidity, wind, rain intensity) | same | ✅ real |
| Final classification and retirements | same | ✅ real |
| Circuit layout (13,627 m centre-line), corner names, pit lane | [OpenStreetMap relation 2126739](https://www.openstreetmap.org/relation/2126739), © OpenStreetMap contributors, ODbL | ✅ real (stored in `backend/app/tracks/le-mans.json`) |
| Reference speed profile (where the car brakes and how fast it corners) | computed from the real track curvature with a simple lap-time simulation | 🔧 derived from real geometry |
| On-board sensors of "our" car: temperatures, pressures, vibration, tyres, brakes, ERS, energy | **simulated**; teams never publish this | 🔧 synthetic, driven by the real laps/stints/weather |
| Faults (cooling leak, gearbox wear, …) | injected by scenarios, with hidden ground truth | 🔧 synthetic |
| Predictive-maintenance model (`backend/app/pm/model.json`) | trained on **Le Mans 2023** only (14 Hypercars, plus synthetic rain and fault runs); every scenario replays **2024**, so 2024 is an unseen test race | 🧠 learned |
| Strategy priors (`backend/app/strategy/priors.json`): pit loss under green / SC / FCY, stint lengths, SC/FCY rate and durations, how teams react to them, fuel effect | measured on the real **Le Mans 2023** timing (Hypercar) | 🧠 learned |
| Rain forecast feed used by the strategy engine | **simulated** from the real 2024 rain record with lead-time dependent error (no archive of the real forecasts exists) | 🔧 synthetic |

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
uv run pytest                          # 169 tests (~70 s; the Phase 3+4 real-data checks are ~45 s)
uv run pytest --cov=app                # with coverage report
uv run pytest -m "not realdata"        # only fast unit tests (no download needed)
uv run ruff check . && uv run ruff format --check .

# frontend: unit/component tests, types, lint, production build
cd frontend
npm test                               # 67 tests
npm run typecheck
npm run lint
npm run build
```

---

## Phases

| # | Phase | Status |
|---|---|---|
| 1 | Real-data race replay + car/sensor simulator + fault injection + live API + console | ✅ done |
| 2 | Live dashboard (charts, timing tower, track map, weather) | ✅ done |
| 3 | Predictive maintenance (multivariate anomaly detection, fault classification, time-to-failure) | ✅ done |
| 4 | Strategy engine (rival models, safety-car/rain probability, Monte Carlo) | ✅ done |
| 5 | Combined decision engine (technical and strategy in one cost model, human approval) | ✅ done |
| 6 | AI race engineer agent (**OpenAI GPT-6 Luna** + tools + retrieval over race history) | ✅ done |
| 7 | Learning loop, evaluation, demo polish | ✅ done |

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

### Phase 2: what to check

Open http://localhost:3000 (the Phase 1 console is still at `/console`). Start **"Cooling leak meets a safety car"** at 120x.

1. **Race timeline** (top bar): safety-car and FCY periods, rain and our pit stops appear **only once they have happened**. Click anywhere on it to jump in time.
2. **Track map**: the real Circuit de la Sarthe with named corners. All 62 cars are placed from real timing, coloured by class, with #6 highlighted. Cars in the pits are listed underneath. Jump to ~6:45: the map gets a yellow **SAFETY CAR** border and you can see the field bunch up behind the safety cars.
3. **Car panel**: driver, class position, gap ahead, last lap, speed/gear/RPM/ERS, energy and tyre bars, and a four-corner tyre/brake view with threshold colouring.
4. **Timing tower**: class tabs, gaps, intervals, last lap, pit count, PIT and RETIRED status.
5. **Live charts**:
   - Live trace (speed, throttle and brake over the last 2 minutes; use 1–10x to see a lap's detail).
   - Three 45-minute trend charts; pick any group from each chart's dropdown.
   - Lap times of #6 against the class leader and the cars ahead and behind (green laps only; outliers above 107% removed).
   - Per-lap sensor trend with warn/alarm lines.
   - Real weather history.
6. In the cooling scenario, set the per-lap trend to **Coolant pressure**. The decline is visible from about lap 95. The classic threshold alarms in "System health" only turn red at ~7:27, three minutes before the failure at 7:30. Closing that gap is Phase 3's job.
7. Seek backwards and forwards. The charts refill from history and nothing from the future appears.

To rebuild the track geometry from OpenStreetMap (not normally needed): `uv run python -m app.data.track_geometry`

### Phase 3: what to check

How it works (all in `backend/app/pm/`). The monitor only sees telemetry and timing, never the hidden fault truth.

1. **Healthy-behaviour model**: for every completed lap, 22 sensor signals (lap averages) are predicted from the lap's context: pace, the previous laps' pace, weather, throttle/speed/rpm, tyre compound and age. Each signal has its own ridge regression.
2. **Anomaly score**: the differences between measured and predicted values are standardised, smoothed over laps (multivariate EWMA), and combined into one score (Hotelling T²) that knows which sensors normally move together. The watch and alert thresholds come from laps of cars the model was *not* fitted on. A warning needs 2 consecutive laps above the alert threshold.
3. **Diagnosis**: each fault type has a learned pattern (which sensors move, how far, and how that depends on engine load). The anomaly is matched against every pattern. Anything that matches no pattern is reported as "unknown". The sensor-drift pattern is flagged as a likely sensor fault, not a mechanical one.
4. **Time to failure**: the matched fault's strength, lap by lap, is fitted with a learned growth curve and extrapolated to the strength at which that part failed in training. You get a predicted failure time with a range.

```bash
cd backend
uv run python -m app.pm.evaluate        # scores every scenario against the hidden truth (~20 s)
uv run python -m app.pm.train           # optional: retrain from Le Mans 2023 (~1 min); writes app/pm/model.json
```

Evaluation on the unseen 2024 race (from `app.pm.evaluate`):

| Scenario | AI warning before failure | Classic threshold alarm before failure | Diagnosis | Predicted failure time: mean error / interval contains truth |
|---|---|---|---|---|
| Cooling leak + safety car | **1h15** | 11 min | cooling leak ✅ | 6% / 100% |
| Gearbox bearing (night, rain) | **2h47** | 1h19 | gearbox ✅ | 10% / 87% |
| Brake disc FR | **1h42** | 25 min | brake ✅ | 3% / 100% |
| Hybrid battery heat | **1h19** | 15 min | hybrid ✅ | 6% / 100% |
| Slow puncture RL | **12 min** | 7 min | puncture ✅ | a few minutes / 100% |
| Sensor drift (no real fault) | warning, flagged as **sensor fault**, never critical | none | sensor drift ✅ | no failure predicted ✅ |
| Clean race, full 24 h | **0 false warnings** (night rain and safety cars included) | | | |

In the UI (http://localhost:3000), start **"Cooling leak meets a safety car"** at 10x:

1. A new **Predictive maintenance** row: status (OK / WATCH / WARNING / CRITICAL), a one-line summary, predicted failure time with its range, likely causes with probabilities, the sensors that deviate most from the healthy model (actual vs expected, in σ), and a comparison with classic thresholds. The header shows a HEALTH chip, and the race timeline gets an AI-health strip.
2. At ~5:15 the status is OK. Jump to **6:20**: WARNING, "Cooling system leak, failure predicted in ~1h20". Coolant pressure is only 0.13 bar below what the model expects (2.10 vs 2.23), far above the 1.6 bar classic threshold, but that is −38σ for this sensor. The classic thresholds still show OK.
3. Jump to **7:10**, in the real safety car: CRITICAL, "failure in ~20 min, expected at 07:30:55" (the hidden truth is 07:30:00). The **Failure forecast** chart shows the prediction settling over the laps.
4. After 7:30 the car stops and the panel reads "Predictive warning 1h 05m before the first classic threshold alarm".
5. Try **"False alarm: coolant sensor drift"**: WARNING, but described as a likely sensor fault, with no failure prediction and never CRITICAL.
6. Try **"Gearbox bearing wear at night"**: no false alarm through the long night rain, then a gearbox diagnosis about 2h45 before the failure.

### Phase 4: what to check

How it works (all in `backend/app/strategy/`). Everything uses only what a team knows at time t: real timing up to t, our car's telemetry, the flag, and the forecast feed. It never reads timing after t (a test changes every lap after t and checks that nothing moves) and never sees the hidden fault truth.

1. **Priors from history** (`priors.py`, from Le Mans 2023): what a stop costs in time against the field under green (~69 s), FCY (~24 s) and safety car (~60 s, with a long tail). That last one is a real Le Mans effect: with three safety-car trains, cars often queue at the closed pit exit. Also: stints (~12 laps), refuelling (~1 s per lap of energy), fuel burn (laps get 0.21 s faster through a stint; tyre age has no measurable effect), SC/FCY rate and durations, and how often teams pit under SC/FCY.
2. **Rival models** (`field.py`): each rival's pace, its stint so far in "energy laps" (a safety-car lap uses about a quarter of a green lap's energy), how far its tank goes (from its own earlier stints this race, shrunk to the prior), and from that its next pit lap with a range.
3. **SC/FCY probability** (`hazard.py`): the 2023 rate updated with this race (Gamma-Poisson); while one is running, how long it will probably last.
4. **Rain** (`rain.py`): a forecast ensemble, reissued every 10 min.
5. **Monte Carlo** (`simulator.py`, `engine.py`): 300 possible futures (SC/FCY, rain, lap-time noise, stint lengths, pit losses) for the next 3 hours. Every class car is simulated lap by lap; our car is simulated once per option ("box this lap", "box in k laps", "stay out to the end of the energy window") with the same random numbers. Outcome = laps of progress minus the share of the next stop still owed. You get the expected gain, an 80% range, the chance it beats the plan and the expected class position, plus a recommendation with its reasons. It is advisory only.

```bash
cd backend
uv run python -m app.strategy.evaluate          # back-test on 2024 (~90 s; --quick for ~35 s)
uv run python -m app.strategy.priors            # optional: re-learn priors from 2023 (~3 s)
```

Back-test on the unseen 2024 race (priors from 2023 only):

| Check | Result |
|---|---|
| Rival next-stop prediction, green until the stop (1461 predictions) | mean error **1.96 laps**, within 1 lap **68%**, range covers 77% (naive "last stop + 12 laps": 2.26 laps) |
| Rival next-stop prediction, all (incl. SC/FCY in between) | mean error **2.92 laps** (naive 3.98) |
| SC/FCY count | 8 happened; the 2023 rate predicted 6.6 |
| Pit loss 2023 vs 2024 (median) | green 69 vs 65 s · SC 60 vs 72 s · FCY 24 vs 21 s |
| Rain forecast feed, "rain in the next hour" | Brier 0.02 (climatology 0.25, persistence 0.19); synthetic feed, so only a sanity check |
| "Box this lap?" vs what the real teams did (216 decisions at every SC/FCY and at fixed green moments, 23 cars) | **83% agreement**. Here our car's energy is estimated from timing, because the synthetic energy sensor would leak the real stop. |

In the UI (http://localhost:3000):

1. Start **"Strategy: FCY pit window (#2 Cadillac)"** at 1x (it starts at 3:15). There is a new **Strategy** row: the call (STAY OUT / BOX THIS LAP / BOX EARLY) with confidence and reasons, every option with its outcome range, pit loss now, SC/FCY and rain odds, our energy, rivals with predicted stops, and an outlook chart. The header shows a STRATEGY chip.
2. At ~3:15: STAY OUT (green: a stop costs ~68 s, 4.9 laps of energy left).
3. Jump to **3:25:45**, when the real FCY appears: **BOX THIS LAP**, "+29 s vs staying out, better in ~80% of futures", because a stop costs ~24 s under FCY instead of ~68 s.
4. Jump to ~3:37 (after the stop): a full tank (11.2 laps) and STAY OUT.
5. In **"Cooling leak meets a safety car"**, jump to 6:42 (real safety car): strategy alone may say STAY OUT because #6 has just pitted. The **Combined decision** panel now considers the cooling-leak prognosis and repair cost together with that strategy call.
6. Open "Assumptions and data sources" under the options to see everything that was assumed.

### Phase 5: what to check

The combined decision engine is in `backend/app/decision/`. It combines the Phase 3 public health assessment with the Phase 4 pit options. For each stop it prices the strategy result, repair time, and probability-weighted failure cost. It also compares repairing at a stop with staying out to the finish. Without a confirmed failure risk, the strategy call remains in control. Unknown anomalies are inspected at a stop; suspected sensor faults do not trigger a technical pit call. The engine reads no hidden fault truth or future timing. Repair and failure costs are estimates and are exposed by `/api/decision/costs`.

```bash
cd backend
uv run pytest tests/test_decision_unit.py tests/test_decision_engine.py
uv run pytest tests/test_decision_realdata.py   # requires downloaded Le Mans data
uv run python -m app.decision.evaluate --quick  # follow-the-calls back-test
```

Quick back-test on the real 2024 replay: the combined calls saved all 5 cars in failure scenarios (4 would also have been saved by classic threshold alarms), with 1 extra stop and 0 technical box calls in scenarios without a failure. The sensor-drift scenario produced no stop override.

In the dashboard, start **"Cooling leak meets a safety car"** and inspect **Combined decision** as the race advances. Around 6:15 the engine should recommend repairing at the planned stop, with approval required. Around 7:03, if the car has not been repaired and the planned stop is too late, it should recommend boxing earlier. Review the option cost and failure risk, then approve or reject; the verdict is logged for that session and hidden when seeking to an earlier race time. Healthy and sensor-drift scenarios should follow strategy without an unnecessary technical stop.

### Phase 6: AI race engineer

Copy `backend/.env.example` to `backend/.env`, add your `OPENAI_API_KEY`, and restart the backend. The local `.env` is ignored by Git. The model defaults to `gpt-6-luna`; the key is sent only in the backend's OpenAI Authorization header and is never sent to the browser. The agent uses read-only function tools for live race state, predictive maintenance, pit strategy, combined decisions, and retrieval over prior official timing and learned 2023 strategy priors. Answers include source references. It cannot change the replay or approve a decision.

In the dashboard, start any scenario and ask the **AI race engineer** questions such as “What is happening with our car right now?”, “Should we pit now? Explain the risks.”, or “How have safety-car pit stops compared historically?” The answer is tied to the replay time when submitted. If the key is not configured, the panel explains how to set it. OpenAI is called only when a user submits a question.

```bash
cd backend
uv run pytest tests/test_agent.py tests/test_api.py
```

### Phase 7: feedback, evaluation, and demos

Rate each race engineer answer as **Helpful** or **Not useful**. Ratings, the question and answer, replay time, scenario, model, tools, and optional comment are appended to the local ignored file `backend/data/agent-feedback.jsonl`; they are not sent back to OpenAI or used to change the model automatically. Review the aggregate and low-rated examples with:

```bash
cd backend
uv run python -m app.agent.review_feedback
```

Run the live-agent evaluation against the configured OpenAI model and downloaded replay data:

```bash
uv run python -m app.agent.evaluate                  # four grounded tool-use cases at 06:30
uv run python -m app.agent.evaluate --limit 1         # quick one-case smoke check
uv run python -m app.agent.evaluate --time 24000      # evaluate at 06:40 replay time
```

The JSON report checks that each case invokes the expected read-only tool, cites returned evidence, answers, and uses the requested replay snapshot. Each run makes one OpenAI request per case. The dashboard also offers guided presets for the cooling-risk, FCY strategy, and clean-race demos, with a suggested replay speed and checkpoints.

```bash
uv run pytest tests/test_feedback.py tests/test_agent.py tests/test_api.py
```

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
| `lm24-strategy-fcy` | Healthy #2 Cadillac near the end of a stint when the real FCYs come out at ~3h25 / ~3h34 (strategy demo) |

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
| GET | `/api/session/track` | circuit centre-line, corner names, sectors, pit lane |
| GET | `/api/session/laps?t=` | #focus completed laps: sectors, stint, tyres, per-lap sensor summary |
| GET | `/api/session/laptimes?t=&class=` | lap times of all cars (or one class) |
| GET | `/api/session/weather?t=&step_s=` | real weather history up to t |
| GET | `/api/session/health?t=&history=` | predictive maintenance: status, anomaly score, diagnosis, time to failure, contributing sensors, classic comparison, per-lap history |
| GET | `/api/pm/model` | what the model is: training race, signals, thresholds, learned fault patterns |
| GET | `/api/session/strategy?t=` | strategy: pit loss now, SC/FCY and rain odds, rival pit predictions, Monte Carlo pit options, recommendation with reasons and assumptions |
| GET | `/api/strategy/priors` | what the strategy engine learned from 2023 |
| GET | `/api/decision/costs` | repair and failure cost assumptions used by Phase 5 |
| GET | `/api/session/decision?t=` | combined technical and strategy call with ranked costs and current approval |
| GET | `/api/session/decisions?t=` | approval/rejection history visible up to race time `t` |
| POST | `/api/session/decisions` | approve or reject the displayed proposal using its decision key |
| GET | `/api/agent/status` | OpenAI configuration readiness and model name (never the key) |
| POST | `/api/session/engineer` | ask OpenAI about the active race; uses read-only live and history tools |
| GET / POST | `/api/session/engineer/feedback` | aggregate local ratings / record one answer rating |
| GET | `/api/session/truth?t=` | hidden fault ground truth (debug) |
| WS | `/ws/stream?hz=10&truth=false` | live ticks: frame + events (+ standings every 1 s) |
