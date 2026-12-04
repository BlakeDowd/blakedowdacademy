import { randomUUID } from "crypto";
import { BookingError, cleanBookingError } from "@/lib/booking/errors";
import { sendClinicBooked } from "@/lib/booking/email";
import { bookingDb } from "@/lib/booking/service";
import { addDays, formatDay, nextClinicStart, parseYmd, partsInZone, thursdayOfWeek, todayInZone, zonedToUtc } from "@/lib/booking/time";

const SLUG = "junior-clinic";

export async function listJuniorClinics(origin = "") {
  const db = bookingDb();
  const offer = await clinicOffer(db);
  const settings = await zone(db);
  const sessions = [];
  for (const day of upcomingThursdays(new Date(), settings)) {
    const open = await placesLeft(db, offer.id, offer.capacity, day.at, settings.buffer);
    sessions.push({
      start: day.at.toISOString(),
      label: day.label,
      places: open,
      full: open <= 0,
    });
  }
  return {
    warning: "Juniors have to be a member of Stonecutters Ridge Golf Club to join this clinic.",
    sessions,
    bookUrl: origin ? `${origin}/book/junior-clinic` : "/book/junior-clinic",
  };
}

export async function bookJuniorClinic(input: {
  child: string;
  parent: string;
  email: string;
  phone: string;
  start: string;
  member: boolean;
  origin: string;
}) {
  if (!input.member) throw new BookingError("This clinic is for members of Stonecutters Ridge Golf Club.");
  const child = input.child.trim().slice(0, 80);
  const parent = input.parent.trim().slice(0, 80);
  const email = input.email.trim().toLowerCase();
  const phone = input.phone.trim().slice(0, 30);
  if (child.length < 2) throw new BookingError("Add the junior's name.");
  if (parent.length < 2 || !email.includes("@")) throw new BookingError("Add a parent name and email.");

  const db = bookingDb();
  const offer = await clinicOffer(db);
  const settings = await zone(db);
  const start = new Date(input.start);
  if (Number.isNaN(start.getTime())) throw new BookingError("Pick a Thursday.");
  const allowed = upcomingThursdays(new Date(), settings).some((day) => day.at.toISOString() === start.toISOString());
  if (!allowed) throw new BookingError("Pick one of the Thursday clinics.");

  const open = await placesLeft(db, offer.id, offer.capacity, start, settings.buffer);
  if (open <= 0) throw new BookingError("That clinic is full.");

  const note = `Junior: ${child}\n[[member:stonecutters]]`;
  const { data: existingCustomer } = await db.from("booking_customers").select("id, phone").eq("email", email).maybeSingle();
  let customerId = existingCustomer?.id as string | undefined;
  if (existingCustomer) {
    await db
      .from("booking_customers")
      .update({ name: parent, phone: phone || existingCustomer.phone })
      .eq("id", existingCustomer.id);
  } else {
    const { data: created, error } = await db.from("booking_customers").insert({ name: parent, email, phone: phone || null }).select("id").single();
    if (error || !created) throw new BookingError(cleanBookingError(error?.message || "That name didn't save."), 400);
    customerId = created.id as string;
  }

  const { data: sameChild } = await db
    .from("bookings")
    .select("id, note")
    .eq("offer_id", offer.id)
    .eq("customer_id", customerId)
    .eq("starts_at", start.toISOString())
    .in("status", ["held", "confirmed"]);
  if ((sameChild ?? []).some((row) => String(row.note || "").includes(`Junior: ${child}`))) {
    throw new BookingError("This junior is already booked for that clinic.");
  }

  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const when = `${formatDay(start, settings.timeZone)} · 4–5 pm`;
  const summary = `Junior clinic · ${when} · ${child}`;
  const { data: order, error: orderError } = await db
    .from("booking_orders")
    .insert({
      customer_id: customerId,
      offer_id: offer.id,
      kind: "appointment",
      amount_cents: 0,
      list_price_cents: 0,
      currency: "AUD",
      status: "paid",
      summary,
      paid_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (orderError || !order) throw new BookingError(cleanBookingError(orderError?.message || "That clinic didn't save."), 500);

  const token = randomUUID().replace(/-/g, "");
  const { data: booking, error: bookError } = await db
    .from("bookings")
    .insert({
      offer_id: offer.id,
      customer_id: customerId,
      order_id: order.id,
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
      status: "confirmed",
      note,
      cancel_token: token,
    })
    .select("id")
    .single();
  if (bookError || !booking) {
    await db.from("booking_orders").delete().eq("id", order.id);
    throw new BookingError(cleanBookingError(bookError?.message || "That clinic didn't save."), 500);
  }
  await db.from("booking_orders").update({ booking_id: booking.id }).eq("id", order.id);

  const cancelUrl = `${input.origin}/book/cancel/${token}`;

  // Keep the coach roll in sync with booked juniors.
  try {
    const { data: roster } = await db.from("booking_clinic_players").select("id, name, email, archived");
    const existingPlayer = (roster ?? []).find((row) => String(row.name || "").trim().toLowerCase() === child.toLowerCase());
    if (existingPlayer?.id) {
      const patch: Record<string, unknown> = {};
      if (existingPlayer.archived) patch.archived = false;
      if (!existingPlayer.email && email) patch.email = email;
      if (Object.keys(patch).length) await db.from("booking_clinic_players").update(patch).eq("id", existingPlayer.id);
    } else {
      await db.from("booking_clinic_players").insert({ name: child, email, archived: false });
    }
  } catch (error) {
    console.warn("Clinic roster sync failed", error);
  }

  try {
    await sendClinicBooked({ to: email, parent, child, when, cancelUrl });
  } catch (error) {
    console.error("Clinic email failed", error);
  }
  return { ok: true, when, child };
}

export async function listSheetJuniors(date: string | null) {
  const db = bookingDb();
  const settings = await zone(db);
  const offer = await clinicOffer(db);
  const start = clinicStart(date, settings.timeZone);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const { data, error } = await db
    .from("bookings")
    .select("id, note, customer_id")
    .eq("offer_id", offer.id)
    .in("status", ["held", "confirmed"])
    .gte("starts_at", start.toISOString())
    .lt("starts_at", end.toISOString());
  if (error) throw new BookingError(cleanBookingError(error.message), 503);
  const ids = [...new Set((data ?? []).map((row) => row.customer_id as string))];
  const { data: customers } = ids.length
    ? await db.from("booking_customers").select("id, name").in("id", ids)
    : { data: [] as { id: string; name: string }[] };
  const nameById = new Map((customers ?? []).map((row) => [row.id as string, row.name as string]));
  return (data ?? [])
    .map((row) => ({
      id: row.id as string,
      name: juniorName(row.note as string | null) || nameById.get(row.customer_id as string) || "Junior",
      email: "",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Coach adds a junior to this Thursday's 4–5 pm clinic. It shows on the diary. Nobody is emailed. */
export async function addJuniorToSheet(name: string, date: string | null, contact = "") {
  const child = name.trim().replace(/\s+/g, " ").slice(0, 80);
  if (child.length < 2) throw new BookingError("Add the junior's name.");
  const db = bookingDb();
  const settings = await zone(db);
  const offer = await clinicOffer(db);
  const start = clinicStart(date, settings.timeZone);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const { data: existing, error: existingError } = await db
    .from("bookings")
    .select("id, note")
    .eq("offer_id", offer.id)
    .in("status", ["held", "confirmed"])
    .eq("starts_at", start.toISOString());
  if (existingError) throw new BookingError(cleanBookingError(existingError.message), 503);
  const already = (existing ?? []).some((row) => juniorName(row.note as string | null)?.toLowerCase() === child.toLowerCase());
  if (already) throw new BookingError(`${child} is already on this clinic.`);
  if ((existing ?? []).length >= offer.capacity) throw new BookingError("That clinic is full.");

  const storedEmail = `clinic.${emailSlug(child)}@clients.invalid`;
  const { data: found } = await db.from("booking_customers").select("id, name").eq("email", storedEmail).maybeSingle();
  let customerId = found?.id as string | undefined;
  if (!found) {
    const { data: created, error } = await db
      .from("booking_customers")
      .insert({ name: child, email: storedEmail, newsletter_opt_in: false })
      .select("id")
      .single();
    if (error || !created) throw new BookingError(cleanBookingError(error?.message || "That junior didn't save."), 400);
    customerId = created.id as string;
  } else if (String(found.name).trim().toLowerCase() !== child.toLowerCase()) {
    await db.from("booking_customers").update({ name: child }).eq("id", found.id);
  }

  const when = `${formatDay(start, settings.timeZone)} · 4–5 pm`;
  const summary = `Junior clinic · ${when} · ${child}`;
  const { data: order, error: orderError } = await db
    .from("booking_orders")
    .insert({
      customer_id: customerId,
      offer_id: offer.id,
      kind: "appointment",
      amount_cents: 0,
      list_price_cents: 0,
      currency: "AUD",
      status: "paid",
      summary,
      paid_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (orderError || !order) throw new BookingError(cleanBookingError(orderError?.message || "That junior didn't save."), 500);

  const { data: booking, error: bookError } = await db
    .from("bookings")
    .insert({
      offer_id: offer.id,
      customer_id: customerId,
      order_id: order.id,
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
      status: "confirmed",
      note: [`Junior: ${child}`, contact.trim(), "[[member:stonecutters]]"].filter(Boolean).join("\n"),
      cancel_token: randomUUID().replace(/-/g, ""),
    })
    .select("id")
    .single();
  if (bookError || !booking) {
    await db.from("booking_orders").delete().eq("id", order.id);
    throw new BookingError(cleanBookingError(bookError?.message || "That junior didn't save."), 500);
  }
  await db.from("booking_orders").update({ booking_id: booking.id }).eq("id", order.id);

  // Keep the standing clinic roll in sync for Thursday attendance + club email.
  try {
    const { data: roster } = await db.from("booking_clinic_players").select("id, name, archived");
    const existing = (roster ?? []).find((row) => String(row.name || "").trim().toLowerCase() === child.toLowerCase());
    if (existing?.id) {
      if (existing.archived) await db.from("booking_clinic_players").update({ archived: false }).eq("id", existing.id);
    } else {
      await db.from("booking_clinic_players").insert({ name: child, email: null, archived: false });
    }
  } catch (error) {
    console.warn("Clinic roster sync failed", error);
  }

  return { id: booking.id as string, name: child, email: "" };
}

function clinicStart(date: string | null, timeZone: string) {
  const parsed = date ? parseYmd(date) : null;
  const thursday = thursdayOfWeek(parsed ?? todayInZone(new Date(), timeZone), timeZone);
  return zonedToUtc(thursday.year, thursday.month, thursday.day, 16, 0, timeZone);
}

function juniorName(note: string | null) {
  const match = /Junior:\s*(.+)/i.exec(note || "");
  const name = match?.[1]?.split("\n")[0]?.trim() ?? "";
  return name.length >= 2 ? name : "";
}

function emailSlug(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "").slice(0, 48) || "junior";
}

async function clinicOffer(db: ReturnType<typeof bookingDb>) {
  const { data, error } = await db.from("booking_offers").select("id, capacity").eq("slug", SLUG).eq("active", true).maybeSingle();
  if (error) throw new BookingError(cleanBookingError(error.message), 503);
  if (!data) throw new BookingError("The junior clinic is not open to book yet.", 503);
  return { id: data.id as string, capacity: Number(data.capacity ?? 1) };
}

async function zone(db: ReturnType<typeof bookingDb>) {
  const { data } = await db.from("booking_settings").select("timezone, buffer_minutes").eq("id", 1).maybeSingle();
  return { timeZone: String(data?.timezone || "Australia/Sydney"), buffer: Number(data?.buffer_minutes ?? 15) };
}

function upcomingThursdays(now: Date, settings: { timeZone: string }) {
  const timeZone = settings.timeZone;
  const first = nextClinicStart(now, timeZone);
  const firstParts = partsInZone(first.at, timeZone);
  const days = [];
  for (let week = 0; week < 8; week += 1) {
    const parts = addDays(firstParts.year, firstParts.month, firstParts.day, week * 7);
    const at = zonedToUtc(parts.year, parts.month, parts.day, 16, 0, timeZone);
    if (at.getTime() <= now.getTime()) continue;
    days.push({ at, label: `${formatDay(at, timeZone)} · 4–5 pm` });
  }
  return days;
}

async function placesLeft(db: ReturnType<typeof bookingDb>, offerId: string, capacity: number, start: Date, bufferMinutes: number) {
  const end = start.getTime() + 60 * 60 * 1000;
  const buffer = bufferMinutes * 60 * 1000;
  const rangeStart = new Date(start.getTime() - buffer).toISOString();
  const rangeEnd = new Date(end + buffer).toISOString();
  const [{ data: bookings }, { data: blocks }] = await Promise.all([
    db
      .from("bookings")
      .select("offer_id, starts_at, ends_at")
      .in("status", ["held", "confirmed"])
      .lt("starts_at", rangeEnd)
      .gt("ends_at", rangeStart),
    db.from("booking_blocks").select("starts_at, ends_at").lt("starts_at", rangeEnd).gt("ends_at", rangeStart),
  ]);
  const blocked = (blocks ?? []).some((block) => overlaps(start.getTime(), end, new Date(block.starts_at as string).getTime(), new Date(block.ends_at as string).getTime()));
  if (blocked) return 0;
  let same = 0;
  let other = 0;
  for (const row of bookings ?? []) {
    const rowStart = new Date(row.starts_at as string).getTime();
    const rowEnd = new Date(row.ends_at as string).getTime() + buffer;
    if (!overlaps(start.getTime(), end + buffer, rowStart, rowEnd)) continue;
    if (row.offer_id === offerId) same += 1;
    else other += 1;
  }
  if (other > 0) return 0;
  return Math.max(0, capacity - same);
}

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number) {
  return aStart < bEnd && bStart < aEnd;
}
