import { NextResponse } from "next/server";
import { deliverNotification } from "@/lib/notificationsServer";
import { requireNotificationUser } from "@/lib/notificationAuth";
import { createServiceRoleSupabase } from "@/lib/supabaseServiceRole";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Flush due practice reminders for the signed-in user (works without Vercel Pro cron). */
export async function POST(req: Request) {
  const user = await requireNotificationUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  try {
    const db = createServiceRoleSupabase();
    if (!db) return NextResponse.json({ ok: true, sent: 0 });

    const now = new Date();
    const windowStart = new Date(now.getTime() - 6 * 60 * 60_000).toISOString();

    const { data, error } = await db
      .from("practice_reminders")
      .select("id, title, body, href, alert_at")
      .eq("user_id", user.id)
      .is("sent_at", null)
      .gte("alert_at", windowStart)
      .lte("alert_at", now.toISOString())
      .limit(10);

    if (error) {
      const missing = /practice_reminders|schema cache|does not exist/i.test(error.message);
      if (missing) return NextResponse.json({ ok: true, sent: 0, setupRequired: true });
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    let sent = 0;
    for (const row of data ?? []) {
      try {
        const result = await deliverNotification({
          userId: user.id,
          kind: "system",
          title: (row.title as string) || "Time to practice",
          body: (row.body as string) || "Open the app and start today’s session.",
          href: (row.href as string) || "/practice",
        });
        if (result.ok) {
          sent += 1;
          await db
            .from("practice_reminders")
            .update({ sent_at: new Date().toISOString() })
            .eq("id", row.id);
        }
      } catch (err) {
        console.warn("[practice flush] deliver failed", err);
      }
    }

    return NextResponse.json({ ok: true, sent });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Practice flush failed";
    console.error("[practice flush]", message);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
