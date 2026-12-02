import { NextResponse } from "next/server";
import { flushHabitReminders } from "@/lib/habitReminders";
import { requireNotificationUser } from "@/lib/notificationAuth";

export const runtime = "nodejs";

/** Flush due habit check-in alerts for the signed-in user (no Pro cron needed). */
export async function POST(req: Request) {
  const user = await requireNotificationUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  const result = await flushHabitReminders({ userId: user.id, lookbackMinutes: 6 * 60 });
  return NextResponse.json({ ok: true, ...result });
}
