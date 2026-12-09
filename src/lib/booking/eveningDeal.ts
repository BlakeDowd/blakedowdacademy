import type { SupabaseClient } from "@supabase/supabase-js";
import { sendEveningDealEmail } from "@/lib/booking/email";
import { NIGHT_BEFORE_HOUR } from "@/lib/booking/price";
import { buildSlots } from "@/lib/booking/slots";
import { addDays, formatDay, formatMoney, partsInZone, ymd, zonedToUtc } from "@/lib/booking/time";

/** After 6 pm Sydney, email the 20% rate for tomorrow's open individual lessons. Once per date. */
export async function maybeSendEveningDeal(db: SupabaseClient, origin: string) {
  const { data: settings } = await db
    .from("booking_settings")
    .select("timezone, slot_minutes, buffer_minutes, min_notice_minutes, horizon_days")
    .eq("id", 1)
    .maybeSingle();
  const timeZone = String(settings?.timezone || "Australia/Sydney");
  const now = new Date();
  const nowParts = partsInZone(now, timeZone);
  if (nowParts.hour < NIGHT_BEFORE_HOUR) return;

  const tomorrow = addDays(nowParts.year, nowParts.month, nowParts.day, 1);
  const key = `evening-deal:${ymd(tomorrow.year, tomorrow.month, tomorrow.day)}`;
  const { data: already } = await db.from("booking_blocks").select("id").eq("reason", key).limit(1);
  if (already && already.length > 0) return;

  const { data: offers } = await db
    .from("booking_offers")
    .select("id, slug, name, duration_minutes, price_cents, currency, capacity")
    .eq("active", true)
    .eq("kind", "appointment");
  const individual = (offers ?? []).filter((offer) => Number(offer.capacity ?? 1) === 1 && Number(offer.price_cents) > 0);
  if (individual.length === 0) return;

  const rangeStart = zonedToUtc(tomorrow.year, tomorrow.month, tomorrow.day, 0, 0, timeZone);
  const rangeEnd = new Date(rangeStart.getTime() + 24 * 60 * 60 * 1000);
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

  const hourRows = (hours ?? []).map((row) => ({
    weekday: row.weekday as number,
    startMinute: row.start_minute as number,
    endMinute: row.end_minute as number,
  }));
  const busy = (bookings ?? []).map((row) => ({
    startMs: new Date(row.starts_at as string).getTime(),
    endMs: new Date(row.ends_at as string).getTime(),
    offerId: row.offer_id as string,
  }));
  const blocked = (blocks ?? []).map((row) => ({
    startMs: new Date(row.starts_at as string).getTime(),
    endMs: new Date(row.ends_at as string).getTime(),
  }));

  const lines: string[] = [];
  for (const offer of individual) {
    const currency = String(offer.currency || "AUD");
    const days = buildSlots({
      timeZone,
      from: tomorrow,
      dayCount: 1,
      durationMinutes: Number(offer.duration_minutes),
      slotMinutes: Number(settings?.slot_minutes ?? 30),
      bufferMinutes: Number(settings?.buffer_minutes ?? 15),
      minNoticeMinutes: Number(settings?.min_notice_minutes ?? 120),
      horizonDays: Number(settings?.horizon_days ?? 60),
      capacity: 1,
      offerId: String(offer.id),
      listPriceCents: Number(offer.price_cents),
      discountWithinDays: 1,
      discountPercent: 20,
      hours: hourRows,
      busy,
      blocks: blocked,
      now,
    });
    for (const day of days) {
      for (const slot of day.slots) {
        if (slot.full || slot.priceCents >= slot.listPriceCents) continue;
        lines.push(
          `${offer.name} · ${slot.label} · ${formatMoney(slot.priceCents, currency)} · ${origin}/book/${offer.slug}`,
        );
      }
    }
  }
  if (lines.length === 0) return;

  const { data: people } = await db.from("booking_customers").select("email").eq("newsletter_opt_in", true).limit(400);
  const bcc = (people ?? []).map((person) => String(person.email || ""));
  const noon = zonedToUtc(tomorrow.year, tomorrow.month, tomorrow.day, 12, 0, timeZone);
  const sent = await sendEveningDealEmail({ dateLabel: formatDay(noon, timeZone), lines, bcc });
  if (!sent) return;

  await db.from("booking_blocks").insert({
    starts_at: "2000-01-01T00:00:00.000Z",
    ends_at: "2000-01-01T00:01:00.000Z",
    reason: key,
  });
}
