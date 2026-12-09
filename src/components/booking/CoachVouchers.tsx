"use client";

import { useMemo, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { lessonsLeft, parseVoucherImport, suggestLesson, type ImportedVoucher, type LessonChoice } from "@/lib/booking/voucherImport";

export type DiaryCredit = {
  id: string;
  code: string;
  remaining: number;
  recipientName: string;
  recipientEmail: string;
  offerName: string;
  expiresAt: string | null;
  note: string;
  source: string;
};

const FALLBACK_LESSONS: LessonChoice[] = [
  { slug: "hour", name: "1 hour lesson", durationMinutes: 60 },
  { slug: "two-hour", name: "2 hour lesson", durationMinutes: 120 },
  { slug: "beginner", name: "Beginner clinic", durationMinutes: 60 },
  { slug: "junior", name: "Junior lesson", durationMinutes: 60 },
  { slug: "on-course", name: "On-course lesson", durationMinutes: 120 },
];

const SOURCE_LABEL: Record<string, string> = {
  acuity: "Acuity",
  coach: "Made here",
  purchase: "Bought here",
};

export function CoachVouchers({
  credits,
  lessons,
  onChanged,
  onError,
}: {
  credits: DiaryCredit[];
  lessons: LessonChoice[];
  onChanged: () => Promise<void>;
  onError: (message: string | null) => void;
}) {
  const choices = lessons.length > 0 ? lessons : FALLBACK_LESSONS;
  const [offerSlug, setOfferSlug] = useState(choices[0]?.slug ?? "hour");
  const [remaining, setRemaining] = useState(1);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [expires, setExpires] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [paste, setPaste] = useState("");
  const [parsed, setParsed] = useState<ImportedVoucher[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [lessonFor, setLessonFor] = useState<Record<string, string>>({});
  const [fallbackRemaining, setFallbackRemaining] = useState(1);
  const [importNote, setImportNote] = useState<string | null>(null);

  const products = useMemo(() => [...new Set(parsed.map((row) => row.product || "Lesson"))], [parsed]);
  const importable = parsed.filter((row) => {
    const lesson = choices.find((item) => item.slug === lessonFor[row.product || "Lesson"]);
    if (!lesson) return false;
    return (lessonsLeft(row, lesson.durationMinutes) ?? fallbackRemaining) >= 1;
  }).length;

  async function createOne(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    onError(null);
    try {
      const body = await postCredits([
        {
          offerSlug,
          code,
          remaining,
          name,
          email,
          expires,
          note,
          source: "coach",
        },
      ]);
      const added = Array.isArray(body.added) ? body.added : [];
      const errors = Array.isArray(body.errors) ? body.errors : [];
      if (added.length === 0) throw new Error(errors[0]?.message || "That voucher didn't save.");
      setCode("");
      setName("");
      setEmail("");
      setNote("");
      setExpires("");
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : "That voucher didn't save.");
    } finally {
      setBusy(false);
    }
  }

  function readImport(text: string) {
    setPaste(text);
    setImportNote(null);
    const result = parseVoucherImport(text);
    setParseError(result.error);
    setParsed(result.rows);
    if (result.error) return;
    const next: Record<string, string> = {};
    for (const product of new Set(result.rows.map((row) => row.product || "Lesson"))) {
      next[product] = suggestLesson(product, choices);
    }
    setLessonFor(next);
  }

  async function importRows() {
    const rows = parsed.flatMap((row) => {
      const product = row.product || "Lesson";
      const slug = lessonFor[product] || "";
      const lesson = choices.find((item) => item.slug === slug);
      if (!lesson) return [];
      const left = lessonsLeft(row, lesson.durationMinutes) ?? fallbackRemaining;
      if (left < 1) return [];
      return [
        {
          offerSlug: slug,
          code: row.code,
          remaining: left,
          name: row.name,
          email: row.email,
          expires: row.expires,
          note: row.note || (row.product ? `Acuity · ${row.product}` : ""),
          source: "acuity",
        },
      ];
    });
    if (rows.length === 0) {
      setParseError("Nothing left to import. Pick a lesson, and skip codes that are already used up.");
      return;
    }
    setBusy(true);
    onError(null);
    try {
      const body = await postCredits(rows);
      const added = Array.isArray(body.added) ? body.added.length : 0;
      const errors = Array.isArray(body.errors) ? body.errors : [];
      setImportNote(`${added} added${errors.length ? `. ${errors.length} skipped.` : "."}`);
      if (errors.length) setParseError(errors.map((item: { code?: string; message?: string }) => `${item.code || "Code"}: ${item.message}`).join(" "));
      else {
        setPaste("");
        setParsed([]);
      }
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Those vouchers didn't save.");
    } finally {
      setBusy(false);
    }
  }

  async function voidOne(id: string) {
    if (!window.confirm("Void this code? It cannot be used to book.")) return;
    onError(null);
    const res = await fetch("/api/bookings/admin", {
      method: "POST",
      headers: await coachHeaders(true),
      body: JSON.stringify({ action: "void-credit", creditId: id }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      onError(body.error || "That code didn't void.");
      return;
    }
    await onChanged();
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white px-4 py-3">
      <h2 className="text-sm font-bold text-stone-900">Gift vouchers</h2>
      <p className="mt-1 text-xs text-stone-500">
        Make a code, or bring unused Acuity codes across. Players type the same code when they book.
      </p>

      <form onSubmit={createOne} className="mt-3 space-y-2">
        <label className="block text-xs font-semibold text-stone-600">
          Lesson it books
          <select value={offerSlug} onChange={(event) => setOfferSlug(event.target.value)} className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-normal text-stone-900">
            {choices.map((lesson) => (
              <option key={lesson.slug} value={lesson.slug}>
                {lesson.name}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs font-semibold text-stone-600">
            Lessons left
            <input type="number" min={1} max={50} value={remaining} onChange={(event) => setRemaining(Number(event.target.value))} className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-normal" />
          </label>
          <label className="block text-xs font-semibold text-stone-600">
            Code, optional
            <input value={code} onChange={(event) => setCode(event.target.value)} placeholder="Made for you" autoCapitalize="characters" className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-normal" />
          </label>
        </div>
        <label className="block text-xs font-semibold text-stone-600">
          Who it is for
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Their name" className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-normal" />
        </label>
        <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Their email, optional" className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm" />
        <div className="grid grid-cols-2 gap-2">
          <input type="date" value={expires} onChange={(event) => setExpires(event.target.value)} className="rounded-xl border border-stone-200 px-3 py-2 text-sm" />
          <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Note, optional" className="rounded-xl border border-stone-200 px-3 py-2 text-sm" />
        </div>
        <button type="submit" disabled={busy} className="rounded-xl bg-[#014421] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">
          {busy ? "Saving…" : "Create voucher"}
        </button>
      </form>

      <div className="mt-4 border-t border-stone-100 pt-3">
        <h3 className="text-xs font-bold text-stone-900">Unused Acuity codes</h3>
        <p className="mt-1 text-xs text-stone-500">
          Paste a spreadsheet with <span className="font-semibold">code, lesson, remaining, name, email, expires</span>, or the Acuity certificate list. The sales export has no codes in it.
        </p>
        <textarea
          value={paste}
          onChange={(event) => readImport(event.target.value)}
          rows={4}
          placeholder={"code, lesson, remaining, name, email\n514794CC, 1 hour lesson, 1, Sam Lee, sam@email.com"}
          className="mt-2 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
        />
        <label className="mt-2 block text-xs font-semibold text-stone-600">
          Or choose a file
          <input
            type="file"
            accept=".csv,.txt,.json,text/csv,application/json"
            className="mt-1 block w-full text-xs font-normal"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              void file.text().then(readImport);
            }}
          />
        </label>
        {parseError ? <p className="mt-2 text-xs text-red-800">{parseError}</p> : null}
        {products.length > 0 ? (
          <div className="mt-3 space-y-2">
            {products.map((product) => (
              <label key={product} className="block text-xs font-semibold text-stone-600">
                {product}
                <select
                  value={lessonFor[product] ?? ""}
                  onChange={(event) => setLessonFor((current) => ({ ...current, [product]: event.target.value }))}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-normal text-stone-900"
                >
                  <option value="">Choose the lesson</option>
                  {choices.map((lesson) => (
                    <option key={lesson.slug} value={lesson.slug}>
                      {lesson.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <label className="block text-xs font-semibold text-stone-600">
              If a row does not say how many are left
              <input type="number" min={1} max={50} value={fallbackRemaining} onChange={(event) => setFallbackRemaining(Number(event.target.value))} className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-normal" />
            </label>
            <ul className="space-y-1 text-xs text-stone-600">
              {parsed.slice(0, 6).map((row) => {
                const lesson = choices.find((item) => item.slug === lessonFor[row.product || "Lesson"]);
                const left = lesson ? lessonsLeft(row, lesson.durationMinutes) ?? fallbackRemaining : null;
                return (
                  <li key={row.code}>
                    <span className="font-semibold tracking-wide text-stone-800">{row.code}</span>
                    {left == null ? " · pick a lesson" : left < 1 ? " · used up" : ` · ${left} left`}
                    {row.email ? ` · ${row.email}` : ""}
                  </li>
                );
              })}
              {parsed.length > 6 ? <li>And {parsed.length - 6} more.</li> : null}
            </ul>
            <button type="button" onClick={() => void importRows()} disabled={busy || importable === 0} className="rounded-xl bg-[#014421] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {busy ? "Importing…" : `Import ${importable}`}
            </button>
            {importNote ? <p className="text-xs text-[#014421]">{importNote}</p> : null}
          </div>
        ) : null}
      </div>

      <ul className="mt-4 space-y-2 border-t border-stone-100 pt-3">
        {credits.length === 0 ? <li className="text-sm text-stone-500">No codes waiting to be booked.</li> : null}
        {credits.map((credit) => (
          <li key={credit.id} className="text-sm text-stone-700">
            <span className="font-semibold tracking-wide">{credit.code}</span> · {credit.remaining} left · {credit.offerName}
            <span className="block text-xs text-stone-500">
              {SOURCE_LABEL[credit.source] || "Code"}
              {credit.recipientName ? ` · ${credit.recipientName}` : ""}
              {credit.recipientEmail ? ` · ${credit.recipientEmail}` : ""}
              {credit.expiresAt ? ` · expires ${credit.expiresAt.slice(0, 10)}` : ""}
            </span>
            {credit.note ? <span className="block text-xs text-stone-500">{credit.note}</span> : null}
            <button type="button" onClick={() => void voidOne(credit.id)} className="text-xs font-semibold text-red-700">
              Void
            </button>
          </li>
        ))}
      </ul>
    </section>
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

async function postCredits(rows: unknown[]) {
  const res = await fetch("/api/bookings/admin", {
    method: "POST",
    headers: await coachHeaders(true),
    body: JSON.stringify({ action: "issue-credits", rows }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || "Those vouchers didn't save.");
  return body as { added?: { code: string }[]; errors?: { code?: string; message?: string }[] };
}
