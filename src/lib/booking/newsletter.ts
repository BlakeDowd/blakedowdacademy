import type { SupabaseClient } from "@supabase/supabase-js";
import { BookingError, cleanBookingError } from "@/lib/booking/errors";
import { sendNewsletterEmail } from "@/lib/booking/email";
import { bookingDb } from "@/lib/booking/service";
import { loadNewsletterSources } from "@/lib/booking/newsletterDraft";
import { renderNewsletter } from "@/lib/booking/newsletterLayout";

export async function joinNewsletter(name: string, email: string) {
  const db = bookingDb();
  const cleanName = name.trim().slice(0, 80);
  const cleanEmail = email.trim().toLowerCase();
  if (cleanName.length < 2 || !cleanEmail.includes("@")) throw new BookingError("Add your name and email.");
  await setOptIn(db, cleanName, cleanEmail, true);
  return { ok: true };
}

export async function leaveNewsletter(email: string) {
  const db = bookingDb();
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail.includes("@")) throw new BookingError("Add the email that joined.");
  await db.from("booking_customers").update({ newsletter_opt_in: false }).eq("email", cleanEmail);
  return { ok: true };
}

export async function listNewsletter() {
  const db = bookingDb();
  const { data, error } = await db
    .from("booking_customers")
    .select("name, email")
    .eq("newsletter_opt_in", true)
    .order("name", { ascending: true })
    .limit(500);
  if (error) throw new BookingError(cleanBookingError(error.message), 503);
  const people = (data ?? []).map((person) => ({
    name: String(person.name || ""),
    email: String(person.email || ""),
  }));
  const sources = await loadNewsletterSources();
  return { count: people.length, people, updates: sources.updates, wins: sources.wins };
}

export async function publishNewsletter(input: { subject: string; note: string; updateIds: string[]; winIds: string[] }) {
  const title = input.subject.trim().slice(0, 120);
  const note = input.note.trim().slice(0, 2000);
  if (title.length < 3) throw new BookingError("Add a subject.");
  const sources = await loadNewsletterSources();
  const updateIds = new Set(input.updateIds);
  const winIds = new Set(input.winIds);
  const updates = sources.updates.filter((item) => updateIds.has(item.id));
  const wins = sources.wins.filter((item) => winIds.has(item.id));
  if (!note && updates.length === 0 && wins.length === 0) {
    throw new BookingError("Add a note, or keep a new app item or a community win in the email.");
  }
  const { people } = await listPeople();
  const rendered = renderNewsletter({ note, updates, wins });
  const sent = await sendNewsletterEmail({
    subject: title,
    text: rendered.text,
    html: rendered.html,
    bcc: people.map((person) => person.email),
  });
  if (!sent) throw new BookingError("The email didn't send. Check the email key, then try again.", 503);
  return { ok: true, count: people.length };
}

async function listPeople() {
  const db = bookingDb();
  const { data, error } = await db
    .from("booking_customers")
    .select("name, email")
    .eq("newsletter_opt_in", true)
    .order("name", { ascending: true })
    .limit(500);
  if (error) throw new BookingError(cleanBookingError(error.message), 503);
  return {
    people: (data ?? []).map((person) => ({
      name: String(person.name || ""),
      email: String(person.email || ""),
    })),
  };
}

async function setOptIn(db: SupabaseClient, name: string, email: string, optIn: boolean) {
  const { data: existing, error: readError } = await db.from("booking_customers").select("id").eq("email", email).maybeSingle();
  if (readError) throw new BookingError(cleanBookingError(readError.message), 503);
  if (existing?.id) {
    const { error } = await db
      .from("booking_customers")
      .update({
        name,
        newsletter_opt_in: optIn,
        newsletter_opt_in_at: optIn ? new Date().toISOString() : null,
      })
      .eq("id", existing.id);
    if (error) throw new BookingError(cleanBookingError(error.message), 500);
    return;
  }
  const { error } = await db.from("booking_customers").insert({
    name,
    email,
    newsletter_opt_in: optIn,
    newsletter_opt_in_at: optIn ? new Date().toISOString() : null,
  });
  if (error) throw new BookingError(cleanBookingError(error.message), 500);
}
