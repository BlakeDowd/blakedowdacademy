import { deliverNotification } from "@/lib/notificationsServer";
import {
  habitDueToday,
  localDateInTz,
  localMinutesInTz,
  parseRemindMinutes,
} from "@/lib/habits";
import { createServiceRoleSupabase } from "@/lib/supabaseServiceRole";

type HabitRow = {
  id: string;
  user_id: string;
  title: string;
  remind_time: string | null;
  timezone: string;
  days_of_week: number[] | null;
};

/**
 * Send “have you completed this?” alerts for habits past their remind time
 * that aren’t completed today and haven’t already been nudged today.
 */
export async function flushHabitReminders(opts?: {
  userId?: string;
  lookbackMinutes?: number;
}): Promise<{ sent: number; checked: number; setupRequired?: boolean; error?: string }> {
  try {
    const db = createServiceRoleSupabase();
    if (!db) return { sent: 0, checked: 0 };

    let query = db
      .from("habits")
      .select("id, user_id, title, remind_time, timezone, days_of_week")
      .eq("active", true)
      .not("remind_time", "is", null)
      .limit(200);

    if (opts?.userId) query = query.eq("user_id", opts.userId);

    const { data, error } = await query;
    if (error) {
      const missing = /habits|schema cache|does not exist/i.test(error.message);
      if (missing) return { sent: 0, checked: 0, setupRequired: true };
      console.warn("[habits] flush query", error.message);
      return { sent: 0, checked: 0, error: error.message };
    }

    const rows = (data ?? []) as HabitRow[];
    if (rows.length === 0) return { sent: 0, checked: 0 };

    const lookback = opts?.lookbackMinutes ?? 6 * 60;
    const now = new Date();

    // Pre-filter by local remind window so we only hit the DB for candidates.
    const due: { habit: HabitRow; today: string }[] = [];
    for (const habit of rows) {
      const tz = habit.timezone || "Australia/Sydney";
      if (!habitDueToday(habit.days_of_week, tz, now)) continue;
      const remindMin = parseRemindMinutes(String(habit.remind_time ?? ""));
      if (remindMin == null) continue;
      const localMin = localMinutesInTz(tz, now);
      if (localMin < remindMin) continue;
      if (localMin > remindMin + lookback) continue;
      due.push({ habit, today: localDateInTz(tz, now) });
    }
    if (due.length === 0) return { sent: 0, checked: 0 };

    const habitIds = due.map((d) => d.habit.id);
    const days = [...new Set(due.map((d) => d.today))];

    const [{ data: completions }, { data: alreadySent }] = await Promise.all([
      db
        .from("habit_completions")
        .select("habit_id, completed_on")
        .in("habit_id", habitIds)
        .in("completed_on", days),
      db
        .from("habit_reminder_sends")
        .select("habit_id, remind_on")
        .in("habit_id", habitIds)
        .in("remind_on", days),
    ]);

    const doneKeys = new Set(
      (completions ?? []).map((row) => `${row.habit_id}:${row.completed_on}`),
    );
    const sentKeys = new Set(
      (alreadySent ?? []).map((row) => `${row.habit_id}:${row.remind_on}`),
    );

    let sent = 0;
    let checked = 0;

    for (const { habit, today } of due) {
      checked += 1;
      const key = `${habit.id}:${today}`;
      if (doneKeys.has(key) || sentKeys.has(key)) continue;

      const title = "Habit check-in";
      const body = `Have you completed "${habit.title}" yet?`;
      const result = await deliverNotification({
        userId: habit.user_id,
        kind: "system",
        title,
        body,
        href: "/habits",
      });
      if (!result.ok) continue;

      const { error: upsertErr } = await db.from("habit_reminder_sends").upsert(
        {
          habit_id: habit.id,
          user_id: habit.user_id,
          remind_on: today,
          sent_at: now.toISOString(),
        },
        { onConflict: "habit_id,remind_on" },
      );
      if (upsertErr) {
        console.warn("[habits] reminder send upsert", upsertErr.message);
        continue;
      }
      sentKeys.add(key);
      sent += 1;
    }

    return { sent, checked };
  } catch (err) {
    const message = err instanceof Error ? err.message : "habit flush failed";
    console.warn("[habits] flush crashed", message);
    return { sent: 0, checked: 0, error: message };
  }
}
