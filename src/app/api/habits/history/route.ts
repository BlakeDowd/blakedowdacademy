import { NextResponse } from "next/server";
import {
  habitDueToday,
  localDateInTz,
} from "@/lib/habits";
import { requireNotificationUser } from "@/lib/notificationAuth";
import { createServiceRoleSupabase } from "@/lib/supabaseServiceRole";

export const runtime = "nodejs";

function shiftYmd(ymd: string, delta: number): string {
  const d = new Date(`${ymd}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/** Completion history for one habit (calendar days + rate). */
export async function GET(req: Request) {
  const user = await requireNotificationUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  const url = new URL(req.url);
  const id = url.searchParams.get("id")?.trim();
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const daysParam = Number(url.searchParams.get("days") || 84);
  const dayCount = Math.min(180, Math.max(14, Number.isFinite(daysParam) ? Math.floor(daysParam) : 84));

  const db = createServiceRoleSupabase();
  if (!db) return NextResponse.json({ error: "Server misconfigured" }, { status: 500 });

  const { data: habit, error: hErr } = await db
    .from("habits")
    .select("id, title, days_of_week, timezone, created_at")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (hErr) {
    const missing = /habits|schema cache|does not exist/i.test(hErr.message);
    if (missing) return NextResponse.json({ error: "Habits table not set up yet." }, { status: 500 });
    return NextResponse.json({ error: hErr.message }, { status: 500 });
  }
  if (!habit) return NextResponse.json({ error: "Habit not found" }, { status: 404 });

  const tz = (habit.timezone as string) || "Australia/Sydney";
  const today = localDateInTz(tz);
  const since = shiftYmd(today, -(dayCount - 1));

  const { data: comps, error: cErr } = await db
    .from("habit_completions")
    .select("completed_on, completed_at")
    .eq("habit_id", id)
    .eq("user_id", user.id)
    .gte("completed_on", since)
    .lte("completed_on", today)
    .order("completed_on", { ascending: false });

  if (cErr) return NextResponse.json({ error: cErr.message }, { status: 500 });

  const done = new Map<string, string>();
  for (const row of comps ?? []) {
    done.set(row.completed_on as string, row.completed_at as string);
  }

  const daysOfWeek = (habit.days_of_week as number[] | null) ?? [];
  const days: {
    date: string;
    due: boolean;
    completed: boolean;
    completedAt: string | null;
  }[] = [];

  let dueCount = 0;
  let completedDue = 0;

  for (let i = dayCount - 1; i >= 0; i--) {
    const date = shiftYmd(today, -i);
    const at = new Date(`${date}T12:00:00.000Z`);
    const due = habitDueToday(daysOfWeek, tz, at);
    const completedAt = done.get(date) ?? null;
    const completed = !!completedAt;
    if (due) {
      dueCount += 1;
      if (completed) completedDue += 1;
    }
    days.push({ date, due, completed, completedAt });
  }

  const completions = (comps ?? []).map((c) => ({
    date: c.completed_on as string,
    at: c.completed_at as string,
  }));

  return NextResponse.json({
    habitId: habit.id,
    title: habit.title,
    timezone: tz,
    today,
    days,
    completions,
    stats: {
      windowDays: dayCount,
      dueDays: dueCount,
      completedDays: completedDue,
      rate: dueCount > 0 ? Math.round((completedDue / dueCount) * 100) : 0,
      totalCompletions: completions.length,
    },
  });
}
