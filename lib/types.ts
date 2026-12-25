export type ProviderName = "whoop" | "oura" | "garmin";
export type Metric = "steps" | "sleep" | "hrv" | "rhr" | "weight";
export const METRICS: Metric[] = ["steps", "sleep", "hrv", "rhr", "weight"];

export type DayRow = {
  day: string;
  steps?: number | null;
  sleep_minutes?: number | null;
  hrv?: number | null;
  rhr?: number | null;
  weight_kg?: number | null;
};
export type Member = {
  id: string; name: string; session_version: number; timezone: string;
  share_steps: boolean; share_sleep: boolean; share_hrv: boolean; share_rhr: boolean; share_weight: boolean;
};
