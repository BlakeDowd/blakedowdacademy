/** Sync / fire weekly-planner practice reminders. */

export type PracticeReminderDay = {
  planDate: string; // YYYY-MM-DD
  alertTime: string; // HH:MM local
  dayName?: string;
  minutes?: number;
};

/** Build absolute ISO time from a calendar date + local HH:MM. */
export function localAlertAtIso(planDate: string, alertTime: string): string | null {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(planDate.trim());
  const tm = /^(\d{1,2}):(\d{2})$/.exec(alertTime.trim());
  if (!dm || !tm) return null;
  const y = Number(dm[1]);
  const mo = Number(dm[2]);
  const d = Number(dm[3]);
  const hh = Number(tm[1]);
  const mm = Number(tm[2]);
  if (![y, mo, d, hh, mm].every((n) => Number.isFinite(n))) return null;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  const local = new Date(y, mo - 1, d, hh, mm, 0, 0);
  if (Number.isNaN(local.getTime())) return null;
  return local.toISOString();
}

export async function syncPracticeReminders(days: PracticeReminderDay[]): Promise<void> {
  try {
    const { notificationAuthHeaders } = await import("@/lib/notificationAuthClient");
    const headers = await notificationAuthHeaders();
    if (!("Authorization" in (headers as Record<string, string>))) return;

    const payload = days
      .map((day) => {
        const alertAt = localAlertAtIso(day.planDate, day.alertTime);
        if (!alertAt) return null;
        const mins = day.minutes && day.minutes > 0 ? `${day.minutes} min` : "your session";
        const label = day.dayName || "today";
        return {
          planDate: day.planDate,
          alertAt,
          href: `/practice?plan=schedule&day=${encodeURIComponent(day.planDate)}`,
          title: "Time to practice",
          body: `${label} — ${mins} planned. Open the app and get started.`,
        };
      })
      .filter(Boolean);

    await fetch("/api/practice/reminders", {
      method: "POST",
      headers,
      body: JSON.stringify({ days: payload }),
    });
  } catch (e) {
    console.warn("[practice-reminders] sync failed", e);
  }
}
