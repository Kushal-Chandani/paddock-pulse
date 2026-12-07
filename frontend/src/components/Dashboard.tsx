"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CarPanel } from "@/components/CarPanel";
import { ChannelGrid } from "@/components/ChannelGrid";
import { EventLog } from "@/components/EventLog";
import { HealthPanel } from "@/components/HealthPanel";
import { DecisionPanel } from "@/components/DecisionPanel";
import { DemoGuide } from "@/components/DemoGuide";
import { EngineerPanel } from "@/components/EngineerPanel";
import { RaceOutlook, RivalTable, StrategyPanel } from "@/components/StrategyPanel";
import { RaceTimeline } from "@/components/RaceTimeline";
import { TimingTower } from "@/components/TimingTower";
import { TrackMap } from "@/components/TrackMap";
import {
  LapTimeChart,
  LapTrendChart,
  LiveTraceChart,
  TREND_GROUPS,
  TrendChart,
  WeatherChart,
} from "@/components/charts/DashboardCharts";
import { AnomalyScoreChart, FailureForecastChart } from "@/components/charts/HealthCharts";
import { OutlookChart } from "@/components/charts/StrategyCharts";
import { useDashboardData } from "@/hooks/useDashboardData";
import { useCombinedDecision } from "@/hooks/useCombinedDecision";
import { useRaceStream } from "@/hooks/useRaceStream";
import { useTelemetryHistory } from "@/hooks/useTelemetryHistory";
import { api } from "@/lib/api";
import { flagStyle, formatRaceTime } from "@/lib/format";
import { STATUS_STYLE } from "@/lib/health";
import { ACTION_STYLE } from "@/lib/strategy";
import type { ChannelSpec, Scenario } from "@/lib/types";

const SPEEDS = [1, 10, 30, 60, 120, 300, 600];

