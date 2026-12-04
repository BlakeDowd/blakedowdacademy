import { NextResponse } from "next/server";
import { bookingResponse, publicOrigin } from "@/lib/booking/errors";
import { bookJuniorClinic, listJuniorClinics } from "@/lib/booking/clinicBook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    return NextResponse.json(await listJuniorClinics(publicOrigin(request)));
  } catch (error) {
    return bookingResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      child?: unknown;
      parent?: unknown;
      email?: unknown;
      phone?: unknown;
      start?: unknown;
      member?: unknown;
    } | null;
    return NextResponse.json(
      await bookJuniorClinic({
        child: String(body?.child ?? ""),
        parent: String(body?.parent ?? ""),
        email: String(body?.email ?? ""),
        phone: String(body?.phone ?? ""),
        start: String(body?.start ?? ""),
        member: body?.member === true,
        origin: publicOrigin(request),
      }),
    );
  } catch (error) {
    return bookingResponse(error);
  }
}
