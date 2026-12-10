import { randomUUID } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { isCoachEmail } from "@/lib/coachEmails";
import { BookingError, cleanBookingError } from "@/lib/booking/errors";
import { sendCancellationEmail, sendNoShowFeeEmail, type BookingMail } from "@/lib/booking/email";
import { maybeSendEveningDeal } from "@/lib/booking/eveningDeal";
import { bookingDb, paymentsReady, reconcileHolds } from "@/lib/booking/service";
import { listWaitlist, notifyWaitlist, removeWaitlist } from "@/lib/booking/waitlist";
import { chargeSavedCard, createPaymentLink, customerCard, squareCardConfigured, squareConfigured } from "@/lib/booking/square";
import { unpackBooking } from "@/lib/booking/focus";
import { formatWhen, parseYmd, scholarshipYear, zonedToUtc } from "@/lib/booking/time";

export async function requireCoach(request?: Request) {
  const supabase = await createClient();
  const header = request?.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  const { data } = token ? await supabase.auth.getUser(token) : await supabase.auth.getUser();
  if (!data.user || !isCoachEmail(data.user.email)) return null;
  return data.user;
}

type DiaryBookingRow = {
  id: string;
  starts_at: string;
  ends_at: string;
  status: string;
  note: string | null;
  focus?: string | null;
  social_handle?: string | null;
  offer_id: string;
  customer_id: string;
  fee_order_id: string | null;
};

type OpenCreditRow = {
  id: string;
  code: string;
  remaining: number;
  recipient_name: string | null;
  recipient_email: string | null;
  offer_id: string;
  created_at: string;
  expires_at: string | null;
  note?: string | null;
  source?: string | null;
};

async function loadDiaryBookings(db: ReturnType<typeof bookingDb>, from: string, to: string) {
  const extras = [", focus, social_handle", ", focus", ""];
  let last: { data: DiaryBookingRow[] | null; error: { message: string } | null } | null = null;
  for (const extra of extras) {
    last = await selectDiary(db, from, to, extra);
    if (!last.error || !/focus|social_handle/i.test(last.error.message)) return last;
  }
  return last!;
}

async function selectDiary(db: ReturnType<typeof bookingDb>, from: string, to: string, extra: string) {
  // Dynamic column lists break Supabase's generated select parser — cast the row shape.
  const result = await db
    .from("bookings")
    .select(`id, starts_at, ends_at, status, note${extra}, offer_id, customer_id, fee_order_id`)
    .in("status", ["confirmed", "held", "noshow"])
    .gte("starts_at", from)
    .lte("starts_at", to)
    .order("starts_at");
  return {
    data: (result.data ?? null) as DiaryBookingRow[] | null,
    error: result.error,
  };
}

async function loadOpenCredits(db: ReturnType<typeof bookingDb>) {
  const full = await db
    .from("booking_credits")
    .select("id, code, remaining, recipient_name, recipient_email, offer_id, created_at, expires_at, note, source")
    .gt("remaining", 0)
    .order("created_at", { ascending: false })
    .limit(200);
  if (!full.error || !/note|source/i.test(full.error.message)) {
    return { data: (full.data ?? null) as OpenCreditRow[] | null, error: full.error };
  }
  const basic = await db
    .from("booking_credits")
    .select("id, code, remaining, recipient_name, recipient_email, offer_id, created_at, expires_at")
    .gt("remaining", 0)
    .order("created_at", { ascending: false })
    .limit(200);
  return { data: (basic.data ?? null) as OpenCreditRow[] | null, error: basic.error };
}