function Panel({ title, children, className = "" }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded border border-zinc-800 bg-zinc-900 p-3 ${className}`}>
      {title && <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">{title}</h2>}
      {children}
    </section>
  );
}

export function Dashboard() {
  const history = useTelemetryHistory();
  const stream = useRaceStream({ hz: 10, onMessage: history.ingest });
  const { status, info, frame, race, events } = stream;
  const { track, laps, lapTimes, weather, health, strategy } = useDashboardData(status, info);
  const combined = useCombinedDecision(status);

  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [specs, setSpecs] = useState<ChannelSpec[]>([]);
  const [selected, setSelected] = useState("");
  const [speed, setSpeed] = useState(60);
  const [error, setError] = useState<string | null>(null);
  // undefined = follow the focus car's class
  const [towerSel, setTowerSel] = useState<string | null | undefined>(undefined);
  const [trendIds, setTrendIds] = useState(["temps", "press", "vib"]);

  useEffect(() => {
    Promise.all([api.scenarios(), api.channels()])
      .then(([sc, ch]) => {
        setScenarios(sc);
        setSpecs(ch);
        setSelected((cur) => cur || sc.find((s) => s.id === "lm24-cooling-leak-sc")?.id || sc[0]?.id || "");
      })
      .catch((e: Error) => setError(`Backend not reachable (${e.message}). Start it on port 8000.`));
  }, []);

  const run = useCallback(async (fn: () => Promise<unknown>) => {
    try {
      setError(null);
      await fn();
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  const specByName = useMemo(() => Object.fromEntries(specs.map((s) => [s.name, s])), [specs]);
  const focusCar = info?.focus_car.car;
  const towerClass = towerSel === undefined ? (info?.focus_car.class ?? null) : towerSel;
  const flag = flagStyle(race?.flag);
  const standings = race?.standings ?? [];
  const failureT = frame?.failure?.t ?? null;
  const selectedScenario = scenarios.find((s) => s.id === selected);

  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-3 p-3 text-zinc-100">
      {/* ---------------------------------------------------------- header */}
      <header className="flex flex-wrap items-center gap-3">
        <div className="mr-2">
          <h1 className="text-lg font-bold leading-tight">Paddock Pulse</h1>
          <p className="text-[11px] text-zinc-500">AI race engineer · live dashboard</p>
        </div>
        {status && (
          <>
            <span className="font-mono text-3xl tabular-nums" data-testid="race-time">
              {formatRaceTime(status.t)}
            </span>
            <span className={`rounded px-2 py-1 text-xs font-bold ${flag.className}`} data-testid="flag">
              {flag.label}
            </span>
            {race?.weather && (
              <span className="text-xs text-zinc-300">
                Air {race.weather.air_temp_c.toFixed(1)}°C · Track {race.weather.track_temp_c.toFixed(1)}°C ·{" "}
                {race.weather.raining ? (
                  <b className="text-sky-300">RAIN {race.weather.rain_intensity}</b>
                ) : (
                  "dry"
                )}{" "}
                · {race.weather.humidity_pct.toFixed(0)}% RH
              </span>
            )}
            {health && (
              <span
                className={`rounded px-2 py-1 text-xs font-bold ${STATUS_STYLE[health.status].className}`}
                data-testid="header-health"
                title="Predictive maintenance status of our car"
              >
                {STATUS_STYLE[health.status].icon} HEALTH {STATUS_STYLE[health.status].label}
              </span>
            )}
            {strategy && strategy.recommendation.action !== "NONE" && (
              <span
                className={`rounded px-2 py-1 text-xs font-bold ${ACTION_STYLE[strategy.recommendation.action].className}`}
                data-testid="header-strategy"
                title={strategy.recommendation.headline}
              >
                {ACTION_STYLE[strategy.recommendation.action].icon} STRATEGY{" "}
                {ACTION_STYLE[strategy.recommendation.action].label}
              </span>
            )}
          </>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <select
            aria-label="Scenario"
            className="max-w-[260px] rounded bg-zinc-800 px-2 py-1 text-xs"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            title={selectedScenario?.description}
          >
            {scenarios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <button
            className="rounded bg-sky-700 px-3 py-1 text-xs font-semibold hover:bg-sky-600 disabled:opacity-40"
            disabled={!selected}
            onClick={() => run(() => api.startSession({ scenario_id: selected, speed }))}
          >
            Start
          </button>
          <button
            className="rounded bg-zinc-700 px-3 py-1 text-xs hover:bg-zinc-600 disabled:opacity-40"
            disabled={!status}
            onClick={() => run(() => api.control(status?.playing ? "pause" : "play"))}
          >
            {status?.playing ? "Pause" : "Play"}
          </button>
          <select
            aria-label="Replay speed"
            className="rounded bg-zinc-800 px-2 py-1 text-xs"
            value={speed}
            onChange={(e) => {
              const v = Number(e.target.value);
              setSpeed(v);
              if (status) run(() => api.control("speed", v));
            }}
          >
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s}x
              </option>
            ))}
          </select>
          <span className={`h-2 w-2 rounded-full ${stream.connected ? "bg-green-500" : "bg-red-500"}`} title={stream.connected ? "stream connected" : "stream disconnected"} data-testid="conn" />
          <Link href="/console" className="text-[11px] text-zinc-500 underline">
            debug console
          </Link>
        </div>
      </header>

      {error && <div className="rounded border border-red-600 bg-red-950 p-2 text-sm">{error}</div>}
      {combined.error && <div className="rounded border border-amber-700 bg-amber-950 p-2 text-sm" role="alert">{combined.error}</div>}

      {!status && !error && (
        <Panel title="Guided demos">
          <p className="mb-3 text-xs text-zinc-400">Choose a short walkthrough to start a replay with a useful speed and suggested checkpoints.</p>
          <DemoGuide onStart={(scenarioId, demoSpeed) => {
            setSelected(scenarioId);
            setSpeed(demoSpeed);
            void run(() => api.startSession({ scenario_id: scenarioId, speed: demoSpeed }));
          }} />
          <p className="mt-3 text-xs text-zinc-500">Or choose a scenario from the header and press <b>Start</b> for manual control.</p>
          {selectedScenario && <p className="mt-1 text-xs text-zinc-500">{selectedScenario.description}</p>}
        </Panel>
      )}

      {status && info && (
        <>
          <Panel>
            <RaceTimeline
              info={info}
              t={status.t}
              laps={laps}
              weather={weather}
              failureT={failureT}
              health={health?.history}
              onSeek={(t) => run(() => api.control("seek", t))}
            />
          </Panel>

          {frame?.failure && (
            <div className="rounded border border-red-600 bg-red-950 p-2 text-sm font-semibold">
              #{focusCar} FAILURE at {formatRaceTime(frame.failure.t)} - {frame.failure.mode}
            </div>
          )}

          {/* ---------------------------------------- predictive maintenance */}
          <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-[1.3fr_1fr_1fr]">
            <Panel title={`Predictive maintenance - #${focusCar}`} className="lg:col-span-2 2xl:col-span-1">
              <HealthPanel health={health} />
            </Panel>
            <Panel>
              <AnomalyScoreChart health={health} />
            </Panel>
            <Panel>
              <FailureForecastChart health={health} />
            </Panel>
          </div>

          {/* ---------------------------------------------------- strategy */}
          <Panel title={`Combined decision - #${focusCar}`}>
            <DecisionPanel decision={combined.decision} busy={combined.busy} onVerdict={combined.submitVerdict} />
          </Panel>
          <Panel title={`AI race engineer - #${focusCar}`}>
            <EngineerPanel key={status.session_id} t={status.t} />
          </Panel>

          <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-[1.3fr_1fr_1fr]">
            <Panel title={`Strategy - #${focusCar} (${info.focus_car.class})`} className="lg:col-span-2 2xl:col-span-1">
              <StrategyPanel strategy={strategy} />
            </Panel>
            <Panel title="Race outlook and rival pit windows">
              <div className="space-y-3">
                <RaceOutlook strategy={strategy} />
                <RivalTable strategy={strategy} />
              </div>
            </Panel>
            <Panel>
              <OutlookChart strategy={strategy} />
            </Panel>
          </div>

          {/* ------------------------------------------- map / car / tower */}
          <div className="grid gap-3 xl:grid-cols-[1.25fr_0.8fr_1.1fr]">
            <Panel title={`${info.track.name} - live positions`}>
              <TrackMap track={track} standings={standings} focusCar={focusCar} flag={race?.flag} classFilter={null} />
            </Panel>
            <Panel title={`#${focusCar} ${info.focus_car.team}`}>
              <CarPanel frame={frame} focus={race?.focus ?? null} specs={specs} />
            </Panel>
            <Panel title="Timing">
              <TimingTower standings={standings} focusCar={focusCar} classFilter={towerClass} onClassChange={setTowerSel} />
            </Panel>
          </div>

          {/* ------------------------------------------------ live charts */}
          <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-4">
            <Panel>
              <LiveTraceChart buffer={history.trace} version={history.version} />
            </Panel>
            {trendIds.map((id, slot) => {
              const group = TREND_GROUPS.find((g) => g.id === id)!;
              return (
                <Panel key={slot}>
                  <select
                    aria-label={`Trend chart ${slot + 1}`}
                    className="mb-1 rounded bg-zinc-800 px-1 py-0.5 text-[11px]"
                    value={id}
                    onChange={(e) => setTrendIds((ids) => ids.map((x, j) => (j === slot ? e.target.value : x)))}
                  >
                    {TREND_GROUPS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                  </select>
                  <TrendChart buffer={history.trend} version={history.version} group={group} specs={specByName} />
                </Panel>
              );
            })}
          </div>

          {/* ---------------------------------------- lap-level analysis */}
          <div className="grid gap-3 lg:grid-cols-3">
            <Panel>
              {focusCar && <LapTimeChart lapTimes={lapTimes} standings={standings} focus={focusCar} />}
            </Panel>
            <Panel>
              <LapTrendChart laps={laps} specs={specByName} />
            </Panel>
            <Panel>
              <WeatherChart weather={weather} />
            </Panel>
          </div>

          {/* -------------------------------------------- health + events */}
          <div className="grid gap-3 lg:grid-cols-[1.6fr_1fr]">
            <Panel title="System health - all sensors (classic thresholds)">
              <ChannelGrid specs={specs} channels={frame?.channels ?? null} />
            </Panel>
            <Panel title="Race events">
              <EventLog events={events} focusCar={focusCar} />
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
