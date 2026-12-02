import { NextResponse } from "next/server";
import { localDateInTz } from "@/lib/habits";
import { requireNotificationUser } from "@/lib/notificationAuth";
import { createServiceRoleSupabase } from "@/lib/supabaseServiceRole";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const user = await requireNotificationUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { id?: string; completed?: boolean };
  if (!body.id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const db = createServiceRoleSupabase();
  if (!db) return NextResponse.json({ error: "Server misconfigured" }, { status: 500 });

  const { data: habit, error: hErr } = await db
    .from("habits")
    .select("id, timezone")
    .eq("id", body.id)
    .eq("user_id", user.id)
    .eq("active", true)
    .maybeSingle();

  if (hErr || !habit) return NextResponse.json({ error: "Habit not found" }, { status: 404 });

  const today = localDateInTz((habit.timezone as string) || "Australia/Sydney");
  const completed = body.completed !== false;

  if (completed) {
    const { error } = await db.from("habit_completions").upsert(
      {
        habit_id: habit.id,
        user_id: user.id,
        completed_on: today,
        completed_at: new Date().toISOString(),
      },
      { onConflict: "habit_id,completed_on" },
    );
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else {
    const { error } = await db
      .from("habit_completions")
      .delete()
      .eq("habit_id", habit.id)
      .eq("user_id", user.id)
      .eq("completed_on", today);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, completed, completedOn: today });
}
