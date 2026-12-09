import { bookingDb } from "@/lib/booking/service";
import { BookingError, cleanBookingError } from "@/lib/booking/errors";
import { sendClinicReport } from "@/lib/booking/email";
import { clinicEmailText } from "@/lib/booking/clinicNote";
import { addDays, formatClinicDay, formatDay, formatWhen, parseYmd, thursdayOfWeek, todayInZone, ymd, zonedToUtc } from "@/lib/booking/time";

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

export type ClinicScholarship = {
  bookingId: string;
  name: string;
  startsAt: string;
  endsAt: string;
  status: string;
  whenLabel: string;
  durationLabel: string;
  note: string;
};

export type ClinicScholarshipNote = {
  bookingId: string;
  note: string;
};

export const DEFAULT_CLINIC_TOOLS = ["HackMotion", "Capto", "TrackMan", "Sportsbox", "Force plates", "Video"];
export const DEFAULT_CLINIC_USED = ["HackMotion", "Capto"];

export function cleanClinicTools(values: unknown): string[] {
  const raw = Array.isArray(values) ? values : [];
  const seen = new Set<string>();
  const tools: string[] = [];
  for (const value of raw) {
    const name = String(value ?? "")
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 40);
    if (name.length < 2) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tools.push(name);
    if (tools.length >= 24) break;
  }
  return tools;
}

function catalogFromSettings(value: unknown): string[] {
  const tools = cleanClinicTools(value);
  return tools.length > 0 ? tools : [...DEFAULT_CLINIC_TOOLS];
}

function cleanClinicEmails(values: unknown, current = ""): string[] {
  const raw = Array.isArray(values) ? values : [];
  const seen = new Set<string>();
  const emails: string[] = [];
  for (const value of [...raw, current]) {
    const email = String(value ?? "")
      .trim()
      .toLowerCase();
    if (!email.includes("@") || seen.has(email)) continue;
    seen.add(email);
    emails.push(email);
    if (emails.length >= 12) break;
  }
  return emails;
}

function thursdayKey(value: string | null) {
  const parsed = value ? parseYmd(value) : null;
  const thursday = thursdayOfWeek(parsed ?? todayInZone());
  return ymd(thursday.year, thursday.month, thursday.day);
}

/** Monday 00:00 through next Monday 00:00 for the clinic Thursday's week. */
export function clinicWeekBounds(sessionDate: string) {
  const parsed = parseYmd(sessionDate);
  if (!parsed) throw new BookingError("That clinic date is not valid.");
  const monday = addDays(parsed.year, parsed.month, parsed.day, -3);
  const sunday = addDays(parsed.year, parsed.month, parsed.day, 3);
  const nextMonday = addDays(parsed.year, parsed.month, parsed.day, 4);
  return {
    start: zonedToUtc(monday.year, monday.month, monday.day, 0, 0),
    end: zonedToUtc(nextMonday.year, nextMonday.month, nextMonday.day, 0, 0),
    weekLabel: `${formatDay(zonedToUtc(monday.year, monday.month, monday.day, 12, 0))} – ${formatDay(zonedToUtc(sunday.year, sunday.month, sunday.day, 12, 0))}`,
  };
}

function durationLabel(startsAt: string, endsAt: string) {
  const minutes = Math.max(0, Math.round((new Date(endsAt).getTime() - new Date(startsAt).getTime()) / 60_000));
  if (!minutes) return "";
  if (minutes % 60 === 0) return `${minutes / 60} hour${minutes === 60 ? "" : "s"}`;
  return `${minutes} min`;
}

function cleanScholarshipNotes(values: unknown): ClinicScholarshipNote[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const rows: ClinicScholarshipNote[] = [];
  for (const value of values) {
    if (!value || typeof value !== "object") continue;
    const bookingId = String((value as { bookingId?: unknown }).bookingId ?? "").trim();
    if (!bookingId || seen.has(bookingId)) continue;
    seen.add(bookingId);
    rows.push({
      bookingId,
      note: String((value as { note?: unknown }).note ?? "")
        .trim()
        .slice(0, 400),
    });
    if (rows.length >= 40) break;
  }
  return rows;
}

