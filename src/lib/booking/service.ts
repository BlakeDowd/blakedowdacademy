import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceRoleSupabase } from "@/lib/supabaseServiceRole";
import { BookingError, cleanBookingError } from "@/lib/booking/errors";
import { sendBookingEmails, sendCancellationEmail, type BookingMail } from "@/lib/booking/email";
import { createPaymentLink, customerCard, fetchSquareOrder, squareCardConfigured, squareConfigured } from "@/lib/booking/square";
import { cleanHandle, focusLabel, isLessonFocus, isRepeat, leaderText, packNote, repeatLabel, tallyFocus, unpackBooking } from "@/lib/booking/focus";
import { alignedMinutes, buildSlots } from "@/lib/booking/slots";
import { clearWaitlistForBooking, holdRegularLessons, notifyWaitlist } from "@/lib/booking/waitlist";
import { DEALS_INCLUDE_GROUPS, NIGHT_BEFORE_HOUR, NIGHT_BEFORE_PERCENT, NEXT_DAY_PERCENT, dealPercent, dealPrice } from "@/lib/booking/price";
import { addDays, parseYmd, partsInZone, todayInZone } from "@/lib/booking/time";
import { maybeSendEveningDeal } from "@/lib/booking/eveningDeal";

type Json = Record<string, unknown>;

export function bookingDb() {
  const db = createServiceRoleSupabase();
  if (!db) throw new BookingError("Booking storage is not connected.", 503);
  return db;
}

function asMail(value: Json | null): BookingMail {
  return (value ?? {}) as BookingMail;
}

function tomorrowPercent(timeZone: string, capacity: number, listCents: number) {
  if (listCents <= 0) return 0;
  if (capacity > 1 && !DEALS_INCLUDE_GROUPS) return 0;
  const hour = partsInZone(new Date(), timeZone).hour;
  return hour >= NIGHT_BEFORE_HOUR ? NIGHT_BEFORE_PERCENT : NEXT_DAY_PERCENT;
}

async function chargedAmount(db: SupabaseClient, slug: string, startIso: string | null, orderId: string, sqlAmount: number) {
  if (!startIso || sqlAmount <= 0) return sqlAmount;
  const { data: offer } = await db.from("booking_offers").select("price_cents, capacity, kind").eq("slug", slug).maybeSingle();
  if (!offer || offer.kind !== "appointment") return sqlAmount;
  const list = Number(offer.price_cents || 0);
  const { data: settings } = await db.from("booking_settings").select("timezone").eq("id", 1).maybeSingle();
  const timeZone = String(settings?.timezone || "Australia/Sydney");
  const now = new Date();
  const nowParts = partsInZone(now, timeZone);
  const start = new Date(startIso);
  const startParts = partsInZone(start, timeZone);
  const percent = dealPercent({
    startMs: start.getTime(),
    nowMs: now.getTime(),
    startDay: startParts,
    today: { year: nowParts.year, month: nowParts.month, day: nowParts.day },
    tomorrow: addDays(nowParts.year, nowParts.month, nowParts.day, 1),
    hour: nowParts.hour,
    capacity: Number(offer.capacity ?? 1),
    listCents: list,
  });
  const price = dealPrice(list, percent);
  if (price !== sqlAmount) {
    const { error } = await db.from("booking_orders").update({ amount_cents: price }).eq("id", orderId);
    if (error) return sqlAmount;
  }
  return price;
}

async function rpc(db: SupabaseClient, fn: string, args: Record<string, unknown>) {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new BookingError(cleanBookingError(error.message), /not turned on|schema cache/i.test(error.message) ? 503 : 400);
  return (data ?? {}) as Json;
}

export async function claimEmail(db: SupabaseClient, orderId: string) {
  const { data, error } = await db
    .from("booking_orders")
    .update({ emailed_at: new Date().toISOString() })
    .eq("id", orderId)
    .is("emailed_at", null)
    .select("id");
  if (error) return false;
  return (data?.length ?? 0) > 0;
}

async function releaseEmail(db: SupabaseClient, orderId: string) {
  await db.from("booking_orders").update({ emailed_at: null }).eq("id", orderId);
}

