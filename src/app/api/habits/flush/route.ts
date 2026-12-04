import { NextResponse } from "next/server";
import { flushHabitReminders } from "@/lib/habitReminders";
import { requireNotificationUser } from "@/lib/notificationAuth";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Flush due habit check-in alerts for the signed-in user (no Pro cron needed). */
export async function POST(req: Request) {
  const user = await requireNotificationUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  try {
    const result = await flushHabitReminders({ userId: user.id, lookbackMinutes: 6 * 60 });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Habit flush failed";
    console.error("[habits flush]", message);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