async function loadWeekScholarships(sessionDate: string, sessionId?: string): Promise<ClinicScholarship[]> {
  const db = bookingDb();
  const { start, end } = clinicWeekBounds(sessionDate);
  const { data: offer, error: offerError } = await db.from("booking_offers").select("id").eq("slug", "scholarship").maybeSingle();
  if (offerError) throw new BookingError(cleanBookingError(offerError.message), 503);
  if (!offer?.id) return [];

  const { data: bookings, error } = await db
    .from("bookings")
    .select("id, starts_at, ends_at, status, customer_id")
    .eq("offer_id", offer.id)
    .in("status", ["held", "confirmed", "completed", "noshow"])
    .gte("starts_at", start.toISOString())
    .lt("starts_at", end.toISOString())
    .order("starts_at");
  if (error) throw new BookingError(cleanBookingError(error.message), 503);
  if (!bookings?.length) return [];

  const customerIds = [...new Set(bookings.map((row) => row.customer_id as string).filter(Boolean))];
  const { data: customers, error: customerError } = customerIds.length
    ? await db.from("booking_customers").select("id, name").in("id", customerIds)
    : { data: [] as { id: string; name: string }[], error: null };
  if (customerError) throw new BookingError(cleanBookingError(customerError.message), 503);
  const nameById = new Map((customers ?? []).map((row) => [row.id as string, String(row.name || "Player")]));

  const notes = new Map<string, string>();
  if (sessionId) {
    const saved = await db.from("booking_clinic_scholarships").select("booking_id, note").eq("session_id", sessionId);
    if (!saved.error) {
      for (const row of saved.data ?? []) {
        notes.set(row.booking_id as string, String(row.note || ""));
      }
    }
  }

  return bookings.map((row) => {
    const startsAt = row.starts_at as string;
    const endsAt = row.ends_at as string;
    return {
      bookingId: row.id as string,
      name: nameById.get(row.customer_id as string) || "Player",
      startsAt,
      endsAt,
      status: row.status as string,
      whenLabel: formatWhen(new Date(startsAt)),
      durationLabel: durationLabel(startsAt, endsAt),
      note: notes.get(row.id as string) ?? "",
    };
  });
}

