import { bookingDb } from "@/lib/booking/service";
import { BookingError, cleanBookingError } from "@/lib/booking/errors";
import { sendClinicReport } from "@/lib/booking/email";
import { clinicEmailText } from "@/lib/booking/clinicNote";
import { addDays, formatDay, parseYmd, thursdayOfWeek, todayInZone, ymd, zonedToUtc } from "@/lib/booking/time";

export type ClinicPlayer = {
  id: string;
  name: string;
  email: string;
};

export type ClinicRow = {
  playerId: string;
  note: string;
  report: string;
};

function thursdayKey(value: string | null) {
  const parsed = value ? parseYmd(value) : null;
  const thursday = thursdayOfWeek(parsed ?? todayInZone());
  return ymd(thursday.year, thursday.month, thursday.day);
}

function juniorNameFromNote(note: string | null | undefined): string | null {
  const match = /Junior:\s*(.+)/i.exec(String(note || ""));
  const name = match?.[1]?.split("\n")[0]?.trim() ?? "";
  return name.length >= 2 ? name.slice(0, 80) : null;
}

/** Pull confirmed junior-clinic bookings for this Thursday onto the standing roster. */
async function syncBookedJuniors(sessionDate: string) {
  const db = bookingDb();
  const parsed = parseYmd(sessionDate);
  if (!parsed) return;

  const { data: offer } = await db.from("booking_offers").select("id").eq("slug", "junior-clinic").eq("active", true).maybeSingle();
  if (!offer?.id) return;

  const start = zonedToUtc(parsed.year, parsed.month, parsed.day, 16, 0);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const { data: bookings, error } = await db
    .from("bookings")
    .select("note, customer_id")
    .eq("offer_id", offer.id)
    .in("status", ["held", "confirmed"])
    .gte("starts_at", start.toISOString())
    .lt("starts_at", end.toISOString());
  if (error || !bookings?.length) return;

  const customerIds = [...new Set(bookings.map((row) => row.customer_id as string).filter(Boolean))];
  const { data: customers } = customerIds.length
    ? await db.from("booking_customers").select("id, email").in("id", customerIds)
    : { data: [] as { id: string; email: string | null }[] };
  const emailByCustomer = new Map((customers ?? []).map((row) => [row.id as string, (row.email as string | null) ?? ""]));

  const { data: existing } = await db.from("booking_clinic_players").select("id, name, email, archived");
  const byName = new Map(
    (existing ?? []).map((row) => [(row.name as string).trim().toLowerCase(), row] as const),
  );

  for (const booking of bookings) {
    const name = juniorNameFromNote(booking.note as string | null);
    if (!name) continue;
    const key = name.toLowerCase();
    const parentEmail = emailByCustomer.get(booking.customer_id as string) || "";
    const found = byName.get(key);
    if (found) {
      if (found.archived) {
        await db.from("booking_clinic_players").update({ archived: false }).eq("id", found.id);
        found.archived = false;
      }
      if (!found.email && parentEmail) {
        await db.from("booking_clinic_players").update({ email: parentEmail }).eq("id", found.id);
        found.email = parentEmail;
      }
      continue;
    }
    const { data: created } = await db
      .from("booking_clinic_players")
      .insert({ name, email: parentEmail || null, archived: false })
      .select("id, name, email, archived")
      .maybeSingle();
    if (created) byName.set(key, created);
  }
}

export async function loadClinic(date: string | null) {
  const db = bookingDb();
  const sessionDate = thursdayKey(date);
  const parsed = parseYmd(sessionDate);
  if (!parsed) throw new BookingError("That clinic date is not valid.");
  const previous = addDays(parsed.year, parsed.month, parsed.day, -7);
  const previousDate = ymd(previous.year, previous.month, previous.day);

  try {
    await syncBookedJuniors(sessionDate);
  } catch (error) {
    // Roster sync is best-effort; missing tables still surface below.
    console.warn("[clinic] sync booked juniors", error);
  }

  const [settingsRes, playersRes, sessionRes, previousRes] = await Promise.all([
    db.from("booking_settings").select("clinic_email").eq("id", 1).maybeSingle(),
    db.from("booking_clinic_players").select("id, name, email").eq("archived", false).order("name"),
    db.from("booking_clinic_sessions").select("id, sent_at").eq("session_date", sessionDate).maybeSingle(),
    db.from("booking_clinic_sessions").select("id").eq("session_date", previousDate).maybeSingle(),
  ]);
  for (const result of [settingsRes, playersRes, sessionRes, previousRes]) {
    if (result.error) {
      const missing = /booking_clinic|schema cache|does not exist/i.test(result.error.message);
      throw new BookingError(
        missing
          ? "Junior clinic tables are not set up yet. Run supabase/migrations/20261203120000_booking_clinic.sql in Supabase."
          : cleanBookingError(result.error.message),
        503,
      );
    }
  }

  const sessionId = sessionRes.data?.id as string | undefined;
  const previousId = previousRes.data?.id as string | undefined;
  const [{ data: attendance, error: attendanceError }, { data: previousAttendance, error: previousError }] =
    await Promise.all([
      sessionId
        ? db.from("booking_clinic_attendance").select("player_id, note, report").eq("session_id", sessionId)
        : Promise.resolve({ data: [], error: null }),
      previousId
        ? db.from("booking_clinic_attendance").select("player_id").eq("session_id", previousId)
        : Promise.resolve({ data: [], error: null }),
    ]);
  if (attendanceError) throw new BookingError(cleanBookingError(attendanceError.message), 503);
  if (previousError) throw new BookingError(cleanBookingError(previousError.message), 503);

  return {
    date: sessionDate,
    label: formatDay(zonedToUtc(parsed.year, parsed.month, parsed.day, 16, 0)),
    clubEmail: (settingsRes.data?.clinic_email as string | null) ?? "",
    sentAt: (sessionRes.data?.sent_at as string | null) ?? null,
    players: (playersRes.data ?? []).map((row) => ({
      id: row.id as string,
      name: row.name as string,
      email: (row.email as string | null) ?? "",
    })),
    attendance: (attendance ?? []).map((row) => ({
      playerId: row.player_id as string,
      note: (row.note as string | null) ?? "",
      report: (row.report as string | null) ?? "",
    })),
    previousPlayerIds: (previousAttendance ?? []).map((row) => row.player_id as string),
  };
}