export async function notifyPaid(db: SupabaseClient, payload: Json, origin: string) {
  if (payload.already === true) return;
  const orderId = String(payload.order_id || "");
  if (!orderId) return;
  const claimed = await claimEmail(db, orderId);
  if (!claimed) return;
  try {
    const enriched = await withFocusMail(db, payload);
    const cadence = isRepeat(String(enriched.repeat || "")) ? String(enriched.repeat) : "";
    const dates =
      cadence && enriched.booking_id
        ? await holdRegularLessons(db, String(enriched.booking_id), cadence as "weekly" | "fortnight")
        : [];
    await sendBookingEmails(asMail({ ...enriched, repeat_label: repeatLabel(cadence), repeat_dates: dates }), origin);
  } catch (error) {
    console.error("Booking email failed", error);
    await releaseEmail(db, orderId);
    return;
  }
  const bookingId = String(payload.booking_id || "");
  if (bookingId) {
    try {
      await clearWaitlistForBooking(db, bookingId);
    } catch (error) {
      console.error("Waiting list clear failed", error);
    }
  }
}

export async function markPaid(orderId: string, paymentId: string | null, squareOrderId: string | null, origin: string) {
  const db = bookingDb();
  const payload = await rpc(db, "booking_mark_paid", {
    p_order_id: orderId,
    p_square_payment_id: paymentId,
    p_square_order_id: squareOrderId,
  });
  await notifyPaid(db, payload, origin);
  return payload;
}

export async function reconcileHolds(origin: string) {
  const db = bookingDb();
  const { data: stale, error } = await db
    .from("bookings")
    .select("id, order_id")
    .eq("status", "held")
    .lt("hold_expires_at", new Date().toISOString());
  if (error || !stale?.length) return;

  for (const row of stale) {
    if (!row.order_id) {
      await db.from("bookings").update({ status: "expired" }).eq("id", row.id).eq("status", "held");
      continue;
    }
    const { data: order } = await db
      .from("booking_orders")
      .select("id, status, square_order_id, square_payment_id")
      .eq("id", row.order_id)
      .maybeSingle();
    if (!order) {
      await db.from("bookings").update({ status: "expired" }).eq("id", row.id).eq("status", "held");
      continue;
    }
    if (order.status === "paid") {
      await markPaid(order.id, order.square_payment_id, order.square_order_id, origin);
      continue;
    }
    if (order.square_order_id) {
      const square = await fetchSquareOrder(order.square_order_id);
      if (square?.state === "COMPLETED") {
        await markPaid(order.id, square.paymentId ?? order.square_payment_id, order.square_order_id, origin);
        continue;
      }
    }
    await db.from("bookings").update({ status: "expired" }).eq("id", row.id).eq("status", "held");
    if (order.status === "pending") {
      await db.from("booking_orders").update({ status: "failed" }).eq("id", order.id).eq("status", "pending");
    }
  }
}

export async function listOffers() {
  const db = bookingDb();
  const columns = "slug, name, description, kind, list_group, credits, duration_minutes, price_cents, currency, sort_order";
  const full = await db
    .from("booking_offers")
    .select(`${columns}, capacity`)
    .eq("active", true)
    .in("kind", ["appointment", "package", "voucher"])
    .order("sort_order", { ascending: true });
  const result =
    full.error && /capacity/i.test(full.error.message)
      ? await db
          .from("booking_offers")
          .select(columns)
          .eq("active", true)
          .in("kind", ["appointment", "package", "voucher"])
          .order("sort_order", { ascending: true })
      : full;
  if (result.error) throw new BookingError(cleanBookingError(result.error.message), 503);
  return (result.data ?? []).map((offer) => ({
    slug: offer.slug as string,
    name: offer.name as string,
    description: offer.description as string,
    kind: offer.kind as string,
    listGroup: offer.list_group as string,
    credits: offer.credits as number,
    durationMinutes: offer.duration_minutes as number | null,
    priceCents: offer.price_cents as number,
    currency: offer.currency as string,
    capacity: Number((offer as { capacity?: number }).capacity ?? 1),
  }));
}

