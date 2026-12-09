import { NextResponse } from "next/server";
import { bookingResponse } from "@/lib/booking/errors";
import { joinNewsletter, leaveNewsletter } from "@/lib/booking/newsletter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as { name?: unknown; email?: unknown; leave?: unknown } | null;
    if (body?.leave === true) {
      return NextResponse.json(await leaveNewsletter(String(body.email ?? "")));
    }
    return NextResponse.json(await joinNewsletter(String(body?.name ?? ""), String(body?.email ?? "")));
  } catch (error) {
    return bookingResponse(error);
  }
}