export async function addClinicPlayer(name: string, email: string) {
  const trimmed = name.trim();
  if (trimmed.length < 2) throw new BookingError("Add the junior's name.");
  const db = bookingDb();
  const { data, error } = await db
    .from("booking_clinic_players")
    .insert({ name: trimmed.slice(0, 80), email: email.trim().toLowerCase() || null })
    .select("id, name, email")
    .single();
  if (error) {
    const missing = /booking_clinic|schema cache|does not exist/i.test(error.message);
    throw new BookingError(
      missing
        ? "Junior clinic tables are not set up yet. Run supabase/migrations/20261203120000_booking_clinic.sql in Supabase."
        : cleanBookingError(error.message),
      missing ? 503 : 400,
    );
  }
  return { id: data.id as string, name: data.name as string, email: (data.email as string | null) ?? "" };
}

export async function archiveClinicPlayer(id: string) {
  const db = bookingDb();
  const { error } = await db.from("booking_clinic_players").update({ archived: true }).eq("id", id);
  if (error) throw new BookingError(cleanBookingError(error.message), 400);
}

async function saveRoll(date: string, clubEmail: string, present: ClinicRow[]) {
  const sessionDate = thursdayKey(date);
  const db = bookingDb();
  const email = clubEmail.trim().toLowerCase();
  if (email && !email.includes("@")) throw new BookingError("The club email is not valid.");
  const { error: settingsError } = await db.from("booking_settings").update({ clinic_email: email }).eq("id", 1);
  if (settingsError) throw new BookingError(cleanBookingError(settingsError.message), 400);

  const { data: session, error: sessionError } = await db
    .from("booking_clinic_sessions")
    .upsert({ session_date: sessionDate }, { onConflict: "session_date" })
    .select("id")
    .single();
  if (sessionError) {
    const missing = /booking_clinic|schema cache|does not exist/i.test(sessionError.message);
    throw new BookingError(
      missing
        ? "Junior clinic tables are not set up yet. Run supabase/migrations/20261203120000_booking_clinic.sql in Supabase."
        : cleanBookingError(sessionError.message),
      missing ? 503 : 400,
    );
  }
  const sessionId = session.id as string;

  const { error: clearError } = await db.from("booking_clinic_attendance").delete().eq("session_id", sessionId);
  if (clearError) throw new BookingError(cleanBookingError(clearError.message), 400);
  if (present.length > 0) {
    const { error } = await db.from("booking_clinic_attendance").insert(
      present.map((row) => ({
        session_id: sessionId,
        player_id: row.playerId,
        note: row.note.trim().slice(0, 400),
        report: row.report.trim().slice(0, 800),
      })),
    );
    if (error) throw new BookingError(cleanBookingError(error.message), 400);
  }
  return sessionDate;
}

export async function saveClinic(date: string, clubEmail: string, present: ClinicRow[]) {
  await saveRoll(date, clubEmail, present);
}

export async function sendClinic(date: string, clubEmail: string, present: ClinicRow[], players: { id: string; name: string }[]) {
  const email = clubEmail.trim().toLowerCase();
  if (!email.includes("@")) throw new BookingError("Add the club email first.");
  if (present.length === 0) throw new BookingError("Tick who was there before emailing the club.");
  const sessionDate = await saveRoll(date, email, present);
  const parsed = parseYmd(sessionDate);
  if (!parsed) throw new BookingError("That clinic date is not valid.");
  const names = new Map(players.map((player) => [player.id, player.name]));
  const whenLabel = formatDay(zonedToUtc(parsed.year, parsed.month, parsed.day, 16, 0));
  const reports = present.map((row) => {
    const name = names.get(row.playerId) || "Junior";
    // Prefer the short coaching note; fall back to the expanded report only if needed.
    const short = row.note.trim();
    const long = row.report.trim();
    return { name, report: short || long };
  });
  const text = clinicEmailText({
    whenLabel,
    participants: reports.map((row) => row.name),
    reports,
  });
  const sent = await sendClinicReport(email, whenLabel, text);
  if (!sent.ok) {
    throw new BookingError(
      sent.error?.includes("RESEND_API_KEY")
        ? "The roll is saved. Add RESEND_API_KEY on the server to email the club."
        : `The roll is saved, but the club email failed: ${sent.error || "unknown error"}`,
    );
  }
  const db = bookingDb();
  await db.from("booking_clinic_sessions").update({ sent_at: new Date().toISOString() }).eq("session_date", sessionDate);
}