export async function loadAgenda(origin: string) {
  const db = bookingDb();
  try {
    await maybeSendEveningDeal(db, origin);
  } catch {
    // A missed evening email must not stop the diary.
  }
  await reconcileHolds(origin);
  const now = new Date();
  const from = new Date(now.getTime() - 200 * 24 * 60 * 60_000).toISOString();
  const to = new Date(now.getTime() + 400 * 24 * 60 * 60_000).toISOString();

  const [settingsRes, hoursRes, blocksRes, bookingsRes, creditsRes, offersRes] = await Promise.all([
    db.from("booking_settings").select("*").eq("id", 1).maybeSingle(),
    db.from("booking_hours").select("weekday, start_minute, end_minute, active").order("weekday"),
    db.from("booking_blocks").select("id, starts_at, ends_at, reason").gte("ends_at", from).order("starts_at"),
    loadDiaryBookings(db, from, to),
    loadOpenCredits(db),
    db
      .from("booking_offers")
      .select("slug, name, description, duration_minutes, price_cents, capacity, active, list_group, sort_order")
      .eq("kind", "appointment")
      .order("sort_order"),
  ]);

  for (const result of [settingsRes, hoursRes, blocksRes, bookingsRes, creditsRes, offersRes]) {
    if (result.error) throw new BookingError(cleanBookingError(result.error.message), 503);
  }

  const offerIds = new Set<string>();
  for (const row of bookingsRes.data ?? []) offerIds.add(row.offer_id);
  for (const row of creditsRes.data ?? []) offerIds.add(row.offer_id);
  const customerIds = [...new Set((bookingsRes.data ?? []).map((row) => row.customer_id))];

  const [{ data: offers }, { data: customers }] = await Promise.all([
    offerIds.size
      ? db.from("booking_offers").select("id, name, slug, capacity").in("id", [...offerIds])
      : Promise.resolve({ data: [] as { id: string; name: string; slug: string; capacity: number }[] }),
    customerIds.length
      ? db.from("booking_customers").select("id, name, email, phone, newsletter_opt_in").in("id", customerIds)
      : Promise.resolve({ data: [] as { id: string; name: string; email: string; phone: string | null; newsletter_opt_in: boolean }[] }),
  ]);

  const feeIds = (bookingsRes.data ?? []).map((row) => row.fee_order_id).filter(Boolean) as string[];
  const { data: feeOrders } = feeIds.length
    ? await db.from("booking_orders").select("id, status").in("id", feeIds)
    : { data: [] as { id: string; status: string }[] };
  const feeStatus = new Map((feeOrders ?? []).map((order) => [order.id, order.status as string]));

  const offerById = new Map((offers ?? []).map((offer) => [offer.id, offer]));
  const customerById = new Map((customers ?? []).map((customer) => [customer.id, customer]));
  const settings = settingsRes.data;

  return {
    squareReady: paymentsReady(),
    settings: settings
      ? {
          timezone: settings.timezone as string,
          slotMinutes: settings.slot_minutes as number,
          bufferMinutes: settings.buffer_minutes as number,
          minNoticeMinutes: settings.min_notice_minutes as number,
          horizonDays: settings.horizon_days as number,
          discountWithinDays: settings.discount_within_days as number,
          discountPercent: settings.discount_percent as number,
          noshowFeeCents: settings.noshow_fee_cents as number,
          location: settings.location_label as string,
        }
      : null,
    hours: (hoursRes.data ?? []).map((row) => ({
      weekday: row.weekday as number,
      startMinute: row.start_minute as number,
      endMinute: row.end_minute as number,
      active: row.active as boolean,
    })),
    blocks: blocksRes.data ?? [],
    waitlist: await listWaitlist(db),
    bookings: (bookingsRes.data ?? []).map((row) => {
      const customer = customerById.get(row.customer_id);
      const offer = offerById.get(row.offer_id);
      const stored = unpackBooking(
        row.focus as string | null | undefined,
        (row as { social_handle?: string | null }).social_handle,
        row.note as string | null,
      );
      return {
        id: row.id as string,
        startsAt: row.starts_at as string,
        endsAt: row.ends_at as string,
        status: row.status as string,
        note: stored.note || null,
        focus: stored.focus,
        repeat: stored.repeat,
        socialHandle: stored.handle,
        payAtLesson: stored.payAtLesson,
        capacity: offer?.capacity ?? 1,
        offerName: offer?.name ?? "Lesson",
        customerName: customer?.name ?? "",
        customerEmail: customer?.email ?? "",
        customerPhone: customer?.phone ?? "",
        newsletter: Boolean(customer?.newsletter_opt_in),
        feeStatus: row.fee_order_id ? feeStatus.get(row.fee_order_id) ?? null : null,
      };
    }),
    credits: (creditsRes.data ?? []).map((row) => ({
      id: row.id as string,
      code: row.code as string,
      remaining: row.remaining as number,
      recipientName: (row.recipient_name as string | null) ?? "",
      recipientEmail: (row.recipient_email as string | null) ?? "",
      offerName: offerById.get(row.offer_id)?.name ?? "Lesson",
      expiresAt: (row.expires_at as string | null) ?? null,
      note: (row.note as string | null | undefined) ?? "",
      source: (row.source as string | null | undefined) ?? "purchase",
    })),
    offers: (offersRes.data ?? [])
      .filter((row) => row.active)
      .map((row) => ({
        slug: row.slug as string,
        name: row.name as string,
        durationMinutes: row.duration_minutes as number,
      })),
    appointmentTypes: (offersRes.data ?? []).map((row) => ({
      slug: row.slug as string,
      name: row.name as string,
      description: (row.description as string | null) ?? "",
      durationMinutes: row.duration_minutes as number,
      priceCents: row.price_cents as number,
      capacity: row.capacity as number,
      active: row.active as boolean,
      listed: row.list_group === "lesson",
    })),
    scholarship: await loadScholarshipUsage(db),
    regulars: await loadLessonLeaders(db),
  };
}

