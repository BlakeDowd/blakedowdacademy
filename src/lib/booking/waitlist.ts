import { randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BookingError, cleanBookingError } from "@/lib/booking/errors";
import { sendWaitlistJoined, sendWaitlistOpened } from "@/lib/booking/email";
import { focusLabel, isLessonFocus, packNote, unpackBooking, type RepeatCadence } from "@/lib/booking/focus";
import { buildSlots } from "@/lib/booking/slots";
import { addWeeks, formatWhen, partsInZone } from "@/lib/booking/time";

const WAIT_WAITING = "[[wait:waiting]]";
const WAIT_SENT = "[[wait:sent]]";

type WaitRow = {
  id: string;
  offer_id: string;
  customer_id: string;
  starts_at: string;
  ends_at: string;
  note: string | null;
  created_at: string;
};

function waitNote(focus: string, issue: string) {
  const body = packNote(focus, issue);
  return body ? `${WAIT_WAITING}\n${body}` : WAIT_WAITING;
}

function isWaitNote(note: string | null | undefined) {
  return (note ?? "").startsWith("[[wait:");
}

function withSent(note: string) {
  return note.replace(/^\[\[wait:(?:waiting|sent)\]\]/, WAIT_SENT);
}

export async function joinWaitlist(
  db: SupabaseClient,
  input: { offerSlug: string; start: string; name: string; email: string; phone: string; focus: string; note: string },
) {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const phone = input.phone.trim();
  const issue = input.note.trim().slice(0, 400);
  if (name.length < 2 || !email.includes("@")) throw new BookingError("Add your name and email.");
  if (!isLessonFocus(input.focus)) throw new BookingError("Choose the focus of the lesson.");
  const start = new Date(input.start);
  if (Number.isNaN(start.getTime())) throw new BookingError("Pick a time from the list.");

  const { data: offer, error: offerError } = await db
    .from("booking_offers")
    .select("id, name, slug, duration_minutes, kind, active")
    .eq("slug", input.offerSlug)
    .maybeSingle();
  if (offerError) throw new BookingError(cleanBookingError(offerError.message), 503);
  if (!offer || !offer.active || offer.kind !== "appointment" || !offer.duration_minutes) {
    throw new BookingError("That lesson is not on the calendar.", 404);
  }

  const listed = await listedSlot(db, String(offer.id), start);
  if (!listed) throw new BookingError("Pick a time from the list.");
  if (!listed.full) throw new BookingError("That time is free. Book it from the list.");

  const { data: existingCustomer } = await db.from("booking_customers").select("id, phone").eq("email", email).maybeSingle();
  let customerId = existingCustomer?.id as string | undefined;
  if (existingCustomer) {
    await db
      .from("booking_customers")
      .update({ name, phone: phone || existingCustomer.phone })
      .eq("id", existingCustomer.id);
  } else {
    const { data: created, error: customerError } = await db
      .from("booking_customers")
      .insert({ name, email, phone: phone || null })
      .select("id")
      .single();
    if (customerError || !created) throw new BookingError(cleanBookingError(customerError?.message || "That name didn't save."), 400);
    customerId = created.id as string;
  }

  const { data: already } = await db
    .from("bookings")
    .select("id")
    .eq("offer_id", offer.id)
    .eq("customer_id", customerId)
    .eq("starts_at", start.toISOString())
    .eq("status", "cancelled")
    .like("note", "[[wait:%")
    .limit(1);
  if (already && already.length > 0) throw new BookingError("You're already on the waiting list for that time.");

  const ends = new Date(start.getTime() + Number(offer.duration_minutes) * 60_000);
  const { error: insertError } = await db.from("bookings").insert({
    offer_id: offer.id,
    customer_id: customerId,
    starts_at: start.toISOString(),
    ends_at: ends.toISOString(),
    status: "cancelled",
    note: waitNote(input.focus, issue),
    cancel_token: randomUUID(),
  });
  if (insertError) throw new BookingError(cleanBookingError(insertError.message), 400);

  const when = `${offer.name} · ${formatWhen(start)}`;
  try {
    await sendWaitlistJoined({
      name,
      email,
      phone,
      when,
      focus: focusLabel(input.focus),
      issue,
    });
  } catch (error) {
    console.error("Waiting list email failed", error);
  }
  return { ok: true as const };
}

