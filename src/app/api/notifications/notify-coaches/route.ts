import { NextResponse } from "next/server";
import { listCoachUserIds } from "@/lib/coachUserIds";
import { deliverNotification } from "@/lib/notificationsServer";
import type { NotificationKind } from "@/lib/notifications";
import { requireNotificationUser } from "@/lib/notificationAuth";

export const runtime = "nodejs";

type Body = {
  kind?: NotificationKind;
  title?: string;
  body?: string;
  href?: string | null;
};

/** Any signed-in user can ping coaches (e.g. student sent a swing/message). */
export async function POST(req: Request) {
  const user = await requireNotificationUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  const payload = (await req.json().catch(() => ({}))) as Body;
  if (!payload.title?.trim() || !payload.body?.trim() || !payload.kind) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const coachIds = await listCoachUserIds(user.id);
  if (coachIds.length === 0) {
    return NextResponse.json({ ok: true, reason: "no_coaches", sent: 0 });
  }

  let sent = 0;
  for (const coachId of coachIds) {
    const result = await deliverNotification({
      userId: coachId,
      kind: payload.kind,
      title: payload.title,
      body: payload.body,
      href: payload.href,
    });
    if (result.ok) sent += 1;
  }
  return NextResponse.json({ ok: true, sent });
}
