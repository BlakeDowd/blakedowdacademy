"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { parseLessonImport, suggestAppointment, type ImportedLesson } from "@/lib/booking/lessonImport";
import { formatWhen } from "@/lib/booking/time";

type LessonChoice = { slug: string; name: string; durationMinutes: number };

export function LessonImport({
  lessons,
  onChanged,
  onError,
}: {
  lessons: LessonChoice[];
  onChanged: () => Promise<void>;
  onError: (message: string | null) => void;
}) {
  const [parsed, setParsed] = useState<ImportedLesson[]>([]);
  const [skippedPast, setSkippedPast] = useState(0);
  const [parseError, setParseError] = useState<string | null>(null);
  const [lessonFor, setLessonFor] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const types = useMemo(() => [...new Set(parsed.map((row) => row.type || "Lesson"))], [parsed]);
  const ready = parsed.filter((row) => lessonFor[row.type || "Lesson"]).length;

  function readImport(text: string) {
    setNote(null);
    const result = parseLessonImport(text);
    setParseError(result.error);
    setSkippedPast(result.skippedPast);
    setParsed(result.rows);
    if (result.error) return;
    const next: Record<string, string> = {};
    for (const type of new Set(result.rows.map((row) => row.type || "Lesson"))) {
      next[type] = suggestAppointment(type, lessons);
    }
    setLessonFor(next);
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    readImport(await file.text());
  }

  async function bringAcross() {
    const rows = parsed.flatMap((row) => {
      const offerSlug = lessonFor[row.type || "Lesson"] || "";
      if (!offerSlug) return [];
      return [{ ...row, offerSlug }];
    });
    if (rows.length === 0) {
      setParseError("Match each appointment type to a lesson here before bringing them across.");
      return;
    }
    setBusy(true);
    onError(null);
    try {
      const { data } = await createClient().auth.getSession();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (data.session?.access_token) headers.Authorization = `Bearer ${data.session.access_token}`;
      const res = await fetch("/api/bookings/admin", {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "import-lessons", rows }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Those lessons didn't come across.");
      const added = Number(body.added) || 0;
      const skipped = Array.isArray(body.skipped) ? body.skipped.length : 0;
      setNote(`${added} added${skipped ? `. ${skipped} left out.` : "."}`);
      if (skipped && Array.isArray(body.skipped)) {
        setParseError(
          body.skipped
            .slice(0, 6)
            .map((item: { name?: string; message?: string }) => `${item.name || "Lesson"}: ${item.message}`)
            .join(" "),
        );
      } else {
        setParseError(null);
        setParsed([]);
      }
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Those lessons didn't come across.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white px-4 py-3">
      <h2 className="text-sm font-bold text-stone-900">Bring future lessons across</h2>
      <p className="mt-1 text-xs leading-relaxed text-stone-500">
        Export the appointments from your current diary and choose the file. Lessons that have already started are left out. Nobody is emailed and nobody is charged. The time is held here.
      </p>
      <label className="mt-3 block text-xs font-semibold text-stone-600">
        Appointment export
        <input
          type="file"
          accept=".csv,.txt,text/csv"
          onChange={(event) => void onFile(event.target.files?.[0])}
          className="mt-1 block w-full text-sm font-normal text-stone-700"
        />
      </label>
      {parseError ? <p className="mt-2 text-xs text-red-800">{parseError}</p> : null}
      {parsed.length > 0 ? (
        <div className="mt-3 space-y-3">
          <p className="text-xs text-stone-600">
            {parsed.length} still ahead{skippedPast ? `. ${skippedPast} already started were left out.` : "."}
          </p>
          {types.map((type) => (
            <label key={type} className="block text-xs font-semibold text-stone-600">
              {type}
              <select
                value={lessonFor[type] ?? ""}
                onChange={(event) => setLessonFor((current) => ({ ...current, [type]: event.target.value }))}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-normal text-stone-900"
              >
                <option value="">Choose the lesson</option>
                {lessons.map((lesson) => (
                  <option key={lesson.slug} value={lesson.slug}>
                    {lesson.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <ul className="space-y-1 text-xs text-stone-600">
            {parsed.slice(0, 6).map((row) => (
              <li key={`${row.email}-${row.start}-${row.name}`}>
                {row.name} · {formatWhen(new Date(row.start))}
              </li>
            ))}
            {parsed.length > 6 ? <li>and {parsed.length - 6} more</li> : null}
          </ul>
          <button
            type="button"
            onClick={() => void bringAcross()}
            disabled={busy || ready === 0}
            className="rounded-xl bg-[#014421] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
          >
            {busy ? "Bringing them across…" : `Bring across ${ready}`}
          </button>
        </div>
      ) : null}
      {note ? <p className="mt-2 text-xs text-[#014421]">{note}</p> : null}
    </section>
  );
}