export async function listSlots(slug: string, fromRaw: string | null, daysRaw: string | null, origin: string) {
  const db = bookingDb();
  await reconcileHolds(origin);

  const { data: offer, error: offerError } = await db
    .from("booking_offers")
    .select("id, duration_minutes, capacity, kind, active, price_cents")
    .eq("slug", slug)
    .maybeSingle();
  if (offerError) throw new BookingError(cleanBookingError(offerError.message), 503);
  if (!offer || !offer.active || offer.kind !== "appointment" || !offer.duration_minutes) {
    throw new BookingError("That lesson is not on the calendar.", 404);
  }

  const { data: settings, error: settingsError } = await db.from("booking_settings").select("*").eq("id", 1).maybeSingle();
  if (settingsError || !settings) throw new BookingError(cleanBookingError(settingsError?.message || "Booking is not set up yet."), 503);

  const { data: hours, error: hoursError } = await db
    .from("booking_hours")
    .select("weekday, start_minute, end_minute, active")
    .eq("active", true);
  if (hoursError) throw new BookingError(cleanBookingError(hoursError.message), 503);

  const timeZone = String(settings.timezone || "Australia/Sydney");
  const from = (fromRaw && parseYmd(fromRaw)) || todayInZone(new Date(), timeZone);
  const dayCount = Math.min(21, Math.max(1, Number(daysRaw) || 14));
  const rangeStart = new Date();
  const rangeEnd = new Date(rangeStart.getTime() + (Number(settings.horizon_days) + 2) * 24 * 60 * 60_000);

  const [{ data: bookings, error: bookingsError }, { data: blocks, error: blocksError }] = await Promise.all([
    db
      .from("bookings")
      .select("offer_id, starts_at, ends_at, status")
      .in("status", ["held", "confirmed"])
      .lt("starts_at", rangeEnd.toISOString())
      .gt("ends_at", rangeStart.toISOString()),
    db
      .from("booking_blocks")
      .select("starts_at, ends_at")
      .lt("starts_at", rangeEnd.toISOString())
      .gt("ends_at", rangeStart.toISOString()),
  ]);
  if (bookingsError) throw new BookingError(cleanBookingError(bookingsError.message), 503);
  if (blocksError) throw new BookingError(cleanBookingError(blocksError.message), 503);
  try {
    await maybeSendEveningDeal(db, origin);
  } catch {
    // A missed evening email must not stop the times from loading.
  }

  const days = buildSlots({
    timeZone,
    from,
    dayCount,
    durationMinutes: offer.duration_minutes,
    slotMinutes: settings.slot_minutes,
    bufferMinutes: settings.buffer_minutes,
    minNoticeMinutes: settings.min_notice_minutes,
    horizonDays: settings.horizon_days,
    capacity: offer.capacity,
    offerId: offer.id,
    listPriceCents: offer.price_cents,
    discountWithinDays: settings.discount_within_days,
    discountPercent: settings.discount_percent,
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

  return {
    timezone: timeZone,
    location: settings.location_label as string,
    durationMinutes: offer.duration_minutes as number,
    listPriceCents: offer.price_cents as number,
    discountWithinDays: 1,
    discountPercent: tomorrowPercent(timeZone, offer.capacity as number, offer.price_cents as number),
    noshowFeeCents: settings.noshow_fee_cents as number,
    capacity: offer.capacity as number,
    days,
  };
}

async function rememberBookingMeta(db: SupabaseClient, bookingId: string, focus: string, note: string, handle: string, repeat: string) {
  const packed = packNote(focus, note, handle, repeat);
  const keptNote = repeat ? packNote("", note, "", repeat) : note || null;
  const { error } = await db
    .from("bookings")
    .update({ focus: focus || null, social_handle: handle || null, note: keptNote })
    .eq("id", bookingId);
  if (!error) return;
  await db.from("bookings").update({ note: packed }).eq("id", bookingId);
}

async function withFocusMail(db: SupabaseClient, payload: Json) {
  const bookingId = String(payload.booking_id || "");
  if (!bookingId) return payload;
  const stored = await readStoredFocus(db, bookingId);
  const { data: booking } = await db.from("bookings").select("offer_id").eq("id", bookingId).maybeSingle();
  let group = false;
  if (booking?.offer_id) {
    const { data: offer } = await db.from("booking_offers").select("capacity").eq("id", booking.offer_id).maybeSingle();
    group = Number(offer?.capacity ?? 1) > 1;
  }
  return { ...payload, focus_label: stored.label, social_handle: stored.handle || null, repeat: stored.repeat, group };
}

async function readStoredFocus(db: SupabaseClient, bookingId: string) {
  const row = await readBookingRow(db, bookingId);
  const unpacked = unpackBooking(row?.focus, row?.social_handle, row?.note);
  return { ...unpacked, label: focusLabel(unpacked.focus) };
}

async function readBookingRow(db: SupabaseClient, bookingId: string) {
  const selects = ["focus, social_handle, note", "focus, note", "note"];
  for (const columns of selects) {
    const result = await db.from("bookings").select(columns).eq("id", bookingId).maybeSingle();
    if (!result.error) {
      const data = result.data as { focus?: string | null; social_handle?: string | null; note?: string | null } | null;
      return data;
    }
    if (!/focus|social_handle/i.test(result.error.message)) return null;
  }
  return null;
}

export async function listSessionVotes(slug: string, startIso: string) {
  const db = bookingDb();
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) throw new BookingError("Pick a time from the list.");
  const { data: offer, error } = await db.from("booking_offers").select("id, capacity, kind").eq("slug", slug).maybeSingle();
  if (error) throw new BookingError(cleanBookingError(error.message), 503);
  if (!offer || offer.kind !== "appointment") return { group: false, votes: [], total: 0, leader: "No votes yet." };
  const group = Number(offer.capacity ?? 1) > 1;
  const rows = await focusRows(db, String(offer.id), start.toISOString());
  const votes = tallyFocus(rows.map((row) => unpackBooking(row.focus, null, row.note).focus));
  return { group, votes, total: votes.reduce((sum, vote) => sum + vote.count, 0), leader: leaderText(votes) };
}

async function focusRows(db: SupabaseClient, offerId: string, startIso: string) {
  const full = await db
    .from("bookings")
    .select("focus, note")
    .eq("offer_id", offerId)
    .eq("starts_at", startIso)
    .in("status", ["held", "confirmed"]);
  if (!full.error) return (full.data ?? []) as { focus: string | null; note: string | null }[];
  if (!/focus/i.test(full.error.message)) return [];
  const basic = await db
    .from("bookings")
    .select("note")
    .eq("offer_id", offerId)
    .eq("starts_at", startIso)
    .in("status", ["held", "confirmed"]);
  return (basic.data ?? []).map((row) => ({ focus: null as string | null, note: row.note as string | null }));
}

async function failOrder(orderId: string) {
  const db = bookingDb();
  await db.from("bookings").update({ status: "expired" }).eq("order_id", orderId).eq("status", "held");
  await db.from("booking_orders").update({ status: "failed" }).eq("id", orderId).eq("status", "pending");
}

async function assertListedStart(db: SupabaseClient, slug: string, startIso: string) {
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) throw new BookingError("Pick a time from the list.");
  const { data: offer, error: offerError } = await db
    .from("booking_offers")
    .select("kind, duration_minutes")
    .eq("slug", slug)
    .maybeSingle();
  if (offerError || !offer || offer.kind !== "appointment" || !offer.duration_minutes) return;

  const { data: settings } = await db.from("booking_settings").select("timezone").eq("id", 1).maybeSingle();
  const timeZone = String(settings?.timezone || "Australia/Sydney");
  const parts = partsInZone(start, timeZone);
  const minute = parts.hour * 60 + parts.minute;
  const { data: hours, error: hoursError } = await db
    .from("booking_hours")
    .select("start_minute, end_minute")
    .eq("active", true)
    .eq("weekday", parts.weekday);
  if (hoursError) return;

  const duration = offer.duration_minutes as number;
  const listed = (hours ?? []).some((row) =>
    alignedMinutes(row.start_minute as number, row.end_minute as number, duration).includes(minute),
  );
  if (!listed) throw new BookingError("Pick a time from the list.");
}

