"use client";

import { useEffect, useState, type FormEvent } from "react";
import { BookButton, BookShell, bookFieldClass } from "@/components/booking/BookShell";

type Session = { start: string; label: string; places: number; full: boolean };

export function JuniorClinicBook() {
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [warning, setWarning] = useState("Juniors have to be a member of Stonecutters Ridge Golf Club to join this clinic.");
  const [start, setStart] = useState("");
  const [child, setChild] = useState("");
  const [parent, setParent] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [member, setMember] = useState(false);
  const [booked, setBooked] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancel = false;
    fetch("/api/bookings/junior-clinic")
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "The clinic dates didn't load.");
        return body as { warning?: string; sessions?: Session[] };
      })
      .then((body) => {
        if (cancel) return;
        if (body.warning) setWarning(body.warning);
        const rows = body.sessions ?? [];
        setSessions(rows);
        const first = rows.find((row) => !row.full);
        setStart(first?.start ?? rows[0]?.start ?? "");
      })
      .catch((err: Error) => {
        if (!cancel) setError(err.message);
      });
    return () => {
      cancel = true;
    };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!member) {
      setError("This clinic is for members of Stonecutters Ridge Golf Club.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/bookings/junior-clinic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ child, parent, email, phone, start, member }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "That clinic didn't save.");
      setBooked(String(body.when || "that Thursday"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "That clinic didn't save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <BookShell title="Junior clinic" lede="Thursday at Stonecutters Ridge, 4–5 pm." backHref="/book?tab=clinic">
      <p className="rounded-2xl border border-[#e57025]/40 bg-[#fff6ee] p-4 text-sm leading-relaxed text-[#7c2d12]">{warning}</p>
      {booked ? (
        <p className="mt-6 text-lg">{child} is booked for {booked}. A confirmation is on its way.</p>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-3 rounded-2xl border border-black/10 bg-white p-4">
          <label className="block text-sm">
            Which Thursday
            <select className={bookFieldClass} value={start} onChange={(event) => setStart(event.target.value)} required>
              {(sessions ?? []).map((session) => (
                <option key={session.start} value={session.start} disabled={session.full}>
                  {session.label}
                  {session.full ? " · Full" : ` · ${session.places} ${session.places === 1 ? "place" : "places"}`}
                </option>
              ))}
            </select>
          </label>
          {!sessions ? <p className="text-sm text-[#5d6b64]">Loading the Thursdays…</p> : null}
          <label className="block text-sm">
            Junior's name
            <input className={bookFieldClass} value={child} onChange={(event) => setChild(event.target.value)} required />
          </label>
          <label className="block text-sm">
            Parent or guardian
            <input className={bookFieldClass} value={parent} onChange={(event) => setParent(event.target.value)} autoComplete="name" required />
          </label>
          <label className="block text-sm">
            Email
            <input className={bookFieldClass} type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
          </label>
          <label className="block text-sm">
            Mobile
            <input className={bookFieldClass} type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" />
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={member} onChange={(event) => setMember(event.target.checked)} />
            <span>I confirm this junior is a member of Stonecutters Ridge Golf Club.</span>
          </label>
          {error ? <p className="text-sm text-[#9a3412]">{error}</p> : null}
          <BookButton type="submit" disabled={busy || !start || !member}>
            {busy ? "Saving…" : "Book this clinic"}
          </BookButton>
        </form>
      )}
    </BookShell>
  );
}
