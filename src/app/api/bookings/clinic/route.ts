import { NextResponse } from "next/server";
import { requireCoach } from "@/lib/booking/admin";
import { archiveClinicPlayer, loadClinic, saveClinic, sendClinic, type ClinicRow } from "@/lib/booking/clinic";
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
      present?: ClinicRow[];
      players?: { id: string; name: string }[];
    } | null;
    if (body?.action === "add-player" || body?.action === "add-to-sheet") {
      const saved = await addJuniorToSheet(String(body.name ?? ""), body.date ? String(body.date) : null, String(body.email ?? ""));
      return NextResponse.json(saved);
    }
    if (body?.action === "archive-player") {
      await archiveClinicPlayer(String(body.playerId ?? ""));
      return NextResponse.json({ ok: true });
    }
    const date = String(body?.date ?? "");
    const clubEmail = String(body?.clubEmail ?? "");
    const present = Array.isArray(body?.present) ? body.present : [];
    if (body?.action === "send") {
      await sendClinic(date, clubEmail, present, Array.isArray(body.players) ? body.players : []);
      return NextResponse.json({ ok: true });
    }
    await saveClinic(date, clubEmail, present);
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
    sentAt: null,
    players,
    attendance: players.map((player) => ({ playerId: player.id, note: "", report: "" })),
    previousPlayerIds: [] as string[],
  };
}