async function attachSavedCard(db: SupabaseClient, bookingId: string, email: string) {
  if (!squareCardConfigured()) return;
  const card = await customerCard(email);
  if (!card) return;
  const { data } = await db.from("bookings").select("note").eq("id", bookingId).maybeSingle();
  const note = String(data?.note || "")
    .replace(/\n?\[\[card:[^\]]+\]\]/g, "")
    .trim();
  await db
    .from("bookings")
    .update({ note: `${note}\n[[card:${card.customerId}]]`.trim() })
    .eq("id", bookingId);
}

async function confirmAtLesson(db: SupabaseClient, payload: Json, origin: string) {
  const bookingId = String(payload.booking_id || "");
  const orderId = String(payload.order_id || "");
  const { data: booking } = await db
    .from("bookings")
    .select("id, note, cancel_token, starts_at, status")
    .eq("id", bookingId)
    .maybeSingle();
  if (!booking || booking.status !== "held") throw new BookingError("That time was just taken. Pick another.");
  const note = `${String(booking.note || "").replace(/\n?\[\[pay:lesson\]\]/g, "").trim()}\n[[pay:lesson]]`.trim();
  const { data: confirmed, error: bookError } = await db
    .from("bookings")
    .update({ status: "confirmed", hold_expires_at: null, note })
    .eq("id", bookingId)
    .eq("status", "held")
    .select("id");
  if (bookError || !confirmed?.length) throw new BookingError("That time was just taken. Pick another.");
  const summary = String(payload.summary || "");
  const nextSummary = summary.includes("pay at the lesson") ? summary : `${summary} · pay at the lesson`;
  const { error: orderError } = await db
    .from("booking_orders")
    .update({ status: "paid", paid_at: new Date().toISOString(), summary: nextSummary })
    .eq("id", orderId)
    .eq("status", "pending");
  if (orderError) throw new BookingError(cleanBookingError(orderError.message), 500);
  const { data: settings } = await db.from("booking_settings").select("location_label, noshow_fee_cents").eq("id", 1).maybeSingle();
  await notifyPaid(
    db,
    {
      ...payload,
      kind: "appointment",
      summary: nextSummary,
      offer_name: payload.item_name || payload.offer_name,
      starts_at: booking.starts_at,
      cancel_token: booking.cancel_token,
      location: settings?.location_label,
      noshow_fee_cents: settings?.noshow_fee_cents,
      paid_by_card: false,
    },
    origin,
  );
}

