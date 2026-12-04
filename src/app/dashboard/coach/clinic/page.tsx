"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Plus } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { isCoachEmail } from "@/lib/coachEmails";
import { createClient } from "@/lib/supabase/client";
import { expandClinicNote } from "@/lib/booking/clinicNote";
import { addDays, nextClinicStart, parseYmd, ymd } from "@/lib/booking/time";

type Player = { id: string; name: string; email: string };
type Attendance = { playerId: string; note: string; report: string };

type Clinic = {
  date: string;
  label: string;
  clubEmail: string;
  sentAt: string | null;
  players: Player[];
  attendance: Attendance[];
  previousPlayerIds: string[];
};

export default function JuniorClinicPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [clinic, setClinic] = useState<Clinic | null>(null);
  const [date, setDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [reports, setReports] = useState<Record<string, string>>({});
  const [clubEmail, setClubEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async (nextDate?: string) => {
    const query = nextDate ? `?date=${encodeURIComponent(nextDate)}` : "";
    const res = await fetch(`/api/bookings/clinic${query}`, { headers: await coachHeaders() });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "The clinic didn't load.");
    const next = body as Clinic;
    setClinic(next);
    setDate(next.date);
    setClubEmail(next.clubEmail);
    setChecked(next.attendance.map((row) => row.playerId));
    setNotes(Object.fromEntries(next.attendance.map((row) => [row.playerId, row.note])));
    setReports(Object.fromEntries(next.attendance.map((row) => [row.playerId, row.report])));
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user || !isCoachEmail(user.email)) {
      router.push("/login");
      return;
    }
    load().catch((err: Error) => setError(err.message));
  }, [user, loading, router, load]);

  function shift(weeks: number) {
    const parsed = parseYmd(date);
    if (!parsed) return;
    const next = addDays(parsed.year, parsed.month, parsed.day, weeks * 7);
    const key = ymd(next.year, next.month, next.day);
    setDate(key);
    setNotice(null);
    load(key).catch((err: Error) => setError(err.message));
  }

  function toggle(id: string) {
    setChecked((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  async function addPlayer(event: FormEvent) {
    event.preventDefault();
    if (!newName.trim()) return;
    setAdding(true);
    setError(null);
    try {
      const res = await fetch("/api/bookings/clinic", {
        method: "POST",
        headers: await coachHeaders(true),
        body: JSON.stringify({ action: "add-to-sheet", name: newName, date }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "That junior didn't save.");
      setNewName("");
      await load(date);
      setNotice(`${body.name || "Junior"} added.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That junior didn't save.");
    } finally {
      setAdding(false);
    }
  }

  function presentRows() {
    return checked.map((id) => {
      const player = (clinic?.players ?? []).find((item) => item.id === id);
      const note = notes[id] ?? "";
      const report = (reports[id] ?? "").trim() || expandClinicNote(player?.name || "This junior", note);
      return { playerId: id, note, report };
    });
  }

  async function emailClub() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/bookings/clinic", {
        method: "POST",
        headers: await coachHeaders(true),
        body: JSON.stringify({
          action: "send",
          date,
          clubEmail,
          present: presentRows(),
          players: clinic?.players ?? [],
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Email didn't send.");
      setNotice("Sent to the club.");
      await load(date);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Email didn't send.");
    } finally {
      setBusy(false);
    }
  }

  const players = clinic?.players ?? [];
  const previewCount = checked.length;
  const canSend = previewCount > 0 && clubEmail.trim().includes("@") && !busy;

  return (
    <div className="mx-auto flex min-h-screen w-full min-w-0 max-w-md flex-col bg-stone-50 pb-28">
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-stone-50/95 px-4 pb-3 pt-4 backdrop-blur">
        <Link href="/" className="inline-flex items-center gap-1.5 py-1.5 text-sm font-semibold text-stone-600">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Home
        </Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-stone-900">Junior clinic</h1>
        <p className="mt-0.5 text-sm text-stone-500">{nextClinicStart().label}</p>
      </header>

      <div className="space-y-4 px-4 pt-4">
        {error ? <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p> : null}
        {notice ? <p className="rounded-2xl border border-[#014421]/20 bg-[#014421]/5 px-4 py-3 text-sm text-[#014421]">{notice}</p> : null}

        {!clinic && !error ? (
          <p className="flex items-center gap-2 text-sm text-stone-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </p>
        ) : null}

        <section className="rounded-2xl border border-stone-200 bg-white px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => shift(-1)} className="min-h-11 min-w-11 rounded-xl text-lg font-semibold text-stone-600" aria-label="Previous Thursday">
              ‹
            </button>
            <div className="text-center">
              <p className="text-sm font-bold text-stone-900">{clinic?.label || date || "Thursday"}</p>
              {clinic?.sentAt ? <p className="text-xs text-[#014421]">Club email sent</p> : null}
            </div>
            <button type="button" onClick={() => shift(1)} className="min-h-11 min-w-11 rounded-xl text-lg font-semibold text-stone-600" aria-label="Next Thursday">
              ›
            </button>
          </div>
          <label className="mt-3 block text-xs font-semibold text-stone-600">
            Club email
            <input
              type="email"
              inputMode="email"
              autoComplete="email"
              value={clubEmail}
              onChange={(event) => setClubEmail(event.target.value)}
              placeholder="proshop@club.com"
              className="mt-1 min-h-11 w-full rounded-xl border border-stone-200 px-3 py-2 text-base font-normal"
            />
          </label>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-stone-900">Juniors</h2>
            <button
              type="button"
              onClick={() => setChecked(players.map((player) => player.id))}
              className="min-h-9 text-xs font-semibold text-[#014421]"
            >
              Tick all
            </button>
          </div>
          <p className="mt-1 text-xs text-stone-500">Add names, then tick who came.</p>

          <ul className="mt-3 space-y-2">
            {players.length === 0 ? <li className="py-2 text-sm text-stone-500">No juniors yet — add one below.</li> : null}
            {players.map((player) => {
              const on = checked.includes(player.id);
              return (
                <li key={player.id} className={`rounded-xl border px-3 py-2 ${on ? "border-[#014421]/30 bg-[#014421]/[0.04]" : "border-stone-100"}`}>
                  <label className="flex min-h-11 items-center gap-3 text-sm">
                    <input type="checkbox" className="h-5 w-5" checked={on} onChange={() => toggle(player.id)} />
                    <span className="font-semibold text-stone-900">{player.name}</span>
                  </label>
                  {on ? (
                    <input
                      value={notes[player.id] ?? ""}
                      onChange={(event) => {
                        const note = event.target.value;
                        setNotes((current) => ({ ...current, [player.id]: note }));
                        setReports((current) => ({ ...current, [player.id]: expandClinicNote(player.name, note) }));
                      }}
                      placeholder="Optional short note"
                      className="mt-1 mb-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>

          <form onSubmit={addPlayer} className="mt-3 flex gap-2 border-t border-stone-100 pt-3">
            <input
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="Add a junior"
              className="min-h-11 flex-1 rounded-xl border border-stone-200 px-3 py-2 text-base"
            />
            <button
              type="submit"
              disabled={adding || !newName.trim()}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-stone-900 text-white disabled:opacity-50"
              aria-label="Add junior"
            >
              {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-5 w-5" />}
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white px-4 py-3">
          <h2 className="text-sm font-bold text-stone-900">Ready to send</h2>
          <p className="mt-1 text-sm text-stone-600">
            {previewCount === 0 ? "Tick who came." : `${previewCount} junior${previewCount === 1 ? "" : "s"} selected.`}
          </p>
          {previewCount > 0 ? (
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-stone-800">
              {presentRows().map((row) => {
                const player = players.find((item) => item.id === row.playerId);
                const note = (notes[row.playerId] ?? "").trim();
                return (
                  <li key={row.playerId}>
                    <span className="font-semibold">{player?.name}</span>
                    {note ? <span className="text-stone-500"> — {note}</span> : null}
                  </li>
                );
              })}
            </ol>
          ) : null}
        </section>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-white/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto max-w-md">
          <button
            type="button"
            onClick={() => void emailClub()}
            disabled={!canSend}
            className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#014421] text-base font-bold text-white disabled:opacity-50"
          >
            {busy ? "Sending…" : previewCount ? `Email club (${previewCount})` : "Email the club"}
          </button>
          {!clubEmail.trim() ? <p className="mt-1.5 text-center text-xs text-amber-700">Add the club email above first.</p> : null}
        </div>
      </div>
    </div>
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
