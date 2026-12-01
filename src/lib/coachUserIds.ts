import { COACH_EMAILS, isCoachEmail } from "@/lib/coachEmails";
import { createServiceRoleSupabase } from "@/lib/supabaseServiceRole";

/** Resolve coach profile/auth user ids (profiles has no email column). */
export async function listCoachUserIds(excludeUserId?: string | null): Promise<string[]> {
  const db = createServiceRoleSupabase();
  if (!db) return [];

  const ids = new Set<string>();

  const { data: byRole } = await db.from("profiles").select("id, role").eq("role", "coach");
  for (const row of byRole ?? []) {
    if (row?.id) ids.add(row.id as string);
  }

  try {
    const emails = new Set(COACH_EMAILS.map((e) => e.toLowerCase()));
    let page = 1;
    while (page <= 5) {
      const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
      if (error || !data?.users?.length) break;
      for (const u of data.users) {
        if (u.id && emails.has((u.email || "").toLowerCase())) ids.add(u.id);
      }
      if (data.users.length < 200) break;
      page += 1;
    }
  } catch {
    /* admin list optional if role query already found coaches */
  }

  if (excludeUserId) ids.delete(excludeUserId);
  return [...ids];
}

export async function isCoachUserId(userId: string): Promise<boolean> {
  const db = createServiceRoleSupabase();
  if (!db) return false;
  const { data: profile } = await db.from("profiles").select("role").eq("id", userId).maybeSingle();
  if ((profile?.role ?? "").toLowerCase() === "coach") return true;
  try {
    const { data, error } = await db.auth.admin.getUserById(userId);
    if (!error && isCoachEmail(data.user?.email)) return true;
  } catch {
    /* ignore */
  }
  return false;
}
