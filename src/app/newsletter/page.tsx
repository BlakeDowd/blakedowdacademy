"use client";

import { useState, type FormEvent } from "react";
import { BookButton, BookShell, bookFieldClass } from "@/components/booking/BookShell";

export default function NewsletterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [leaveEmail, setLeaveEmail] = useState("");
  const [joined, setJoined] = useState(false);
  const [left, setLeft] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function join(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/bookings/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "That didn't save.");
      setJoined(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't save.");
    } finally {
      setBusy(false);
    }
  }

  async function leave(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/bookings/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: leaveEmail, leave: true }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "That didn't update.");
      setLeft(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't update.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <BookShell title="Newsletter" lede="App updates, news, and exclusive offers on lessons.">
      {joined ? (
        <p className="text-lg">You're on the list. Blake will email this address when there is something worth sending.</p>
      ) : (
        <form onSubmit={join} className="space-y-3 rounded-2xl border border-black/10 bg-white p-4">
          <label className="block text-sm">
            Name
            <input className={bookFieldClass} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required />
          </label>
          <label className="block text-sm">
            Email
            <input className={bookFieldClass} type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
          </label>
          {error && !left ? <p className="text-sm text-[#9a3412]">{error}</p> : null}
          <BookButton type="submit" disabled={busy}>
            {busy ? "Saving…" : "Sign up"}
          </BookButton>
        </form>
      )}
      <form onSubmit={leave} className="mt-8 space-y-3">
        <h2 className="text-lg font-semibold">Leave the list</h2>
        {left ? (
          <p className="text-sm text-[#5d6b64]">That email is off the list.</p>
        ) : (
          <>
            <label className="block text-sm">
              Email
              <input className={bookFieldClass} type="email" value={leaveEmail} onChange={(event) => setLeaveEmail(event.target.value)} required />
            </label>
            <button type="submit" disabled={busy} className="text-sm text-[#5d6b64] underline">
              Take me off
            </button>
          </>
        )}
      </form>
    </BookShell>
  );
}
