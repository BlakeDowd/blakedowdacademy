import { NextResponse } from "next/server";
import { requireNotificationUser } from "@/lib/notificationAuth";
import { createServiceRoleSupabase } from "@/lib/supabaseServiceRole";

export const runtime = "nodejs";

type DayIn = {
  planDate?: string;
  alertAt?: string;
  href?: string | null;
  title?: string;
  body?: string;
};

/** Replace this week's practice reminders for the signed-in user. */
export async function POST(req: Request) {
  const user = await requireNotificationUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { days?: DayIn[] };
  const days = Array.isArray(body.days) ? body.days : [];
  const db = createServiceRoleSupabase();
  if (!db) return NextResponse.json({ error: "Server misconfigured" }, { status: 500 });

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const weekEnd = new Date(today);
  weekEnd.setDate(weekEnd.getDate() + 8);

  // Drop unsent reminders in the near window — rebuild from the latest plan.
  const { error: delErr } = await db
    .from("practice_reminders")
    .delete()
    .eq("user_id", user.id)
    .is("sent_at", null)
    .gte("plan_date", today.toISOString().slice(0, 10))
    .lte("plan_date", weekEnd.toISOString().slice(0, 10));
  if (delErr) {
    const missing = /practice_reminders|schema cache|does not exist/i.test(delErr.message);
    if (missing) {
      return NextResponse.json({
        error: "Run supabase/migrations/20261202140000_practice_reminders.sql in Supabase first.",
      }, { status: 500 });
    }
    return NextResponse.json({ error: delErr.message }, { status: 500 });
  }

  const rows = days
    .map((d) => {
      const planDate = d.planDate?.trim();
      const alertAt = d.alertAt?.trim();
      if (!planDate || !alertAt) return null;
      const at = new Date(alertAt);
      if (Number.isNaN(at.getTime())) return null;
      // Skip times already in the past.
      if (at.getTime() < Date.now() - 60_000) return null;
      return {
        user_id: user.id,
        plan_date: planDate,
        alert_at: at.toISOString(),
        href: d.href?.trim() || "/practice",
        title: (d.title || "Time to practice").slice(0, 120),
        body: (d.body || "Open the app and start today’s session.").slice(0, 280),
        sent_at: null,
      };
    })
    .filter(Boolean);

  if (rows.length) {
    const { error } = await db.from("practice_reminders").upsert(rows, { onConflict: "user_id,plan_date" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, saved: rows.length });
}
