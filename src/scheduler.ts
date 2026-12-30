// VK timestamps are Unix seconds. Moscow currently uses UTC+03:00 year-round.
const DAY = 86400;
const OFFSET = 3 * 3600;
const MAX_TIMESTAMP = 253402289999; // Keep calendar arithmetic within year 9999.
function validate(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_TIMESTAMP) {
    throw Error("Invalid Unix timestamp (seconds)");
  }
}
function localDay(value: number): number {
  return Math.floor((value + OFFSET) / DAY);
}
export interface Schedule { intervalDays:number; weekdays:[number,number]; weekends:[number,number] }
export const defaultSchedule:Schedule={intervalDays:2,weekdays:[1095,1200],weekends:[720,1080]};
function windowFor(day: number, schedule:Schedule): [number, number] {
  const weekday = ((day + 4) % 7 + 7) % 7;
  return weekday === 0 || weekday === 6 ? schedule.weekends : schedule.weekdays;
}

/**
 * Select a future minute, inclusive of both window endpoints.
 * Start two Moscow calendar days after the latest published or scheduled post.
 * If that date is stale, use the earliest available date on or after today.
 * With no history, start today. Never return now or a past timestamp.
 * Inject random for reproducible tests; caller persists the chosen slot.
 */
export function nextPublication(
  timestamps: readonly number[],
  now = Math.floor(Date.now() / 1000),
  random: () => number = Math.random,
  schedule:Schedule=defaultSchedule,
): number {
  validate(now);
  if(!Number.isSafeInteger(schedule.intervalDays)||schedule.intervalDays<1||![schedule.weekdays,schedule.weekends].every(w=>w.length===2&&w.every(n=>Number.isInteger(n)&&n>=0&&n<1440)&&w[0]<=w[1])) throw Error("Invalid schedule");
  let latest: number | undefined;
  for (const value of timestamps) {
    validate(value);
    if (latest === undefined || value > latest) latest = value;
  }
  let day = Math.max(localDay(now), latest === undefined ? localDay(now) : localDay(latest) + schedule.intervalDays);
  let [start,end] = windowFor(day,schedule);
  let midnight = day * DAY - OFFSET;
  start = Math.max(start, Math.floor((now - midnight) / 60) + 1);
  if (start > end) {
    day++;
    midnight = day * DAY - OFFSET;
    [start,end] = windowFor(day,schedule);
  }
  const r = random();
  if (!Number.isFinite(r) || r < 0 || r >= 1) throw Error("Random source must return a value in [0,1)");
  const result = midnight + (start + Math.floor(r * (end - start + 1))) * 60;
  validate(result);
  return result;
}