async function loadLessonLeaders(db: ReturnType<typeof bookingDb>) {
  const counts = new Map<string, number>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("bookings")
      .select("customer_id")
      .in("status", ["confirmed", "completed", "noshow"])
      .order("id")
      .range(from, from + 999);
    if (error) throw new BookingError(cleanBookingError(error.message), 503);
    for (const row of data ?? []) {
      const id = String(row.customer_id);
      counts.set(id, (counts.get(id) || 0) + 1);
    }
    if (!data || data.length < 1000) break;
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40);
  if (ranked.length === 0) return [] as { name: string; lessons: number }[];
  const { data: people, error } = await db.from("booking_customers").select("id, name").in("id", ranked.map(([id]) => id));
  if (error) throw new BookingError(cleanBookingError(error.message), 503);
  const nameById = new Map((people ?? []).map((person) => [String(person.id), String(person.name)]));
  return ranked
    .map(([id, lessons]) => ({ name: nameById.get(id) || "Player", lessons }))
    .filter((row) => !/clinic|scholarship/i.test(row.name))
    .slice(0, 12);
}

async function loadScholarshipUsage(db: ReturnType<typeof bookingDb>) {
  const year = scholarshipYear();
  const empty = { year: year.label, players: [] as { name: string; email: string; used: number }[] };
  const { data: offer, error: offerError } = await db.from("booking_offers").select("id").eq("slug", "scholarship").maybeSingle();
  if (offerError) throw new BookingError(cleanBookingError(offerError.message), 503);
  if (!offer) return empty;
  const { data, error } = await db
    .from("bookings")
    .select("customer_id")
    .eq("offer_id", offer.id)
    .in("status", ["confirmed", "completed", "noshow"])
    .gte("starts_at", year.start)
    .lt("starts_at", year.end);
  if (error) throw new BookingError(cleanBookingError(error.message), 503);
  const ids = [...new Set((data ?? []).map((row) => row.customer_id as string))];
  if (ids.length === 0) return empty;
  const { data: customers, error: customerError } = await db.from("booking_customers").select("id, name, email").in("id", ids);
  if (customerError) throw new BookingError(cleanBookingError(customerError.message), 503);
  const byId = new Map((customers ?? []).map((row) => [row.id as string, row]));
  const counts = new Map<string, { name: string; email: string; used: number }>();
  for (const row of data ?? []) {
    const customer = byId.get(row.customer_id as string);
    const email = (customer?.email as string | undefined) ?? "";
    const name = (customer?.name as string | undefined) ?? "Player";
    const key = email || name;
    const current = counts.get(key) ?? { name, email, used: 0 };
    current.used += 1;
    counts.set(key, current);
  }
  return {
    year: year.label,
    players: [...counts.values()].sort((a, b) => b.used - a.used || a.name.localeCompare(b.name)),
  };
}

export async function saveSchedule(input: {
  location: string;
  bufferMinutes: number;
  minNoticeMinutes: number;
  discountWithinDays: number;
  discountPercent: number;
  noshowFeeCents: number;
  hours: { weekday: number; startMinute: number; endMinute: number; active: boolean }[];
}) {
  const activeByDay = new Map<number, { startMinute: number; endMinute: number }[]>();
  for (const row of input.hours) {
    if (!row.active) continue;
    if (row.endMinute <= row.startMinute) throw new BookingError("A block has to finish after it starts.");
    const day = activeByDay.get(row.weekday) ?? [];
    if (day.some((block) => row.startMinute < block.endMinute && block.startMinute < row.endMinute)) {
      throw new BookingError("Morning and afternoon overlap. Leave a gap between them.");
    }
    day.push(row);
    activeByDay.set(row.weekday, day);
  }
  const db = bookingDb();
  const { error } = await db.rpc("booking_set_schedule", {
    p_location: input.location,
    p_buffer: input.bufferMinutes,
    p_notice: input.minNoticeMinutes,
    p_discount_days: input.discountWithinDays,
    p_discount_percent: input.discountPercent,
    p_noshow_cents: input.noshowFeeCents,
    p_hours: input.hours,
  });
  if (error) throw new BookingError(cleanBookingError(error.message), 400);
}

