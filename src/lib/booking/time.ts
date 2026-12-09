export const BOOKING_TZ = "Australia/Sydney";

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
};

export function partsInZone(date: Date, timeZone = BOOKING_TZ): ZonedParts {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const bag: Record<string, string> = {};
  for (const part of dtf.formatToParts(date)) {
    if (part.type !== "literal") bag[part.type] = part.value;
  }
  let hour = Number(bag.hour);
  if (hour === 24) hour = 0;
  const weekday = WEEKDAY_INDEX[bag.weekday] ?? 0;
  return {
    year: Number(bag.year),
    month: Number(bag.month),
    day: Number(bag.day),
    hour,
    minute: Number(bag.minute),
    second: Number(bag.second),
    weekday,
  };
}

/** Wall-clock time in `timeZone` as a UTC instant. */
export function zonedToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone = BOOKING_TZ,
): Date {
  let utc = Date.UTC(year, month - 1, day, hour, minute, 0);
  for (let i = 0; i < 4; i++) {
    const got = partsInZone(new Date(utc), timeZone);
    const gotAsUtc = Date.UTC(got.year, got.month - 1, got.day, got.hour, got.minute, got.second);
    const want = Date.UTC(year, month - 1, day, hour, minute, 0);
    const diff = want - gotAsUtc;
    if (diff === 0) break;
    utc += diff;
  }
  return new Date(utc);
}

export function addWeeks(start: Date, weeks: number, timeZone = BOOKING_TZ) {
  const parts = partsInZone(start, timeZone);
  const next = addDays(parts.year, parts.month, parts.day, weeks * 7);
  return zonedToUtc(next.year, next.month, next.day, parts.hour, parts.minute, timeZone);
}

export function addDays(year: number, month: number, day: number, days: number) {
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  return {
    year: utc.getUTCFullYear(),
    month: utc.getUTCMonth() + 1,
    day: utc.getUTCDate(),
  };
}

export function ymd(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseYmd(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export function formatTime(date: Date, timeZone = BOOKING_TZ) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatDay(date: Date, timeZone = BOOKING_TZ) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(date);
}

/** Full clinic date for the club email, e.g. Thursday, 3 December 2026. */
export function formatClinicDay(year: number, month: number, day: number, timeZone = BOOKING_TZ) {
  const at = zonedToUtc(year, month, day, 16, 0, timeZone);
  return new Intl.DateTimeFormat("en-AU", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(at);
}

export function formatWhen(date: Date, timeZone = BOOKING_TZ) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function todayInZone(now = new Date(), timeZone = BOOKING_TZ) {
  const parts = partsInZone(now, timeZone);
  return { year: parts.year, month: parts.month, day: parts.day };
}

/** Thursday of the Monday–Sunday week that contains this date. */
export function thursdayOfWeek(parts: { year: number; month: number; day: number }, timeZone = BOOKING_TZ) {
  const noon = zonedToUtc(parts.year, parts.month, parts.day, 12, 0, timeZone);
  const weekday = partsInZone(noon, timeZone).weekday;
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  return addDays(parts.year, parts.month, parts.day, mondayOffset + 3);
}

/** The Thursday clinic, 4–5 pm. This Thursday until 5 pm, otherwise the next one. */
export function nextClinicStart(now = new Date(), timeZone = BOOKING_TZ) {
  const parts = partsInZone(now, timeZone);
  let thursday = thursdayOfWeek(parts, timeZone);
  const end = zonedToUtc(thursday.year, thursday.month, thursday.day, 17, 0, timeZone);
  if (now.getTime() > end.getTime()) thursday = addDays(thursday.year, thursday.month, thursday.day, 7);
  const at = zonedToUtc(thursday.year, thursday.month, thursday.day, 16, 0, timeZone);
  return { at, label: `${formatDay(at, timeZone)} · 4–5 pm` };
}

/** Club scholarship year: 1 September through 31 August. */
export function scholarshipYear(now = new Date(), timeZone = BOOKING_TZ) {
  const parts = partsInZone(now, timeZone);
  const startYear = parts.month >= 9 ? parts.year : parts.year - 1;
  return {
    label: `1 Sep ${startYear} – 31 Aug ${startYear + 1}`,
    start: zonedToUtc(startYear, 9, 1, 0, 0, timeZone).toISOString(),
    end: zonedToUtc(startYear + 1, 9, 1, 0, 0, timeZone).toISOString(),
  };
}

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function weekdayName(weekday: number) {
  return WEEKDAY_NAMES[weekday] ?? "";
}

export function formatMoney(cents: number, currency = "AUD") {
  const whole = cents % 100 === 0;
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(cents / 100);
}

export function minutesLabel(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
