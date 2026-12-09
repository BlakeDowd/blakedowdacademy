import { NextResponse } from "next/server";
import { bookingResponse } from "@/lib/booking/errors";
import { customerCard, saveCustomerCard, squarePublicConfig } from "@/lib/booking/square";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const setup = squarePublicConfig();
    const email = new URL(request.url).searchParams.get("email")?.trim() || "";
    if (!email) return NextResponse.json(setup);
    if (!setup.enabled) return NextResponse.json({ ...setup, linked: false, last4: "" });
    const card = await customerCard(email);
    return NextResponse.json({ ...setup, linked: Boolean(card), last4: card?.last4 || "" });
  } catch (error) {
    return bookingResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      name?: unknown;
      email?: unknown;
      phone?: unknown;
      sourceId?: unknown;
    } | null;
    const saved = await saveCustomerCard({
      name: String(body?.name ?? ""),
      email: String(body?.email ?? ""),
      phone: String(body?.phone ?? ""),
      sourceId: String(body?.sourceId ?? ""),
    });
    return NextResponse.json({ linked: true, last4: saved.last4 });
  } catch (error) {
    return bookingResponse(error);
  }
}
