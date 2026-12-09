import { NextResponse } from "next/server";
import { requireCoach } from "@/lib/booking/admin";
import { archiveClinicPlayer, loadClinic, saveClinic, saveClinicEmail, sendClinic, type ClinicRow } from "@/lib/booking/clinic";
import { addJuniorToSheet, listSheetJuniors } from "@/lib/booking/clinicBook";
import { BookingError } from "@/lib/booking/errors";
import { formatDay, parseYmd, thursdayOfWeek, todayInZone, ymd, zonedToUtc } from "@/lib/booking/time";
import { bookingResponse } from "@/lib/booking/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await requireCoach(request);
  if (!user) return NextResponse.json({ error: "Sign in as the coach to see the clinic." }, { status: 401 });
  try {
    const date = new URL(request.url).searchParams.get("date");
    try {
      return NextResponse.json(await loadClinic(date));
    } catch (error) {
      if (error instanceof BookingError && /not set up/i.test(error.message)) {
        return NextResponse.json(await sheetOnly(date));
      }
      throw error;
    }
  } catch (error) {
    return bookingResponse(error);
  }
}

export async function POST(request: Request) {
  const user = await requireCoach(request);
  if (!user) return NextResponse.json({ error: "Sign in as the coach to change the clinic." }, { status: 401 });
  try {
    const body = (await request.json().catch(() => null)) as {
      action?: unknown;
      date?: unknown;
      name?: unknown;
      email?: unknown;
      playerId?: unknown;
      clubEmail?: unknown;
      clubEmails?: unknown;
      present?: ClinicRow[];
      players?: { id: string; name: string }[];
      tools?: unknown;
      notes?: unknown;
      catalog?: unknown;
      scholarships?: unknown;
    } | null;
    if (body?.action === "add-player" || body?.action === "add-to-sheet") {
      const saved = await addJuniorToSheet(String(body.name ?? ""), body.date ? String(body.date) : null, String(body.email ?? ""));
      return NextResponse.json(saved);
    }
    if (body?.action === "archive-player") {
      await archiveClinicPlayer(String(body.playerId ?? ""));
      return NextResponse.json({ ok: true });
    }
    if (body?.action === "save-email") {
      return NextResponse.json(await saveClinicEmail(String(body.clubEmail ?? "")));
    }
    const date = String(body?.date ?? "");
    const clubEmails = Array.isArray(body?.clubEmails)
      ? body.clubEmails.map((item) => String(item))
      : [String(body?.clubEmail ?? "")];
    const clubEmail = clubEmails.find((item) => item.trim()) ?? "";
    const present = Array.isArray(body?.present) ? body.present : [];
    const extras = {
      tools: Array.isArray(body?.tools) ? body.tools.map((item) => String(item)) : [],
      notes: String(body?.notes ?? ""),
      catalog: Array.isArray(body?.catalog) ? body.catalog.map((item) => String(item)) : [],
      scholarships: Array.isArray(body?.scholarships)
        ? body.scholarships.map((row) => ({
            bookingId: String((row as { bookingId?: unknown })?.bookingId ?? ""),
            note: String((row as { note?: unknown })?.note ?? ""),
          }))
        : [],
    };
    if (body?.action === "send") {
      await sendClinic(date, clubEmails, present, Array.isArray(body.players) ? body.players : [], extras);
      return NextResponse.json({ ok: true });
    }
    await saveClinic(date, clubEmails, present, extras);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return bookingResponse(error);
  }
}

async function sheetOnly(date: string | null) {
  const parsedInput = date ? parseYmd(date) : null;
  const thursday = thursdayOfWeek(parsedInput ?? todayInZone());
  const key = ymd(thursday.year, thursday.month, thursday.day);
  const players = await listSheetJuniors(key);
  return {
    date: key,
    label: formatDay(zonedToUtc(thursday.year, thursday.month, thursday.day, 16, 0)),
    clubEmail: "",
    savedEmails: [] as string[],
    sentAt: null,
    tools: ["HackMotion", "Capto", "TrackMan", "Sportsbox", "Force plates", "Video"],
    usedTools: ["HackMotion", "Capto"],
    notes: "",
    players,
    attendance: players.map((player) => ({ playerId: player.id, note: "", report: "" })),
    previousPlayerIds: [] as string[],
    scholarshipWeek: "",
    scholarships: [] as { bookingId: string; name: string; startsAt: string; endsAt: string; status: string; whenLabel: string; durationLabel: string; note: string }[],
  };
}
