/** How many non-overlapping lessons fit in one window, with the gap after each lesson. */
export function spotsInWindow(startMinute: number, endMinute: number, duration: number, buffer: number) {
  const usable = endMinute - startMinute;
  if (duration <= 0 || usable < duration) return 0;
  const step = duration + Math.max(0, buffer);
  return Math.floor((usable - duration) / step) + 1;
}

/** The day still has room when fewer than half the spots are taken. */
export function dayIsUnfilled(booked: number, spots: number) {
  return spots > 0 && booked * 2 < spots;
}

/** Tomorrow only. 10% through the day, 20% from 6 pm the night before. Groups stay full price until included. */
export const NEXT_DAY_PERCENT = 10;
export const NIGHT_BEFORE_PERCENT = 20;
export const NIGHT_BEFORE_HOUR = 18;
export const DEALS_INCLUDE_GROUPS = false;

export function dealPercent(args: {
  startMs: number;
  nowMs: number;
  startDay: { year: number; month: number; day: number };
  today: { year: number; month: number; day: number };
  tomorrow: { year: number; month: number; day: number };
  hour: number;
  capacity: number;
  listCents: number;
}) {
  if (args.listCents <= 0) return 0;
  if (args.capacity > 1 && !DEALS_INCLUDE_GROUPS) return 0;
  if (args.startMs <= args.nowMs) return 0;
  const same = (a: { year: number; month: number; day: number }, b: { year: number; month: number; day: number }) =>
    a.year === b.year && a.month === b.month && a.day === b.day;
  if (same(args.startDay, args.today)) return NIGHT_BEFORE_PERCENT;
  if (!same(args.startDay, args.tomorrow)) return 0;
  return args.hour >= NIGHT_BEFORE_HOUR ? NIGHT_BEFORE_PERCENT : NEXT_DAY_PERCENT;
}

export function dealPrice(listCents: number, percent: number) {
  if (percent <= 0 || listCents <= 0) return listCents;
  const sale = Math.round((listCents * (100 - percent)) / 100 / 100) * 100;
  return Math.max(100, Math.min(listCents, sale));
}