export async function notifyWaitlist(db: SupabaseClient, startsAt: string, origin: string) {
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) return;
  const { data: cancelled } = await db
    .from("bookings")
    .select("id, offer_id, starts_at, ends_at, note")
    .eq("starts_at", start.toISOString())
    .eq("status", "cancelled")
    .order("created_at", { ascending: false });
  const freed = (cancelled ?? []).find((row) => !isWaitNote(row.note as string | null));
  if (!freed) return;

  const { data: settings } = await db.from("booking_settings").select("buffer_minutes").eq("id", 1).maybeSingle();
  const bufferMs = Number(settings?.buffer_minutes ?? 0) * 60_000;
  const windowStart = new Date(freed.starts_at).getTime() - bufferMs;
  const windowEnd = new Date(freed.ends_at).getTime() + bufferMs;

  const { data: waiting } = await db
    .from("bookings")
    .select("id, offer_id, customer_id, starts_at, ends_at, note, created_at")
    .eq("status", "cancelled")
    .like("note", "[[wait:%")
    .lt("starts_at", new Date(windowEnd).toISOString())
    .gt("ends_at", new Date(windowStart).toISOString())
    .order("created_at", { ascending: true });

  const groups = new Map<string, WaitRow[]>();
  for (const row of (waiting ?? []) as WaitRow[]) {
    if (new Date(row.starts_at).getTime() >= windowEnd || new Date(row.ends_at).getTime() <= windowStart) continue;
    const key = `${row.offer_id}|${new Date(row.starts_at).toISOString()}`;
    const bucket = groups.get(key) ?? [];
    bucket.push(row);
    groups.set(key, bucket);
  }

  for (const bucket of groups.values()) {
    const next = bucket.find((row) => (row.note ?? "").startsWith(WAIT_WAITING)) ?? bucket[0];
    if (!next) continue;
    const open = await listedSlot(db, next.offer_id, new Date(next.starts_at));
    if (!open || open.full) continue;
    const { data: offer } = await db.from("booking_offers").select("name, slug").eq("id", next.offer_id).maybeSingle();
    const { data: customer } = await db.from("booking_customers").select("name, email").eq("id", next.customer_id).maybeSingle();
    if (!offer || !customer?.email) continue;
    const when = `${offer.name} · ${formatWhen(new Date(next.starts_at))}`;
    try {
      await sendWaitlistOpened({
        name: String(customer.name || ""),
        email: String(customer.email),
        when,
        bookUrl: `${origin}/book/${offer.slug}`,
      });
      await db.from("bookings").update({ note: withSent(next.note || WAIT_WAITING) }).eq("id", next.id);
    } catch (error) {
      console.error("Waiting list opening email failed", error);
    }
  }
}

export async function clearWaitlistForBooking(db: SupabaseClient, bookingId: string) {
  const { data: booking } = await db
    .from("bookings")
    .select("offer_id, customer_id, starts_at, note")
    .eq("id", bookingId)
    .maybeSingle();
  if (!booking || isWaitNote(booking.note as string | null)) return;
  await db
    .from("bookings")
    .delete()
    .eq("offer_id", booking.offer_id)
    .eq("customer_id", booking.customer_id)
    .eq("starts_at", booking.starts_at)
    .eq("status", "cancelled")
    .like("note", "[[wait:%");
}

