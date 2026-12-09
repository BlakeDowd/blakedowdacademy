import { NextResponse } from "next/server";
import { requireCoach } from "@/lib/booking/admin";
import { bookingResponse } from "@/lib/booking/errors";
import { lessonBrief } from "@/lib/booking/lessonBrief";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await requireCoach(request);
  if (!user) return NextResponse.json({ error: "Sign in as the coach to see this." }, { status: 401 });
  try {
    const id = new URL(request.url).searchParams.get("booking") || "";
    if (!id) return NextResponse.json({ error: "That lesson wasn't found." }, { status: 400 });
    return NextResponse.json(await lessonBrief(id));
  } catch (error) {
    return bookingResponse(error);
  }
}
