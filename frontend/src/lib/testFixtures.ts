import type { HealthAssessment } from "./types";

/** Shared test fixture: a healthy assessment, override any field. */
export const baseHealth = (extra: Partial<HealthAssessment> = {}): HealthAssessment => ({
  t: 23000,
  model: { trained_on: "wec-2023-le-mans-race", watch_threshold: 500, alert_threshold: 1000 },
  car_failed: false,
  status: "ok",
  lap: 100,
  scored_laps: 80,
  anomaly: { score: 20, watch: 500, alert: 1000 },
  contributors: [],
  diagnosis: [],
  unknown_probability: 0,
  prognosis: null,
  episode: null,
  classic: { level: "ok", channels: [], first_warn_t: null, first_alarm_t: null },
  history: [],
  ...extra,
});