export async function addBlock(input: { date: string; start: string; end: string; reason: string; timeZone: string }) {
  const day = parseYmd(input.date);
  const start = parseClock(input.start);
  const end = parseClock(input.end);
  if (!day || !start || !end) throw new BookingError("Add a date, a start, and a finish.");
  const startsAt = zonedToUtc(day.year, day.month, day.day, start.hour, start.minute, input.timeZone);
  const endsAt = zonedToUtc(day.year, day.month, day.day, end.hour, end.minute, input.timeZone);
  if (endsAt <= startsAt) throw new BookingError("The finish needs to be after the start.");
  const db = bookingDb();
  const { error } = await db.from("booking_blocks").insert({
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    reason: input.reason.trim().slice(0, 120) || null,
  });
  if (error) throw new BookingError(cleanBookingError(error.message), 400);
}

function parseClock(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

export async function removeBlock(id: string) {
  const db = bookingDb();
  const { error } = await db.from("booking_blocks").delete().eq("id", id);
  if (error) throw new BookingError(cleanBookingError(error.message), 400);
}

export async function markNoShow(id: string, origin: string) {
  const db = bookingDb();
  const { data, error } = await db.rpc("booking_mark_noshow", { p_booking_id: id });
  if (error) throw new BookingError(cleanBookingError(error.message), 400);
  const payload = (data ?? {}) as BookingMail & { already?: boolean; order_id?: string; ok?: boolean };
  if (payload.already) return;
  const orderId = payload.order_id ? String(payload.order_id) : "";
  const amount = Number(payload.amount_cents || 0);
  let payUrl: string | null = null;
  let chargedLast4 = "";
  if (orderId && amount > 0 && squareCardConfigured()) {
    try {
      const card = await customerCard(String(payload.customer_email || ""));
      if (card) {
        const charged = await chargeSavedCard({
          customerId: card.customerId,
          cardId: card.id,
          amountCents: amount,
          currency: String(payload.currency || "AUD"),
          idempotencyKey: orderId,
          note: String(payload.summary || "No-show fee"),
        });
        const { error: paidError } = await db
          .from("booking_orders")
          .update({ status: "paid", paid_at: new Date().toISOString(), square_payment_id: charged.paymentId })
          .eq("id", orderId)
          .eq("status", "pending");
        if (!paidError) chargedLast4 = charged.last4 || card.last4;
      }
    } catch (err) {
      console.error("Saved card charge failed", err);
    }
  }
  if (!chargedLast4 && orderId && amount > 0 && squareConfigured()) {
    const link = await createPaymentLink({
      idempotencyKey: orderId,
      name: "No-show fee",
      amountCents: amount,
      currency: String(payload.currency || "AUD"),
      redirectUrl: `${origin}/book/confirmed?order=${orderId}`,
      buyerEmail: String(payload.customer_email || ""),
      note: String(payload.summary || "No-show fee"),
    });
    await db
      .from("booking_orders")
      .update({
        square_payment_link_id: link.linkId,
        square_order_id: link.orderId,
        checkout_url: link.url,
      })
      .eq("id", orderId)
      .eq("status", "pending");
    payUrl = link.url;
  }
  try {
    await sendNoShowFeeEmail({ ...payload, payUrl, chargedLast4 });
  } catch (err) {
    console.error("No-show email failed", err);
  }
}

function offerSlug(name: string) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return base || "lesson";
}

