"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Plus } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { isCoachEmail } from "@/lib/coachEmails";
import { createClient } from "@/lib/supabase/client";
import { expandClinicNote } from "@/lib/booking/clinicNote";
import { addDays, formatClinicDay, nextClinicStart, parseYmd, thursdayOfWeek, todayInZone, ymd } from "@/lib/booking/time";

type Player = { id: string; name: string; email: string };
type Attendance = { playerId: string; note: string; report: string };
type ScholarshipLesson = {
  bookingId: string;
  name: string;
  startsAt: string;
  endsAt: string;
  status: string;
  whenLabel: string;
  durationLabel: string;
  note: string;
};

type Clinic = {
  date: string;
  label: string;
  clubEmail: string;
  savedEmails?: string[];
  sentAt: string | null;
  tools?: string[];
  usedTools?: string[];
  notes?: string;
  players: Player[];
  attendance: Attendance[];
  previousPlayerIds: string[];
  scholarshipWeek?: string;
  scholarships?: ScholarshipLesson[];
};

const DEFAULT_TOOLS = ["HackMotion", "Capto", "TrackMan", "Sportsbox", "Force plates", "Video"];
const DEFAULT_USED = ["HackMotion", "Capto"];
const SAVED_EMAILS_KEY = "clinic-saved-emails";

function mergeClinicEmails(...lists: Array<string[] | undefined>) {
  const seen = new Set<string>();
  const emails: string[] = [];
  for (const list of lists) {
    for (const value of list ?? []) {
      const email = value.trim().toLowerCase();
      if (!email.includes("@") || seen.has(email)) continue;
      seen.add(email);
      emails.push(email);
      if (emails.length >= 12) return emails;
    }
  }
  return emails;
}

function readSavedClinicEmails() {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SAVED_EMAILS_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
  } catch {
    return [];
  }
}

function writeSavedClinicEmails(emails: string[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SAVED_EMAILS_KEY, JSON.stringify(emails));
}

function scholarshipNotesKey(date: string) {
  return `clinic-scholarship-notes:${date}`;
}

function readScholarshipNotes(date: string) {
  if (typeof window === "undefined" || !date) return {} as Record<string, string>;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(scholarshipNotesKey(date)) || "{}");
    if (!parsed || typeof parsed !== "object") return {} as Record<string, string>;
    return Object.fromEntries(Object.entries(parsed).map(([id, note]) => [id, String(note ?? "")]));
  } catch {
    return {} as Record<string, string>;
  }
}