export async function listWaitlist(db: SupabaseClient) {
  const since = new Date(Date.now() - 60 * 60_000).toISOString();
  const { data, error } = await db
    .from("bookings")
    .select("id, offer_id, customer_id, starts_at, note, created_at")
    .eq("status", "cancelled")
    .like("note", "[[wait:%")
    .gte("starts_at", since)
    .order("starts_at");
  if (error) return [];
  const rows = data ?? [];
  const offerIds = [...new Set(rows.map((row) => row.offer_id as string))];
  const customerIds = [...new Set(rows.map((row) => row.customer_id as string))];
  const [{ data: offers }, { data: customers }] = await Promise.all([
    offerIds.length
      ? db.from("booking_offers").select("id, name").in("id", offerIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    customerIds.length
      ? db.from("booking_customers").select("id, name, email, phone").in("id", customerIds)
      : Promise.resolve({ data: [] as { id: string; name: string; email: string; phone: string | null }[] }),
  ]);
  const offerById = new Map((offers ?? []).map((offer) => [offer.id, offer.name as string]));
  const customerById = new Map((customers ?? []).map((customer) => [customer.id, customer]));
  return rows.map((row) => {
    const stored = unpackBooking(null, null, row.note as string | null);
    const customer = customerById.get(row.customer_id);
    return {
      id: row.id as string,
      startsAt: row.starts_at as string,
      offerName: offerById.get(row.offer_id) ?? "Lesson",
      customerName: (customer?.name as string) ?? "",
      customerEmail: (customer?.email as string) ?? "",
      customerPhone: (customer?.phone as string) ?? "",
      focus: stored.focus,
      note: stored.note,
      sent: String(row.note ?? "").startsWith(WAIT_SENT),
    };
  });
}

export async function removeWaitlist(db: SupabaseClient, id: string) {
  if (!id) throw new BookingError("That person is not on the list.");
  const { error } = await db.from("bookings").delete().eq("id", id).eq("status", "cancelled").like("note", "[[wait:%");
  if (error) throw new BookingError(cleanBookingError(error.message), 400);
}

export async function listedSlot(db: SupabaseClient, offerId: string, start: Date) {
  const { data: offer } = await db
    .from("booking_offers")
    .select("id, duration_minutes, capacity, price_cents, kind")
    .eq("id", offerId)
    .maybeSingle();
  if (!offer || offer.kind !== "appointment" || !offer.duration_minutes) return null;
  const { data: settings } = await db.from("booking_settings").select("*").eq("id", 1).maybeSingle();
  if (!settings) return null;
  const timeZone = String(settings.timezone || "Australia/Sydney");
  const parts = partsInZone(start, timeZone);
  const rangeStart = new Date(start.getTime() - 36 * 60 * 60_000);
  const rangeEnd = new Date(start.getTime() + 36 * 60 * 60_000);
  const [{ data: hours }, { data: bookings }, { data: blocks }] = await Promise.all([
    db.from("booking_hours").select("weekday, start_minute, end_minute").eq("active", true),
    db
      .from("bookings")
      .select("offer_id, starts_at, ends_at")
      .in("status", ["held", "confirmed"])
      .lt("starts_at", rangeEnd.toISOString())
      .gt("ends_at", rangeStart.toISOString()),
    db.from("booking_blocks").select("starts_at, ends_at").lt("starts_at", rangeEnd.toISOString()).gt("ends_at", rangeStart.toISOString()),
  ]);
  const days = buildSlots({
    timeZone,
    from: { year: parts.year, month: parts.month, day: parts.day },
    dayCount: 1,
    durationMinutes: offer.duration_minutes as number,
    slotMinutes: settings.slot_minutes as number,
    bufferMinutes: settings.buffer_minutes as number,
    minNoticeMinutes: settings.min_notice_minutes as number,
    horizonDays: settings.horizon_days as number,
    capacity: offer.capacity as number,
    offerId: offer.id as string,
    listPriceCents: offer.price_cents as number,
    discountWithinDays: settings.discount_within_days as number,
    discountPercent: settings.discount_percent as number,
    hours: (hours ?? []).map((row) => ({
      weekday: row.weekday as number,
      startMinute: row.start_minute as number,
      endMinute: row.end_minute as number,
    })),
    busy: (bookings ?? []).map((row) => ({
      startMs: new Date(row.starts_at).getTime(),
      endMs: new Date(row.ends_at).getTime(),
      offerId: row.offer_id as string,
    })),
    blocks: (blocks ?? []).map((row) => ({
      startMs: new Date(row.starts_at).getTime(),
      endMs: new Date(row.ends_at).getTime(),
    })),
  });
  return days[0]?.slots.find((slot) => new Date(slot.start).getTime() === start.getTime()) ?? null;
}

export async function holdRegularLessons(db: SupabaseClient, bookingId: string, cadence: RepeatCadence) {
  const full = await db
    .from("bookings")
    .select("offer_id, customer_id, starts_at, ends_at, note, focus, social_handle, status")
    .eq("id", bookingId)
    .maybeSingle();
  const basic = full.error
    ? await db.from("bookings").select("offer_id, customer_id, starts_at, ends_at, note, status").eq("id", bookingId).maybeSingle()
    : null;
  const booking = (full.error ? basic?.data : full.data) as {
    offer_id: string;
    customer_id: string;
    starts_at: string;
    ends_at: string;
    note: string | null;
    focus?: string | null;
    social_handle?: string | null;
    status: string;
  } | null;
  if (!booking || booking.status === "cancelled" || isWaitNote(booking.note)) return [] as string[];
  const stored = unpackBooking(booking.focus, booking.social_handle, booking.note);
  const seriesNote = `${packNote(stored.focus, stored.note, stored.handle, cadence)}${String(booking.note || "").includes("[[pay:lesson]]") ? "\n[[pay:lesson]]" : ""}`.trim();
  const { data: settings } = await db.from("booking_settings").select("timezone, horizon_days").eq("id", 1).maybeSingle();
  const timeZone = String(settings?.timezone || "Australia/Sydney");
  const horizonMs = Number(settings?.horizon_days ?? 21) * 24 * 60 * 60_000;
  const latest = Date.now() + horizonMs;
  const start = new Date(booking.starts_at as string);
  const duration = new Date(booking.ends_at as string).getTime() - start.getTime();
  const step = cadence === "fortnight" ? 2 : 1;
  const kept: string[] = [];
  for (let week = step; week <= 8; week += step) {
    const next = addWeeks(start, week, timeZone);
    if (next.getTime() > latest) break;
    const slot = await listedSlot(db, String(booking.offer_id), next);
    if (!slot || slot.full) continue;
    const startsAt = next.toISOString();
    const { data: existing } = await db
      .from("bookings")
      .select("id")
      .eq("customer_id", booking.customer_id)
      .eq("offer_id", booking.offer_id)
      .eq("starts_at", startsAt)
      .in("status", ["held", "confirmed"])
      .limit(1);
    if (existing && existing.length > 0) {
      kept.push(formatWhen(next, timeZone));
      continue;
    }
    const { error } = await db.from("bookings").insert({
      offer_id: booking.offer_id,
      customer_id: booking.customer_id,
      starts_at: startsAt,
      ends_at: new Date(next.getTime() + duration).toISOString(),
      status: "confirmed",
      note: seriesNote,
      cancel_token: randomUUID(),
    });
    if (!error) kept.push(formatWhen(next, timeZone));
  }
  return kept;
}