export async function saveAppointmentType(input: {
  slug?: string;
  name: string;
  description: string;
  durationMinutes: number;
  priceDollars: number;
  capacity: number;
  listed: boolean;
  active: boolean;
}) {
  const name = input.name.trim();
  if (name.length < 2) throw new BookingError("Add a name for this appointment.");
  const duration = Math.round(Number(input.durationMinutes));
  const capacity = Math.round(Number(input.capacity));
  const priceCents = Math.round(Number(input.priceDollars) * 100);
  if (duration < 30 || duration > 240 || duration % 15 !== 0) {
    throw new BookingError("Length needs to be between 30 and 240 minutes, in 15 minute steps.");
  }
  if (capacity < 1 || capacity > 40) throw new BookingError("The group size needs to be between 1 and 40.");
  if (!Number.isFinite(priceCents) || priceCents < 0 || priceCents > 200000) throw new BookingError("Check the price.");

  const db = bookingDb();
  const row = {
    name: name.slice(0, 80),
    description: input.description.trim().slice(0, 2000),
    duration_minutes: duration,
    price_cents: priceCents,
    capacity,
    list_group: input.listed ? "lesson" : "coach",
    active: input.active !== false,
  };

  if (input.slug) {
    const { error } = await db.from("booking_offers").update(row).eq("slug", input.slug).eq("kind", "appointment");
    if (error) throw new BookingError(cleanBookingError(error.message), 400);
    return { slug: input.slug };
  }

  let slug = name.toLowerCase() === "scholarship lesson" ? "scholarship" : offerSlug(name);
  const { data: taken, error: takenError } = await db.from("booking_offers").select("slug").ilike("slug", `${slug}%`);
  if (takenError) throw new BookingError(cleanBookingError(takenError.message), 400);
  const used = new Set((taken ?? []).map((item) => String(item.slug)));
  if (used.has(slug)) {
    let n = 2;
    while (used.has(`${slug}-${n}`)) n += 1;
    slug = `${slug}-${n}`;
  }
  const { error } = await db.from("booking_offers").insert({
    ...row,
    slug,
    kind: "appointment",
    credits: 1,
    currency: "AUD",
    sort_order: 200,
  });
  if (error) throw new BookingError(cleanBookingError(error.message), 400);
  return { slug };
}

export async function issueCredits(rows: unknown) {
  if (!Array.isArray(rows) || rows.length === 0) throw new BookingError("Add at least one voucher.");
  if (rows.length > 500) throw new BookingError("Import 500 codes at a time.");
  const db = bookingDb();
  const { data, error } = await db.rpc("booking_issue_credits", { p_rows: rows });
  if (error) throw new BookingError(cleanBookingError(error.message), 400);
  return data ?? { added: [], errors: [] };
}

