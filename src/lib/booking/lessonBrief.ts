import type { SupabaseClient } from "@supabase/supabase-js";
import { BookingError, cleanBookingError } from "@/lib/booking/errors";
import { focusLabel, unpackBooking } from "@/lib/booking/focus";
import { bookingDb } from "@/lib/booking/service";
import { formatDay } from "@/lib/booking/time";

type Row = Record<string, unknown>;

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim();
}

export async function lessonBrief(bookingId: string) {
  const db = bookingDb();
  const { data: booking, error } = await db
    .from("bookings")
    .select("id, customer_id, note, starts_at")
    .eq("id", bookingId)
    .maybeSingle();
  if (error) throw new BookingError(cleanBookingError(error.message), 503);
  if (!booking) throw new BookingError("That lesson wasn't found.", 404);

  const current = unpackBooking(null, null, booking.note as string | null);
  const points: string[] = [];
  if (current.focus) points.push(`They booked ${focusLabel(current.focus)}. Start there.`);
  if (current.note) points.push(`They want to sort this: ${current.note}`);

  const { data: earlier } = await db
    .from("bookings")
    .select("note, starts_at")
    .eq("customer_id", booking.customer_id)
    .neq("id", bookingId)
    .in("status", ["confirmed", "completed", "noshow"])
    .lt("starts_at", booking.starts_at as string)
    .order("starts_at", { ascending: false })
    .limit(1);
  const last = (earlier ?? [])[0] as Row | undefined;
  if (last) {
    const old = unpackBooking(null, null, text(last.note));
    const when = formatDay(new Date(text(last.starts_at)));
    const area = old.focus ? ` on ${focusLabel(old.focus)}` : "";
    points.push(`Last lesson was ${when}${area}.${old.note ? ` They said: ${old.note}` : ""}`);
  }

  const { data: customer } = await db.from("booking_customers").select("email").eq("id", booking.customer_id).maybeSingle();
  const email = text(customer?.email).toLowerCase();
  const userId = email ? await userIdForEmail(db, email) : null;
  if (userId) {
    const since = new Date(Date.now() - 21 * 24 * 60 * 60 * 1000).toISOString();
    const practice = await db
      .from("practice")
      .select("type, duration_minutes")
      .eq("user_id", userId)
      .gte("created_at", since)
      .limit(40);
    if (!practice.error && practice.data?.length) {
      const totals = new Map<string, number>();
      for (const row of practice.data as Row[]) {
        const area = text(row.type) || "Practice";
        const minutes = Number(row.duration_minutes);
        totals.set(area, (totals.get(area) ?? 0) + (Number.isFinite(minutes) ? minutes : 0));
      }
      const top = [...totals.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([area, minutes]) => (minutes > 0 ? `${area} (${Math.round(minutes)} min)` : area));
      if (top.length) points.push(`In the app lately: ${top.join(" and ")}.`);
    }
    const round = await db.from("rounds").select("score, course_name").eq("user_id", userId).order("created_at", { ascending: false }).limit(1);
    const latest = (round.data ?? [])[0] as Row | undefined;
    if (!round.error && latest && text(latest.score)) {
      const course = text(latest.course_name);
      points.push(`Last round was ${text(latest.score)}${course ? ` at ${course}` : ""}.`);
    }
  }

  if (points.length === 0) points.push("Nothing is linked to this email yet. Ask what they want from the lesson.");
  return { points: points.slice(0, 5) };
}

async function userIdForEmail(db: SupabaseClient, email: string) {
  try {
    const { data, error } = await db.schema("auth").from("users").select("id").eq("email", email).maybeSingle();
    if (!error && data?.id) return text(data.id);
  } catch {
    return null;
  }
  return null;
}