function writeScholarshipNotes(date: string, notes: Record<string, string>) {
  if (typeof window === "undefined" || !date) return;
  window.localStorage.setItem(scholarshipNotesKey(date), JSON.stringify(notes));
}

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
  const [selectedEmails, setSelectedEmails] = useState<string[]>([]);
  const [savedEmails, setSavedEmails] = useState<string[]>([]);
  const [savingEmail, setSavingEmail] = useState(false);
  const [catalog, setCatalog] = useState<string[]>(DEFAULT_TOOLS);
  const [usedTools, setUsedTools] = useState<string[]>(DEFAULT_USED);
  const [clinicNotes, setClinicNotes] = useState("");
  const [scholarships, setScholarships] = useState<ScholarshipLesson[]>([]);
  const [scholarshipNotes, setScholarshipNotes] = useState<Record<string, string>>({});
  const [newTool, setNewTool] = useState("");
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
    const saved = mergeClinicEmails(next.savedEmails, readSavedClinicEmails(), next.clubEmail ? [next.clubEmail] : []);
    setSavedEmails(saved);
    setSelectedEmails((current) => {
      const kept = current.filter((email) => saved.includes(email));
      if (kept.length > 0) return kept;
      return next.clubEmail.includes("@") ? [next.clubEmail.trim().toLowerCase()] : [];
    });
    writeSavedClinicEmails(saved);
    setCatalog(next.tools?.length ? next.tools : DEFAULT_TOOLS);
    setUsedTools(Array.isArray(next.usedTools) ? next.usedTools : DEFAULT_USED);
    setClinicNotes(next.notes ?? "");
    const lessons = next.scholarships ?? [];
    const stored = readScholarshipNotes(next.date);
    setScholarships(lessons);
    setScholarshipNotes(
      Object.fromEntries(
        lessons.map((row) => [row.bookingId, stored[row.bookingId]?.trim() ? stored[row.bookingId] : row.note]),
      ),
    );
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

  function goToDate(key: string) {
    setDate(key);
    setNotice(null);
    load(key).catch((err: Error) => setError(err.message));
  }

  function shift(weeks: number) {
    const parsed = parseYmd(date);
    if (!parsed) return;
    const next = addDays(parsed.year, parsed.month, parsed.day, weeks * 7);
    goToDate(ymd(next.year, next.month, next.day));
  }

  function thisWeekKey() {
    const thursday = thursdayOfWeek(todayInZone());
    return ymd(thursday.year, thursday.month, thursday.day);
  }

  function lastWeekKey() {
    const thursday = thursdayOfWeek(todayInZone());
    const previous = addDays(thursday.year, thursday.month, thursday.day, -7);
    return ymd(previous.year, previous.month, previous.day);
  }

  function toggle(id: string) {
    setChecked((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  function toggleTool(name: string) {
    setUsedTools((current) =>
      current.some((item) => item.toLowerCase() === name.toLowerCase())
        ? current.filter((item) => item.toLowerCase() !== name.toLowerCase())
        : [...current, name],
    );
  }

  function addTool(event: FormEvent) {
    event.preventDefault();
    const name = newTool.trim().replace(/\s+/g, " ").slice(0, 40);
    if (name.length < 2) return;
    setCatalog((current) => (current.some((item) => item.toLowerCase() === name.toLowerCase()) ? current : [...current, name]));
    setUsedTools((current) => (current.some((item) => item.toLowerCase() === name.toLowerCase()) ? current : [...current, name]));
    setNewTool("");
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
      const report = note.trim() ? expandClinicNote(player?.name || "This junior", note) : "";
      return { playerId: id, note, report };
    });
  }

  async function saveClubEmail() {
    const email = clubEmail.trim().toLowerCase();
    if (!email.includes("@")) {
      setError("Add a club email first.");
      return;
    }
    setSavingEmail(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/bookings/clinic", {
        method: "POST",
        headers: await coachHeaders(true),
        body: JSON.stringify({ action: "save-email", clubEmail: email }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "The club email didn't save.");
      setClubEmail("");
      const fromServer = Array.isArray(body.savedEmails) ? body.savedEmails.map((item: unknown) => String(item)) : [];
      setSavedEmails((current) => {
        const saved = mergeClinicEmails(fromServer, [email], current, readSavedClinicEmails());
        writeSavedClinicEmails(saved);
        return saved;
      });
      setSelectedEmails((current) => mergeClinicEmails(current, [email]));
      setNotice("Saved. Tap more emails if this should go to more than one person.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The club email didn't save.");
    } finally {
      setSavingEmail(false);
    }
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
          clubEmail: recipients[0] ?? "",
          clubEmails: recipients,
          present: presentRows(),
          players: clinic?.players ?? [],
          tools: usedTools,
          notes: clinicNotes,
          catalog,
          scholarships: scholarships.map((row) => ({
            bookingId: row.bookingId,
            note: scholarshipNotes[row.bookingId] ?? "",
          })),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Email didn't send.");
      setNotice(
        recipients.length > 1
          ? `Sent. This email went to ${recipients.join(" and ")}.`
          : `Sent. This email went to ${recipients[0]}.`,
      );
      await load(date);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Email didn't send.");
    } finally {
      setBusy(false);
    }
  }

  const players = clinic?.players ?? [];
  const previewCount = checked.length;
  const recipients = mergeClinicEmails(selectedEmails, clubEmail.trim().includes("@") ? [clubEmail] : []);
  const canSend = previewCount > 0 && recipients.length > 0 && !busy;

  function toggleEmail(email: string) {
    const key = email.trim().toLowerCase();
    setSelectedEmails((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
    if (clubEmail.trim().toLowerCase() === key) setClubEmail("");
  }

  return (
    <div className="mx-auto flex min-h-screen w-full min-w-0 max-w-md flex-col bg-stone-50 pb-44">
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-stone-50/95 px-4 pb-3 pt-4 backdrop-blur">
        <Link href="/" className="inline-flex items-center gap-1.5 py-1.5 text-sm font-semibold text-stone-600">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Home
        </Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-stone-900">Junior clinic</h1>
        <p className="mt-0.5 text-sm text-stone-500">
          {clinic?.date
            ? `${formatClinicDay(...clinicDayParts(clinic.date))} · 4–5 pm`
            : nextClinicStart().label}
        </p>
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
              {clinic?.sentAt ? <p className="text-xs font-semibold text-[#014421]">Club email sent</p> : null}
            </div>
            <button type="button" onClick={() => shift(1)} className="min-h-11 min-w-11 rounded-xl text-lg font-semibold text-stone-600" aria-label="Next Thursday">
              ›
            </button>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => goToDate(lastWeekKey())}
              className={`min-h-10 rounded-xl text-xs font-semibold ${
                date === lastWeekKey() ? "bg-[#014421] text-white" : "border border-stone-200 bg-stone-50 text-stone-700"
              }`}
            >
              Last week
            </button>
            <button
              type="button"
              onClick={() => goToDate(thisWeekKey())}
              className={`min-h-10 rounded-xl text-xs font-semibold ${
                date === thisWeekKey() ? "bg-[#014421] text-white" : "border border-stone-200 bg-stone-50 text-stone-700"
              }`}
            >
              This week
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
          <button
            type="button"
            onClick={() => void saveClubEmail()}
            disabled={savingEmail || !clubEmail.trim().includes("@")}
            className="mt-2 flex min-h-11 w-full items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-sm font-semibold text-stone-800 disabled:opacity-50"
          >
            {savingEmail ? "Saving…" : "Save email"}
          </button>
          {savedEmails.length > 0 ? (
            <div className="mt-2">
              <p className="text-xs font-semibold text-stone-600">Saved emails</p>
              <p className="mt-0.5 text-xs text-stone-500">Tap every person who should get this email.</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {savedEmails.map((email) => {
                  const on = selectedEmails.includes(email);
                  return (
                    <button
                      key={email}
                      type="button"
                      onClick={() => toggleEmail(email)}
                      className={`min-h-10 rounded-full px-3 text-xs font-semibold ${
                        on ? "bg-[#014421] text-white" : "border border-stone-200 bg-white text-stone-700"
                      }`}
                    >
                      {email}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
          <div className="mt-3 border-t border-stone-100 pt-3">
            <h2 className="text-sm font-bold text-stone-900">Tools used</h2>
            <p className="mt-1 text-xs text-stone-500">Tick what you used this week. Add any extra tool.</p>
            <ul className="mt-2 space-y-1">
              {catalog.map((tool) => {
                const on = usedTools.some((item) => item.toLowerCase() === tool.toLowerCase());
                return (
                  <li key={tool}>
                    <label className="flex min-h-11 items-center gap-3 text-sm">
                      <input type="checkbox" className="h-5 w-5" checked={on} onChange={() => toggleTool(tool)} />
                      <span className="font-semibold text-stone-900">{tool}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
            <form onSubmit={addTool} className="mt-2 flex gap-2">
              <input
                value={newTool}
                onChange={(event) => setNewTool(event.target.value)}
                placeholder="Add a tool"
                className="min-h-11 flex-1 rounded-xl border border-stone-200 px-3 py-2 text-base"
              />
              <button
                type="submit"
                disabled={newTool.trim().length < 2}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-stone-900 text-white disabled:opacity-50"
                aria-label="Add tool"
              >
                <Plus className="h-5 w-5" />
              </button>
            </form>
            <label className="mt-3 block text-xs font-semibold text-stone-600">
              Clinic notes
              <textarea
                value={clinicNotes}
                onChange={(event) => setClinicNotes(event.target.value)}
                placeholder="What you worked on, how the group went, anything the club should know."
                rows={4}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-base font-normal"
              />
            </label>
          </div>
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
          <h2 className="text-sm font-bold text-stone-900">Scholarship lessons</h2>
          <p className="mt-1 text-xs text-stone-500">
            From the diary for {clinic?.scholarshipWeek || "this week"}. Write what you worked on so the club email matches the invoice.
          </p>
          <ul className="mt-3 space-y-2">
            {scholarships.length === 0 ? (
              <li className="py-2 text-sm text-stone-500">No scholarship lessons booked this week.</li>
            ) : null}
            {scholarships.map((lesson) => {
              const when = [lesson.whenLabel, lesson.durationLabel, lesson.status === "noshow" ? "No-show" : ""]
                .filter(Boolean)
                .join(" · ");
              return (
                <li key={lesson.bookingId} className="rounded-xl border border-stone-100 px-3 py-2">
                  <p className="text-sm font-semibold text-stone-900">{lesson.name}</p>
                  <p className="text-xs text-stone-500">{when}</p>
                  <textarea
                    value={scholarshipNotes[lesson.bookingId] ?? ""}
                    onChange={(event) => {
                      const note = event.target.value;
                      setScholarshipNotes((current) => {
                        const next = { ...current, [lesson.bookingId]: note };
                        writeScholarshipNotes(date, next);
                        return next;
                      });
                    }}
                    placeholder="What you worked on"
                    rows={3}
                    className="mt-1 mb-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"
                  />
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white px-4 py-3">
          <h2 className="text-sm font-bold text-stone-900">Ready to send</h2>
          {clinic?.sentAt ? (
            <p className="mt-1 rounded-xl bg-[#014421]/10 px-3 py-2 text-sm font-semibold text-[#014421]">
              Club email sent for this Thursday.
            </p>
          ) : null}
          <p className="mt-1 text-sm text-stone-700">
            Clinic date on the email: {clinic?.date ? `${formatClinicDay(...clinicDayParts(clinic.date))}, 4:00–5:00 pm.` : "Thursday, 4:00–5:00 pm."}
          </p>
          <p className="mt-1 text-sm text-stone-600">
            {previewCount === 0 ? "Tick who came." : `${previewCount} junior${previewCount === 1 ? "" : "s"} selected.`}
          </p>
          {recipients.length > 0 ? (
            <p className="mt-1 text-sm text-stone-700">
              <span className="font-semibold">Send to:</span> {recipients.join(", ")}
            </p>
          ) : null}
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
          {usedTools.length > 0 ? (
            <p className="mt-2 text-sm text-stone-700">
              <span className="font-semibold">Tools:</span> {usedTools.join(", ")}
            </p>
          ) : null}
          {clinicNotes.trim() ? <p className="mt-1 text-sm text-stone-600">{clinicNotes.trim()}</p> : null}
          {scholarships.length > 0 ? (
            <div className="mt-2">
              <p className="text-sm font-semibold text-stone-800">
                Scholarship lessons{clinic?.scholarshipWeek ? ` · ${clinic.scholarshipWeek}` : ""}
              </p>
              <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-stone-800">
                {scholarships.map((lesson) => {
                  const note = (scholarshipNotes[lesson.bookingId] ?? "").trim();
                  const when = [lesson.whenLabel, lesson.durationLabel, lesson.status === "noshow" ? "No-show" : ""]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <li key={lesson.bookingId}>
                      <span className="font-semibold">{lesson.name}</span>
                      {when ? <span className="text-stone-500"> · {when}</span> : null}
                      {note ? <span className="block text-stone-600">{note}</span> : null}
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => void emailClub()}
            disabled={!canSend}
            className="mt-3 flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#014421] text-base font-bold text-white disabled:opacity-50"
          >
            {busy ? "Sending…" : previewCount ? `Email club (${previewCount})` : "Email the club"}
          </button>
          {recipients.length === 0 ? <p className="mt-1.5 text-center text-xs text-amber-700">Choose who to send this to above first.</p> : null}
        </section>
      </div>

      <div className="fixed inset-x-0 bottom-[5.75rem] z-40 px-4">
        <div className="mx-auto max-w-md rounded-2xl border border-stone-200 bg-white/95 px-3 py-2 shadow-lg backdrop-blur">
          {notice ? <p className="mb-2 rounded-xl bg-[#014421]/10 px-3 py-2 text-center text-xs font-semibold text-[#014421]">{notice}</p> : null}
          {error ? <p className="mb-2 rounded-xl bg-red-50 px-3 py-2 text-center text-xs font-semibold text-red-800">{error}</p> : null}
          <button
            type="button"
            onClick={() => void emailClub()}
            disabled={!canSend}
            className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#014421] text-base font-bold text-white disabled:opacity-50"
          >
            {busy ? "Sending…" : previewCount ? `Email club (${previewCount})` : "Email the club"}
          </button>
          {clinic?.sentAt && !notice ? (
            <p className="mt-1 text-center text-xs font-semibold text-[#014421]">Club email sent for this Thursday.</p>
          ) : null}
          {recipients.length === 0 ? <p className="mt-1 text-center text-xs text-amber-700">Choose who to send this to above first.</p> : null}
        </div>
      </div>
    </div>
  );
}

function clinicDayParts(value: string): [number, number, number] {
  const parsed = parseYmd(value);
  if (!parsed) return [1970, 1, 1];
  return [parsed.year, parsed.month, parsed.day];
}

async function coachHeaders(json = false) {
  const { data } = await createClient().auth.getSession();
  const token = data.session?.access_token;
  const headers: Record<string, string> = {};
  if (json) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}