export async function checkout(input: {
  offerSlug: string;
  start: string | null;
  name: string;
  email: string;
  phone: string;
  note: string;
  focus: string;
  social: boolean;
  socialHandle: string;
  creditCode: string;
  recipientName: string;
  recipientEmail: string;
  recipientNote: string;
  newsletter: boolean;
  repeat: string;
  payByCard: boolean;
  policyAccepted: boolean;
  origin: string;
}) {
  const db = bookingDb();
  await reconcileHolds(input.origin);
  if (input.offerSlug === "on-course" && input.start) {
    throw new BookingError("Contact Blake to book an on-course lesson.");
  }
  if (input.start) {
    await assertListedStart(db, input.offerSlug, input.start);
    if (!isLessonFocus(input.focus)) throw new BookingError("Choose the focus of the lesson.");
    if (!input.policyAccepted) throw new BookingError("Tick that you accept the fee for cancelling inside 24 hours.");
    if (squareCardConfigured()) {
      const { data: settings } = await db.from("booking_settings").select("noshow_fee_cents").eq("id", 1).maybeSingle();
      if (Number(settings?.noshow_fee_cents || 0) > 0) {
        const card = await customerCard(input.email);
        if (!card) throw new BookingError("Link a card for the no-show fee. It is not charged today.");
      }
    }
  }
  const cleanNote = input.note.trim().slice(0, 400);
  const repeat = input.start && isRepeat(input.repeat) ? input.repeat : "";
  const handle = input.start && input.social ? cleanHandle(input.socialHandle) : "";
  if (input.start && input.social && !handle) {
    throw new BookingError("Add the Instagram or handle so the post can tag you.");
  }
  const payload = await rpc(db, "booking_checkout", {
    p_offer_slug: input.offerSlug,
    p_start: input.start,
    p_name: input.name,
    p_email: input.email,
    p_phone: input.phone,
    p_note: input.focus || handle || repeat ? packNote(input.focus, cleanNote, handle, repeat) : cleanNote,
    p_credit_code: input.creditCode,
    p_recipient_name: input.recipientName,
    p_recipient_email: input.recipientEmail,
    p_recipient_note: input.recipientNote,
    p_newsletter: input.newsletter,
  });

  if ((input.focus || handle || repeat) && payload.booking_id) {
    await rememberBookingMeta(db, String(payload.booking_id), input.focus, cleanNote, handle, repeat);
  }
  if (payload.booking_id && input.start) {
    await attachSavedCard(db, String(payload.booking_id), input.email);
  }

  if (payload.mode === "confirmed") {
    await notifyPaid(db, payload, input.origin);
    return { mode: "confirmed" as const, orderId: String(payload.order_id) };
  }

  if (input.start && !input.payByCard && payload.mode === "pay" && payload.booking_id) {
    await confirmAtLesson(db, payload, input.origin);
    return { mode: "confirmed" as const, orderId: String(payload.order_id) };
  }

  const orderId = String(payload.order_id);
  const amount = await chargedAmount(db, input.offerSlug, input.start, orderId, Number(payload.amount_cents || 0));
  if (!squareConfigured()) {
    if (process.env.BOOKING_ALLOW_UNPAID === "1") {
      await markPaid(orderId, null, null, input.origin);
      return { mode: "confirmed" as const, orderId };
    }
    await failOrder(orderId);
    throw new BookingError("Card payments are not connected yet. Add the Square keys, then try again.", 503);
  }

  try {
    const link = await createPaymentLink({
      idempotencyKey: orderId,
      name: String(payload.item_name || "Lesson"),
      amountCents: amount,
      currency: String(payload.currency || "AUD"),
      redirectUrl: `${input.origin}/book/confirmed?order=${orderId}`,
      buyerEmail: String(payload.customer_email || input.email),
      note: String(payload.summary || payload.item_name || "Lesson"),
    });
    const { error } = await db
      .from("booking_orders")
      .update({
        square_payment_link_id: link.linkId,
        square_order_id: link.orderId,
        checkout_url: link.url,
      })
      .eq("id", orderId)
      .eq("status", "pending");
    if (error) throw new BookingError(cleanBookingError(error.message), 500);
    return { mode: "pay" as const, orderId, checkoutUrl: link.url };
  } catch (error) {
    await failOrder(orderId);
    throw error;
  }
}

