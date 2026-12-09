import { NextResponse } from "next/server";
import { requireCoach } from "@/lib/booking/admin";
import { bookingResponse } from "@/lib/booking/errors";
import { listNewsletter, publishNewsletter } from "@/lib/booking/newsletter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await requireCoach(request);
  if (!user) return NextResponse.json({ error: "Sign in as the coach to see the newsletter." }, { status: 401 });
  try {
    return NextResponse.json(await listNewsletter());
  } catch (error) {
    return bookingResponse(error);
  }
}

export async function POST(request: Request) {
  const user = await requireCoach(request);
  if (!user) return NextResponse.json({ error: "Sign in as the coach to send the newsletter." }, { status: 401 });
  try {
    const body = (await request.json().catch(() => null)) as {
      subject?: unknown;
      note?: unknown;
      body?: unknown;
      updateIds?: unknown;
      winIds?: unknown;
    } | null;
    const ids = (value: unknown) => (Array.isArray(value) ? value.map((item) => String(item)).slice(0, 40) : []);
    return NextResponse.json(
      await publishNewsletter({
        subject: String(body?.subject ?? ""),
        note: String(body?.note ?? body?.body ?? ""),
        updateIds: ids(body?.updateIds),
        winIds: ids(body?.winIds),
      }),
    );
  } catch (error) {
    return bookingResponse(error);
  }
}
