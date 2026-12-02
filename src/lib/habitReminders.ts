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
}): Promise<{ sent: number; checked: number; setupRequired?: boolean }> {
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
    return { sent: 0, checked: 0 };
  }

  const rows = (data ?? []) as HabitRow[];
  const lookback = opts?.lookbackMinutes ?? 6 * 60;
  const now = new Date();
  let sent = 0;
  let checked = 0;

  for (const habit of rows) {
    const tz = habit.timezone || "Australia/Sydney";
    if (!habitDueToday(habit.days_of_week, tz, now)) continue;

    const remindMin = parseRemindMinutes(habit.remind_time);
    if (remindMin == null) continue;

    const localMin = localMinutesInTz(tz, now);
    if (localMin < remindMin) continue;
    if (localMin > remindMin + lookback) continue;

    const today = localDateInTz(tz, now);
    checked += 1;

    const { data: done } = await db
      .from("habit_completions")
      .select("id")
      .eq("habit_id", habit.id)
      .eq("completed_on", today)
      .maybeSingle();
    if (done) continue;

    const { data: already } = await db
      .from("habit_reminder_sends")
      .select("id")
      .eq("habit_id", habit.id)
      .eq("remind_on", today)
      .maybeSingle();
    if (already) continue;

    const title = "Habit check-in";
    const body = `Have you completed “${habit.title}” yet?`;
    const result = await deliverNotification({
      userId: habit.user_id,
      kind: "system",
      title,
      body,
      href: "/habits",
    });
    if (!result.ok) continue;

    await db.from("habit_reminder_sends").upsert(
      {
        habit_id: habit.id,
        user_id: habit.user_id,
        remind_on: today,
        sent_at: now.toISOString(),
      },
      { onConflict: "habit_id,remind_on" },
    );
    sent += 1;
  }

  return { sent, checked };
}
