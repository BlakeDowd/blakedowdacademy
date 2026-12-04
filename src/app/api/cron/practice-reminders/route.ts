import { NextResponse } from "next/server";
import { flushHabitReminders } from "@/lib/habitReminders";
import { deliverNotification } from "@/lib/notificationsServer";
import { createServiceRoleSupabase } from "@/lib/supabaseServiceRole";

export const runtime = "nodejs";
export const maxDuration = 60;

function authorized(req: Request): boolean {
  // Vercel Cron sets this header on scheduled invocations.
  if (req.headers.get("x-vercel-cron") === "1") return true;
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return process.env.NODE_ENV !== "production";
  const header = req.headers.get("authorization");
  if (header === `Bearer ${secret}`) return true;
  const url = new URL(req.url);
  return url.searchParams.get("secret") === secret;
}

/** Due practice + habit reminders → inbox + Web Push. Call from GitHub Actions / cron. */
export async function GET(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const db = createServiceRoleSupabase();
    if (!db) return NextResponse.json({ error: "Server misconfigured" }, { status: 500 });

    const now = new Date();
    // Look back 25 minutes so a 15-min GitHub Actions ping doesn't miss a slot.
    const windowStart = new Date(now.getTime() - 25 * 60_000).toISOString();
    const windowEnd = now.toISOString();

    let practiceSent = 0;
    let practiceChecked = 0;
    let practiceSetup = false;
    let practiceError: string | undefined;

    const { data, error } = await db
      .from("practice_reminders")
      .select("id, user_id, title, body, href, alert_at")
      .is("sent_at", null)
      .gte("alert_at", windowStart)
      .lte("alert_at", windowEnd)
      .limit(100);

    if (error) {
      const missing = /practice_reminders|schema cache|does not exist/i.test(error.message);
      if (missing) practiceSetup = true;
      else practiceError = error.message;
    } else {
      practiceChecked = (data ?? []).length;
      for (const row of data ?? []) {
        try {
          const result = await deliverNotification({
            userId: row.user_id as string,
            kind: "system",
            title: (row.title as string) || "Time to practice",
            body: (row.body as string) || "Open the app and start today’s session.",
            href: (row.href as string) || "/practice",
          });
          if (result.ok) {
            practiceSent += 1;
            await db
              .from("practice_reminders")
              .update({ sent_at: new Date().toISOString() })
              .eq("id", row.id);
          }
        } catch (err) {
          console.warn("[practice-reminders] deliver failed", err);
        }
      }
    }

    // Same cron also nudges unfinished habits past their remind time.
    const habits = await flushHabitReminders({ lookbackMinutes: 25 });

    return NextResponse.json({
      ok: true,
      sent: practiceSent,
      checked: practiceChecked,
      setupRequired: practiceSetup || habits.setupRequired,
      practiceError,
      habits: { sent: habits.sent, checked: habits.checked, error: habits.error },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Reminder flush failed";
    console.error("[practice-reminders] cron crashed", message);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  return GET(req);
}
