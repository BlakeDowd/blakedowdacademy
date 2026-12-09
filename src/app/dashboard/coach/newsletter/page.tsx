"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { isCoachEmail } from "@/lib/coachEmails";
import { createClient } from "@/lib/supabase/client";
import { renderNewsletter } from "@/lib/booking/newsletterLayout";

type Person = { name: string; email: string };
type UpdateItem = { id: string; title: string; detail: string };
type WinItem = { id: string; name: string; line: string };

export default function CoachNewsletterPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [updates, setUpdates] = useState<UpdateItem[]>([]);
  const [wins, setWins] = useState<WinItem[]>([]);
  const [pickedUpdates, setPickedUpdates] = useState<string[]>([]);
  const [pickedWins, setPickedWins] = useState<string[]>([]);
  const [subject, setSubject] = useState("An update from Blake Dowd Golf");
  const [note, setNote] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user || !isCoachEmail(user.email)) {
      router.push("/login");
      return;
    }
    load().catch((err: Error) => setError(err.message));
  }, [user, loading, router]);

  async function load() {
    const res = await fetch("/api/bookings/newsletter/admin", { headers: await coachHeaders() });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "The list didn't load.");
    const nextUpdates = (body.updates ?? []) as UpdateItem[];
    setPeople(body.people ?? []);
    setUpdates(nextUpdates);
    setWins((body.wins ?? []) as WinItem[]);
    setPickedUpdates(nextUpdates.map((item) => item.id));
  }

  function toggle(list: string[], id: string, setList: (value: string[]) => void) {
    setList(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  }

  const chosenUpdates = useMemo(() => updates.filter((item) => pickedUpdates.includes(item.id)), [updates, pickedUpdates]);
  const chosenWins = useMemo(() => wins.filter((item) => pickedWins.includes(item.id)), [wins, pickedWins]);
  const preview = useMemo(
    () => renderNewsletter({ note, updates: chosenUpdates, wins: chosenWins }).inner,
    [note, chosenUpdates, chosenWins],
  );

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!confirm) {
      setError("Tick that this should go to everyone on the list.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/bookings/newsletter/admin", {
        method: "POST",
        headers: await coachHeaders(true),
        body: JSON.stringify({ subject, note, updateIds: pickedUpdates, winIds: pickedWins }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "The email didn't send.");
      setSent(Number(body.count || 0));
      setConfirm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The email didn't send.");
    } finally {
      setBusy(false);
    }
  }

  const count = people?.length ?? 0;

  return (
    <main className="mx-auto min-h-screen w-full max-w-md bg-[#f6f4f1] px-4 py-4 pb-28 text-stone-900">
      <Link href="/dashboard/coach/bookings" className="inline-flex items-center gap-1.5 py-1.5 text-sm font-semibold text-stone-600">
        <ArrowLeft className="h-4 w-4" />
        Diary
      </Link>
      <h1 className="mt-3 text-2xl font-bold">Newsletter</h1>
      <p className="mt-1 text-sm text-stone-500">New things in the app are already ticked. Tick the community scores you want called wins.</p>
      {people === null ? <p className="mt-6 text-sm text-stone-500">Loading the list…</p> : null}
      {people ? <p className="mt-4 text-sm font-semibold">{count === 1 ? "1 person on the list." : `${count} people on the list.`}</p> : null}
      <ul className="mt-2 max-h-28 space-y-1 overflow-auto text-xs text-stone-600">
        {(people ?? []).map((person) => (
          <li key={person.email}>
            {person.name} · {person.email}
          </li>
        ))}
      </ul>

      <form onSubmit={send} className="mt-4 space-y-4">
        <label className="block text-xs font-semibold text-stone-600">
          Subject
          <input value={subject} onChange={(event) => setSubject(event.target.value)} className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-normal" required />
        </label>
        <label className="block text-xs font-semibold text-stone-600">
          A line from you
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={3}
            placeholder="Optional"
            className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-normal"
          />
        </label>

        <section className="rounded-2xl border border-stone-200 bg-white p-4">
          <h2 className="text-sm font-bold">New in the app</h2>
          <p className="mt-1 text-xs text-stone-500">Drills and challenges added in the last three weeks.</p>
          {updates.length === 0 ? <p className="mt-3 text-sm text-stone-500">Nothing new in that time.</p> : null}
          <ul className="mt-3 space-y-2">
            {updates.map((item) => (
              <li key={item.id}>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={pickedUpdates.includes(item.id)} onChange={() => toggle(pickedUpdates, item.id, setPickedUpdates)} />
                  <span>
                    <span className="font-semibold">{item.title}</span>
                    {item.detail ? <span className="mt-0.5 block text-xs text-stone-500">{item.detail}</span> : null}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-4">
          <h2 className="text-sm font-bold">Community wins</h2>
          <p className="mt-1 text-xs text-stone-500">Recent combine high scores, practice hours, and shared rounds. Only the ones you tick go in the email.</p>
          {wins.length === 0 ? <p className="mt-3 text-sm text-stone-500">No community scores in the last three weeks.</p> : null}
          <ul className="mt-3 space-y-2">
            {wins.map((item) => (
              <li key={item.id}>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={pickedWins.includes(item.id)} onChange={() => toggle(pickedWins, item.id, setPickedWins)} />
                  <span>
                    <span className="font-semibold">{item.name}</span>
                    <span className="mt-0.5 block text-xs text-stone-500">{item.line}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="Email preview">
          <p className="text-xs font-semibold text-stone-500">This is the email</p>
          <div className="mt-2 overflow-hidden rounded-2xl border border-stone-200" dangerouslySetInnerHTML={{ __html: preview }} />
        </section>

        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={confirm} onChange={(event) => setConfirm(event.target.checked)} />
          <span>Send this to everyone on the list.</span>
        </label>
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        {sent !== null ? <p className="text-sm font-semibold text-[#014421]">Sent to {sent}.</p> : null}
        <button type="submit" disabled={busy || count === 0} className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#014421] px-5 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send the newsletter"}
        </button>
      </form>
    </main>
  );
}

async function coachHeaders(json = false) {
  const { data } = await createClient().auth.getSession();
  const token = data.session?.access_token;
  const headers: Record<string, string> = {};
  if (json) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}