async function saveScholarshipNotes(sessionId: string, notes: ClinicScholarshipNote[]) {
  const db = bookingDb();
  const { error: clearError } = await db.from("booking_clinic_scholarships").delete().eq("session_id", sessionId);
  if (clearError) {
    if (/booking_clinic_scholarships|schema cache|does not exist/i.test(clearError.message)) return;
    throw new BookingError(cleanBookingError(clearError.message), 400);
  }
  const rows = notes.filter((row) => row.note);
  if (rows.length === 0) return;
  const { error } = await db.from("booking_clinic_scholarships").insert(
    rows.map((row) => ({
      session_id: sessionId,
      booking_id: row.bookingId,
      note: row.note.slice(0, 400),
    })),
  );
  if (error) {
    if (/booking_clinic_scholarships|schema cache|does not exist/i.test(error.message)) return;
    throw new BookingError(cleanBookingError(error.message), 400);
  }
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

  let settingsRes = await db
    .from("booking_settings")
    .select("clinic_email, clinic_tools, clinic_emails")
    .eq("id", 1)
    .maybeSingle();
  if (settingsRes.error && /clinic_tools|clinic_emails|schema cache/i.test(settingsRes.error.message)) {
    settingsRes = await db.from("booking_settings").select("clinic_email, clinic_tools").eq("id", 1).maybeSingle();
  }
  if (settingsRes.error && /clinic_tools|clinic_emails|schema cache/i.test(settingsRes.error.message)) {
    settingsRes = await db.from("booking_settings").select("clinic_email").eq("id", 1).maybeSingle();
  }
  const playersRes = await db.from("booking_clinic_players").select("id, name, email").eq("archived", false).order("name");
  let sessionRes = await db
    .from("booking_clinic_sessions")
    .select("id, sent_at, tools, notes")
    .eq("session_date", sessionDate)
    .maybeSingle();
  if (sessionRes.error && /tools|notes|schema cache/i.test(sessionRes.error.message)) {
    sessionRes = await db.from("booking_clinic_sessions").select("id, sent_at").eq("session_date", sessionDate).maybeSingle();
  }
  const previousRes = await db.from("booking_clinic_sessions").select("id").eq("session_date", previousDate).maybeSingle();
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

  const catalog = catalogFromSettings(settingsRes.data?.clinic_tools);
  const savedTools = cleanClinicTools(sessionRes.data?.tools);
  const defaultUsed = DEFAULT_CLINIC_USED.filter((tool) => catalog.some((item) => item.toLowerCase() === tool.toLowerCase()));
  const usedTools = savedTools.length > 0 ? savedTools : sessionRes.data?.sent_at ? [] : defaultUsed;

  return {
    date: sessionDate,
    label: formatDay(zonedToUtc(parsed.year, parsed.month, parsed.day, 16, 0)),
    clubEmail: (settingsRes.data?.clinic_email as string | null) ?? "",
    savedEmails: cleanClinicEmails(settingsRes.data?.clinic_emails, (settingsRes.data?.clinic_email as string | null) ?? ""),
    sentAt: (sessionRes.data?.sent_at as string | null) ?? null,
    tools: catalog,
    usedTools,
    notes: (sessionRes.data?.notes as string | null) ?? "",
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
    scholarshipWeek: clinicWeekBounds(sessionDate).weekLabel,
    scholarships: await loadWeekScholarships(sessionDate, sessionId).catch((error) => {
      console.warn("[clinic] load scholarships", error);
      return [] as ClinicScholarship[];
    }),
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

async function saveRoll(
  date: string,
  clubEmail: string | string[],
  present: ClinicRow[],
  extras?: { tools?: string[]; notes?: string; catalog?: string[]; scholarships?: ClinicScholarshipNote[] },
) {
  const sessionDate = thursdayKey(date);
  const db = bookingDb();
  const emails = cleanClinicEmails(Array.isArray(clubEmail) ? clubEmail : [clubEmail]);
  const email = emails[0] ?? "";
  if (Array.isArray(clubEmail) ? clubEmail.some((item) => String(item).trim() && !String(item).includes("@")) : clubEmail.trim() && !email) {
    throw new BookingError("The club email is not valid.");
  }
  const catalog = catalogFromSettings(extras?.catalog);
  const usedTools = cleanClinicTools(extras?.tools).filter((tool) =>
    catalog.some((item) => item.toLowerCase() === tool.toLowerCase()),
  );
  const notes = String(extras?.notes ?? "")
    .trim()
    .slice(0, 1200);
  const existing = await db.from("booking_settings").select("clinic_emails, clinic_email").eq("id", 1).maybeSingle();
  const savedEmails = cleanClinicEmails(
    [...(Array.isArray(existing.data?.clinic_emails) ? existing.data.clinic_emails : []), ...emails],
    email || String(existing.data?.clinic_email ?? ""),
  );
  let settingsError = (
    await db
      .from("booking_settings")
      .update({ clinic_email: email, clinic_tools: catalog, clinic_emails: savedEmails })
      .eq("id", 1)
  ).error;
  if (settingsError && /clinic_tools|clinic_emails|schema cache/i.test(settingsError.message)) {
    settingsError = (
      await db.from("booking_settings").update({ clinic_email: email, clinic_tools: catalog }).eq("id", 1)
    ).error;
  }
  if (settingsError && /clinic_tools|clinic_emails|schema cache/i.test(settingsError.message)) {
    settingsError = (await db.from("booking_settings").update({ clinic_email: email }).eq("id", 1)).error;
  }
  if (settingsError) throw new BookingError(cleanBookingError(settingsError.message), 400);

  let sessionWrite = await db
    .from("booking_clinic_sessions")
    .upsert({ session_date: sessionDate, tools: usedTools, notes }, { onConflict: "session_date" })
    .select("id")
    .single();
  if (sessionWrite.error && /tools|notes|schema cache/i.test(sessionWrite.error.message)) {
    sessionWrite = await db
      .from("booking_clinic_sessions")
      .upsert({ session_date: sessionDate }, { onConflict: "session_date" })
      .select("id")
      .single();
  }
  const session = sessionWrite.data;
  const sessionError = sessionWrite.error;
  if (sessionError) {
    const missing = /booking_clinic|schema cache|does not exist/i.test(sessionError.message);
    throw new BookingError(
      missing
        ? "Junior clinic tables are not set up yet. Run supabase/migrations/20261203120000_booking_clinic.sql in Supabase."
        : cleanBookingError(sessionError.message),
      missing ? 503 : 400,
    );
  }
  if (!session?.id) throw new BookingError("The clinic roll didn't save.", 400);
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
  await saveScholarshipNotes(sessionId, cleanScholarshipNotes(extras?.scholarships));
  return sessionDate;
}

export async function saveClinic(
  date: string,
  clubEmail: string | string[],
  present: ClinicRow[],
  extras?: { tools?: string[]; notes?: string; catalog?: string[]; scholarships?: ClinicScholarshipNote[] },
) {
  await saveRoll(date, clubEmail, present, extras);
}

export async function saveClinicEmail(clubEmail: string) {
  const db = bookingDb();
  const email = clubEmail.trim().toLowerCase();
  if (!email.includes("@")) throw new BookingError("The club email is not valid.");
  const existing = await db.from("booking_settings").select("clinic_emails, clinic_email").eq("id", 1).maybeSingle();
  const savedEmails = cleanClinicEmails(
    existing.data?.clinic_emails,
    email || String(existing.data?.clinic_email ?? ""),
  );
  let settingsError = (
    await db.from("booking_settings").update({ clinic_email: email, clinic_emails: savedEmails }).eq("id", 1)
  ).error;
  if (settingsError && /clinic_emails|schema cache/i.test(settingsError.message)) {
    settingsError = (await db.from("booking_settings").update({ clinic_email: email }).eq("id", 1)).error;
  }
  if (settingsError) throw new BookingError(cleanBookingError(settingsError.message), 400);
  return { clubEmail: email, savedEmails };
}

export async function sendClinic(
  date: string,
  clubEmail: string | string[],
  present: ClinicRow[],
  players: { id: string; name: string }[],
  extras?: { tools?: string[]; notes?: string; catalog?: string[]; scholarships?: ClinicScholarshipNote[] },
) {
  const emails = cleanClinicEmails(Array.isArray(clubEmail) ? clubEmail : [clubEmail]);
  if (emails.length === 0) throw new BookingError("Add the club email first.");
  if (present.length === 0) throw new BookingError("Tick who was there before emailing the club.");
  const email = emails[0];
  const sessionDate = await saveRoll(date, emails, present, extras);
  const parsed = parseYmd(sessionDate);
  if (!parsed) throw new BookingError("That clinic date is not valid.");
  const names = new Map(players.map((player) => [player.id, player.name]));
  const whenLabel = formatClinicDay(parsed.year, parsed.month, parsed.day);
  const reports = present.map((row) => {
    const name = names.get(row.playerId) || "Junior";
    return { name, report: row.note.trim() };
  });
  const scholarshipNotes = new Map(cleanScholarshipNotes(extras?.scholarships).map((row) => [row.bookingId, row.note]));
  const week = clinicWeekBounds(sessionDate);
  const scholarships = await loadWeekScholarships(sessionDate).catch((error) => {
    console.warn("[clinic] send scholarships", error);
    return [] as ClinicScholarship[];
  });
  const text = clinicEmailText({
    whenLabel,
    participants: reports.map((row) => row.name),
    reports,
    tools: cleanClinicTools(extras?.tools),
    notes: extras?.notes,
    scholarshipWeek: week.weekLabel,
    scholarships: scholarships.map((row) => ({
      name: row.name,
      when: row.whenLabel,
      duration: row.durationLabel,
      status: row.status,
      note: scholarshipNotes.get(row.bookingId) ?? "",
    })),
  });
  const sent = await sendClinicReport(emails, whenLabel, text);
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
