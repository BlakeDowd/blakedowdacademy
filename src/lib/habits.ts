/** Habit tracker types + client helpers. */

export type Habit = {
  id: string;
  userId: string;
  title: string;
  notes: string | null;
  daysOfWeek: number[];
  remindTime: string | null; // "HH:MM"
  timezone: string;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  completedToday: boolean;
  streak: number;
};

export type HabitInput = {
  title: string;
  notes?: string | null;
  daysOfWeek?: number[];
  remindTime?: string | null;
  timezone?: string;
  active?: boolean;
};

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function dayLabel(d: number): string {
  return DAY_LABELS[((d % 7) + 7) % 7] ?? String(d);
}

export function formatRemindTime(t: string | null | undefined): string {
  if (!t) return "No alert";
  const m = /^(\d{1,2}):(\d{2})/.exec(t);
  if (!m) return t;
  let h = Number(m[1]);
  const min = m[2];
  const ampm = h >= 12 ? "pm" : "am";
  h = h % 12 || 12;
  return `${h}:${min} ${ampm}`;
}

async function authHeaders(): Promise<HeadersInit> {
  const { notificationAuthHeaders } = await import("@/lib/notificationAuthClient");
  return notificationAuthHeaders();
}

export async function fetchHabits(): Promise<Habit[]> {
  const res = await fetch("/api/habits", { headers: await authHeaders() });
  if (!res.ok) return [];
  const data = (await res.json()) as { habits?: Habit[] };
  return data.habits ?? [];
}

export async function createHabit(input: HabitInput): Promise<{ ok: boolean; habit?: Habit; error?: string }> {
  const res = await fetch("/api/habits", {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as { habit?: Habit; error?: string };
  if (!res.ok) return { ok: false, error: data.error || "Couldn’t save habit." };
  return { ok: true, habit: data.habit };
}

export async function updateHabit(
  id: string,
  input: Partial<HabitInput>,
): Promise<{ ok: boolean; habit?: Habit; error?: string }> {
  const res = await fetch("/api/habits", {
    method: "PATCH",
    headers: await authHeaders(),
    body: JSON.stringify({ id, ...input }),
  });
  const data = (await res.json().catch(() => ({}))) as { habit?: Habit; error?: string };
  if (!res.ok) return { ok: false, error: data.error || "Couldn’t update habit." };
  return { ok: true, habit: data.habit };
}

export async function deleteHabit(id: string): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch("/api/habits", {
    method: "DELETE",
    headers: await authHeaders(),
    body: JSON.stringify({ id }),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: data.error || "Couldn’t delete habit." };
  }
  return { ok: true };
}

export async function toggleHabitToday(
  id: string,
  completed: boolean,
  on?: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch("/api/habits/complete", {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ id, completed, on }),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: data.error || "Couldn’t update." };
  }
  return { ok: true };
}

export type HabitHistoryDay = {
  date: string;
  due: boolean;
  completed: boolean;
  completedAt: string | null;
};

export type HabitHistory = {
  habitId: string;
  title: string;
  timezone: string;
  today: string;
  days: HabitHistoryDay[];
  completions: { date: string; at: string }[];
  stats: {
    windowDays: number;
    dueDays: number;
    completedDays: number;
    rate: number;
    totalCompletions: number;
  };
};

export async function fetchHabitHistory(id: string, days = 84): Promise<HabitHistory | null> {
  const res = await fetch(`/api/habits/history?id=${encodeURIComponent(id)}&days=${days}`, {
    headers: await authHeaders(),
  });
  if (!res.ok) return null;
  return (await res.json()) as HabitHistory;
}

/** Local calendar date YYYY-MM-DD in a given IANA timezone. */
export function localDateInTz(timeZone: string, at = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(at);
  } catch {
    return at.toISOString().slice(0, 10);
  }
}

/** Minutes since local midnight in timezone. */
export function localMinutesInTz(timeZone: string, at = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(at);
    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return hour * 60 + minute;
  } catch {
    return at.getHours() * 60 + at.getMinutes();
  }
}

/** Day of week 0=Sun…6=Sat in timezone. */
export function localDowInTz(timeZone: string, at = new Date()): number {
  try {
    const wd = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(at);
    const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return map[wd] ?? at.getDay();
  } catch {
    return at.getDay();
  }
}

export function parseRemindMinutes(remindTime: string | null | undefined): number | null {
  if (!remindTime) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(remindTime.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

export function habitDueToday(
  daysOfWeek: number[] | null | undefined,
  timeZone: string,
  at = new Date(),
): boolean {
  const days = daysOfWeek ?? [];
  if (days.length === 0) return true;
  return days.includes(localDowInTz(timeZone, at));
}