export async function importFutureLessons(rows: unknown) {
  if (!Array.isArray(rows) || rows.length === 0) throw new BookingError("Choose the lessons to bring across.");
  if (rows.length > 400) throw new BookingError("Bring across 400 lessons at a time.");
  const db = bookingDb();
  const { data: offers, error: offerError } = await db
    .from("booking_offers")
    .select("id, slug, name, duration_minutes, capacity")
    .eq("kind", "appointment");
  if (offerError) throw new BookingError(cleanBookingError(offerError.message), 503);
  const offerBySlug = new Map((offers ?? []).map((offer) => [String(offer.slug), offer]));

  const now = Date.now();
  const { data: existing, error: existingError } = await db
    .from("bookings")
    .select("offer_id, customer_id, starts_at, ends_at, note")
    .in("status", ["held", "confirmed"])
    .gt("ends_at", new Date(now).toISOString());
  if (existingError) throw new BookingError(cleanBookingError(existingError.message), 503);
  const taken = (existing ?? []).map((row) => ({
    offerId: String(row.offer_id),
    customerId: String(row.customer_id),
    start: new Date(row.starts_at as string).getTime(),
    end: new Date(row.ends_at as string).getTime(),
    note: String(row.note ?? ""),
  }));
  const customers = new Map<string, string>();
  const skipped: { name: string; message: string }[] = [];
  let added = 0;

  for (const raw of rows) {
    const item = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const name = String(item.name ?? "").trim().slice(0, 80);
    const email = String(item.email ?? "").trim().toLowerCase();
    const phone = String(item.phone ?? "").trim().slice(0, 40);
    const offer = offerBySlug.get(String(item.offerSlug ?? ""));
    const start = new Date(String(item.start ?? ""));
    const givenEnd = item.end ? new Date(String(item.end)) : null;
    const label = name || "Lesson";
    if (!offer) {
      skipped.push({ name: label, message: "Choose a lesson type for that appointment." });
      continue;
    }
    if (!name || !email.includes("@") || !email.includes(".")) {
      skipped.push({ name: label, message: "That row needs a name and an email." });
      continue;
    }
    if (Number.isNaN(start.getTime()) || start.getTime() <= now) {
      skipped.push({ name: label, message: "That lesson has already started." });
      continue;
    }
    const duration = Math.max(15, Number(offer.duration_minutes) || 60);
    const end = givenEnd && !Number.isNaN(givenEnd.getTime()) && givenEnd.getTime() > start.getTime()
      ? givenEnd
      : new Date(start.getTime() + duration * 60_000);
    const acuityId = String(item.acuityId ?? "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 40);
    const startMs = start.getTime();
    const endMs = end.getTime();
    if (acuityId && taken.some((row) => row.note.includes(`[[acuity:${acuityId}]]`))) {
      skipped.push({ name: label, message: "Already on the diary." });
      continue;
    }

    let customerId = customers.get(email);
    if (!customerId) {
      const { data: found, error: foundError } = await db.from("booking_customers").select("id, phone").eq("email", email).maybeSingle();
      if (foundError) throw new BookingError(cleanBookingError(foundError.message), 503);
      if (found) {
        customerId = String(found.id);
        if (!found.phone && phone) await db.from("booking_customers").update({ phone }).eq("id", customerId);
      } else {
        const { data: created, error: createError } = await db
          .from("booking_customers")
          .insert({ name, email, phone: phone || null, newsletter_opt_in: false })
          .select("id")
          .single();
        if (createError || !created) {
          skipped.push({ name: label, message: cleanBookingError(createError?.message || "That player didn't save.") });
          continue;
        }
        customerId = String(created.id);
      }
      customers.set(email, customerId);
    }

    if (taken.some((row) => row.customerId === customerId && row.offerId === String(offer.id) && row.start === startMs)) {
      skipped.push({ name: label, message: "Already on the diary." });
      continue;
    }
    const clashes = taken.filter((row) => startMs < row.end && endMs > row.start);
    const otherOffer = clashes.some((row) => row.offerId !== String(offer.id));
    const sameOffer = clashes.filter((row) => row.offerId === String(offer.id)).length;
    const capacity = Math.max(1, Number(offer.capacity) || 1);
    if (otherOffer || sameOffer >= capacity) {
      skipped.push({ name: label, message: "That time is already taken." });
      continue;
    }

    const paid = item.paid === true;
    const when = formatWhen(start);
    const visible = ["Brought across from the previous diary.", String(item.note ?? "").trim()].filter(Boolean).join("\n").slice(0, 1500);
    const note = [visible, "[[import:acuity]]", acuityId ? `[[acuity:${acuityId}]]` : "", paid ? "" : "[[pay:lesson]]"].filter(Boolean).join("\n");
    const summary = `${offer.name} · ${when} · ${name}`;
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
    if (orderError || !order) {
      skipped.push({ name: label, message: cleanBookingError(orderError?.message || "That lesson didn't save.") });
      continue;
    }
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
        cancel_token: randomUUID().replace(/-/g, ""),
      })
      .select("id")
      .single();
    if (bookError || !booking) {
      await db.from("booking_orders").delete().eq("id", order.id);
      skipped.push({ name: label, message: cleanBookingError(bookError?.message || "That lesson didn't save.") });
      continue;
    }
    await db.from("booking_orders").update({ booking_id: booking.id }).eq("id", order.id);
    taken.push({ offerId: String(offer.id), customerId, start: startMs, end: endMs, note });
    added += 1;
  }

  return { added, skipped };
}

export async function voidCredit(id: string) {
  const db = bookingDb();
  const { error } = await db.rpc("booking_void_credit", { p_id: id });
  if (error) throw new BookingError(cleanBookingError(error.message), 400);
}

export async function removeWait(id: string) {
  const db = bookingDb();
  await removeWaitlist(db, id);
}

export async function coachCancel(id: string, origin = "") {
  const db = bookingDb();
  const { data, error } = await db.rpc("booking_cancel_coach", { p_booking_id: id });
  if (error) throw new BookingError(cleanBookingError(error.message), 400);
  const mail = (data ?? {}) as BookingMail;
  try {
    await sendCancellationEmail(mail);
  } catch (err) {
    console.error("Cancel email failed", err);
  }
  if (mail.starts_at) {
    try {
      await notifyWaitlist(db, String(mail.starts_at), origin);
    } catch (err) {
      console.error("Waiting list notify failed", err);
    }
  }
}
