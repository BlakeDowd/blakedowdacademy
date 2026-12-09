import { NextResponse } from "next/server";
import { bookingResponse } from "@/lib/booking/errors";
import { bookingDb } from "@/lib/booking/service";
import { joinWaitlist } from "@/lib/booking/waitlist";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      offerSlug?: unknown;
      start?: unknown;
      name?: unknown;
      email?: unknown;
      phone?: unknown;
      focus?: unknown;
      note?: unknown;
    } | null;
    const result = await joinWaitlist(bookingDb(), {
      offerSlug: String(body?.offerSlug ?? ""),
      start: String(body?.start ?? ""),
      name: String(body?.name ?? ""),
      email: String(body?.email ?? ""),
      phone: String(body?.phone ?? ""),
      focus: String(body?.focus ?? ""),
      note: String(body?.note ?? ""),
    });
    return NextResponse.json(result);
  } catch (error) {
    return bookingResponse(error);
  }
}
