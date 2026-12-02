import { NextResponse } from "next/server";
import {
  habitDueToday,
  localDateInTz,
  type Habit,
} from "@/lib/habits";
import { requireNotificationUser } from "@/lib/notificationAuth";
import { createServiceRoleSupabase } from "@/lib/supabaseServiceRole";

export const runtime = "nodejs";

type HabitRow = {
  id: string;
  user_id: string;
  title: string;
  notes: string | null;
  days_of_week: number[] | null;
  remind_time: string | null;
  timezone: string;
  active: boolean;
  sort_order: number;
  created_at: string;
};

function normalizeTime(raw: string | null | undefined): string | null {
  if (raw == null || raw === "") return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(raw.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

function normalizeDays(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort(
    (a, b) => a - b,
  );
}

async function mapHabits(
  rows: HabitRow[],
  userId: string,
): Promise<Habit[]> {
  const db = createServiceRoleSupabase();
  if (!db || rows.length === 0) {
    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      title: r.title,
      notes: r.notes,
      daysOfWeek: r.days_of_week ?? [],
      remindTime: r.remind_time ? String(r.remind_time).slice(0, 5) : null,
      timezone: r.timezone,
      active: r.active,
      sortOrder: r.sort_order,
      createdAt: r.created_at,
      completedToday: false,
      streak: 0,
    }));
  }

  const lookback = new Date();
  lookback.setUTCDate(lookback.getUTCDate() - 60);
  const since = lookback.toISOString().slice(0, 10);

  const ids = rows.map((r) => r.id);
  const { data: comps } = await db
    .from("habit_completions")
    .select("habit_id, completed_on")
    .eq("user_id", userId)
    .in("habit_id", ids)
    .gte("completed_on", since);

  const byHabit = new Map<string, Set<string>>();
  for (const c of comps ?? []) {
    const hid = c.habit_id as string;
    const day = c.completed_on as string;
    if (!byHabit.has(hid)) byHabit.set(hid, new Set());
    byHabit.get(hid)!.add(day);
  }

  const shiftYmd = (ymd: string, delta: number) => {
    const d = new Date(`${ymd}T12:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() + delta);
    return d.toISOString().slice(0, 10);
  };

  return rows.map((r) => {
    const days = byHabit.get(r.id) ?? new Set<string>();
    const habitTz = r.timezone || "Australia/Sydney";
    const localToday = localDateInTz(habitTz);
    let streak = 0;
    let cursor = days.has(localToday) ? localToday : shiftYmd(localToday, -1);
    for (let i = 0; i < 60; i++) {
      const at = new Date(`${cursor}T12:00:00.000Z`);
      const due = habitDueToday(r.days_of_week, habitTz, at);
      if (!due) {
        cursor = shiftYmd(cursor, -1);
        continue;
      }
      if (days.has(cursor)) {
        streak += 1;
        cursor = shiftYmd(cursor, -1);
        continue;
      }
      break;
    }
    return {
      id: r.id,
      userId: r.user_id,
      title: r.title,
      notes: r.notes,
      daysOfWeek: r.days_of_week ?? [],
      remindTime: r.remind_time ? String(r.remind_time).slice(0, 5) : null,
      timezone: r.timezone,
      active: r.active,
      sortOrder: r.sort_order,
      createdAt: r.created_at,
      completedToday: days.has(localToday),
      streak,
    };
  });
}

export async function GET(req: Request) {
  const user = await requireNotificationUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  const db = createServiceRoleSupabase();
  if (!db) return NextResponse.json({ habits: [] });

  const { data, error } = await db
    .from("habits")
    .select("id, user_id, title, notes, days_of_week, remind_time, timezone, active, sort_order, created_at")
    .eq("user_id", user.id)
    .eq("active", true)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    const missing = /habits|schema cache|does not exist/i.test(error.message);
    if (missing) {
      return NextResponse.json({
        habits: [],
        setupRequired: true,
        error: "Run supabase/migrations/20261202150000_habits.sql in Supabase first.",
      });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const habits = await mapHabits((data ?? []) as HabitRow[], user.id);
  return NextResponse.json({ habits });
}

export async function POST(req: Request) {
  const user = await requireNotificationUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as {
    title?: string;
    notes?: string | null;
    daysOfWeek?: number[];
    remindTime?: string | null;
    timezone?: string;
  };

  const title = body.title?.trim().slice(0, 80) || "";
  if (!title) return NextResponse.json({ error: "Title required" }, { status: 400 });

  const db = createServiceRoleSupabase();
  if (!db) return NextResponse.json({ error: "Server misconfigured" }, { status: 500 });

  const row = {
    user_id: user.id,
    title,
    notes: body.notes?.trim().slice(0, 280) || null,
    days_of_week: normalizeDays(body.daysOfWeek),
    remind_time: normalizeTime(body.remindTime),
    timezone: (body.timezone?.trim() || "Australia/Sydney").slice(0, 64),
    active: true,
  };

  const { data, error } = await db.from("habits").insert(row).select("*").single();
  if (error) {
    const missing = /habits|schema cache|does not exist/i.test(error.message);
    if (missing) {
      return NextResponse.json({
        error: "Run supabase/migrations/20261202150000_habits.sql in Supabase first.",
      }, { status: 500 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const [habit] = await mapHabits([data as HabitRow], user.id);
  return NextResponse.json({ habit });
}

export async function PATCH(req: Request) {
  const user = await requireNotificationUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as {
    id?: string;
    title?: string;
    notes?: string | null;
    daysOfWeek?: number[];
    remindTime?: string | null;
    timezone?: string;
    active?: boolean;
  };
  if (!body.id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const db = createServiceRoleSupabase();
  if (!db) return NextResponse.json({ error: "Server misconfigured" }, { status: 500 });

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.title != null) patch.title = body.title.trim().slice(0, 80);
  if (body.notes !== undefined) patch.notes = body.notes?.trim().slice(0, 280) || null;
  if (body.daysOfWeek !== undefined) patch.days_of_week = normalizeDays(body.daysOfWeek);
  if (body.remindTime !== undefined) patch.remind_time = normalizeTime(body.remindTime);
  if (body.timezone != null) patch.timezone = body.timezone.trim().slice(0, 64) || "Australia/Sydney";
  if (body.active !== undefined) patch.active = !!body.active;

  const { data, error } = await db
    .from("habits")
    .update(patch)
    .eq("id", body.id)
    .eq("user_id", user.id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const [habit] = await mapHabits([data as HabitRow], user.id);
  return NextResponse.json({ habit });
}

export async function DELETE(req: Request) {
  const user = await requireNotificationUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { id?: string };
  if (!body.id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const db = createServiceRoleSupabase();
  if (!db) return NextResponse.json({ error: "Server misconfigured" }, { status: 500 });

  // Soft-delete so history/streaks stay intact if re-added later.
  const { error } = await db
    .from("habits")
    .update({ active: false, updated_at: new Date().toISOString() })
    .eq("id", body.id)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
