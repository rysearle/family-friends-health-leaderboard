export type ProviderName = "whoop" | "oura" | "fitbit" | "garmin" | "apple";
export type Metric = "steps" | "workouts" | "sleep" | "hrv" | "rhr";

export type DayRow = {
  day: string;
  steps?: number | null;
  workout_minutes?: number | null;
  /** Sessions over the limit, left out of the minutes. */
  long_workouts?: number | null;
  sleep_minutes?: number | null;
  hrv?: number | null;
  rhr?: number | null;
};
export type Member = {
  id: string; name: string; email: string | null; session_version: number; timezone: string;
  shape?: number | null; colour?: number | null;
  /** Missing until the column is added. */
  weekly_email?: boolean;
  share_steps: boolean; share_sleep: boolean; share_hrv: boolean; share_rhr: boolean;
};
