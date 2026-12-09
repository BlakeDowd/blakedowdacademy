import { NextResponse } from "next/server";
import { bookingResponse } from "@/lib/booking/errors";
import { listSessionVotes } from "@/lib/booking/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const slug = url.searchParams.get("offer")?.trim() || "";
    const start = url.searchParams.get("start")?.trim() || "";
    if (!slug || !start) return NextResponse.json({ error: "Pick a time from the list." }, { status: 400 });
    return NextResponse.json(await listSessionVotes(slug, start));
  } catch (error) {
    return bookingResponse(error);
  }
}