export async function syncOrder(orderId: string, origin: string) {
  const db = bookingDb();
  const { data: order, error } = await db
    .from("booking_orders")
    .select("id, status, kind, purpose, summary, amount_cents, currency, checkout_url, credit_code, attention, square_order_id, square_payment_id, offer_id, booking_id")
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw new BookingError(cleanBookingError(error.message), 503);
  if (!order) throw new BookingError("That payment could not be found.", 404);

  if (order.status === "pending" && order.square_order_id) {
    const square = await fetchSquareOrder(order.square_order_id);
    if (square?.state === "COMPLETED") {
      await markPaid(order.id, square.paymentId ?? null, order.square_order_id, origin);
    }
  }

  const { data: fresh } = await db
    .from("booking_orders")
    .select("id, status, kind, purpose, summary, checkout_url, credit_code, attention, offer_id, booking_id")
    .eq("id", orderId)
    .maybeSingle();
  const current = fresh ?? order;

  let startsAt: string | null = null;
  let offerName: string | null = null;
  let redeemSlug: string | null = null;
  let credits: number | null = null;
  const { data: offer } = await db
    .from("booking_offers")
    .select("name, slug, credits, redeems_offer_id, kind")
    .eq("id", current.offer_id)
    .maybeSingle();
  offerName = offer?.name ?? null;
  credits = offer?.credits ?? null;
  if (offer?.kind === "appointment") redeemSlug = offer.slug;
  else if (offer?.redeems_offer_id) {
    const { data: redeem } = await db.from("booking_offers").select("slug").eq("id", offer.redeems_offer_id).maybeSingle();
    redeemSlug = redeem?.slug ?? null;
  }
  if (current.booking_id) {
    const { data: booking } = await db.from("bookings").select("starts_at, status").eq("id", current.booking_id).maybeSingle();
    if (booking?.status === "confirmed" || booking?.status === "held") startsAt = booking.starts_at;
  }

  const { data: settings } = await db.from("booking_settings").select("location_label, timezone").eq("id", 1).maybeSingle();

  return {
    status: current.status as string,
    kind: current.kind as string,
    purpose: (current.purpose as string) || "booking",
    summary: current.summary as string | null,
    offerName,
    startsAt,
    creditCode:
      current.status === "paid" && current.kind !== "appointment" ? (current.credit_code as string | null) : null,
    redeemSlug,
    credits,
    attention: Boolean(current.attention),
    payAtLesson: String(current.summary || "").includes("pay at the lesson"),
    checkoutUrl: current.status === "pending" ? (current.checkout_url as string | null) : null,
    location: (settings?.location_label as string) || "Stonecutters Ridge Golf Club",
    timezone: (settings?.timezone as string) || "Australia/Sydney",
  };
}

export function paymentsReady() {
  return squareConfigured();
}

export async function previewOrCancel(token: string, apply: boolean, origin = "") {
  const db = bookingDb();
  const payload = await rpc(db, "booking_cancel_token", { p_token: token, p_apply: apply });
  if (apply && payload.ok === true) {
    try {
      await sendCancellationEmail(asMail(payload));
    } catch (error) {
      console.error("Cancel email failed", error);
    }
    if (payload.starts_at) {
      try {
        await notifyWaitlist(db, String(payload.starts_at), origin);
      } catch (error) {
        console.error("Waiting list notify failed", error);
      }
    }
  }
  return payload;
}
