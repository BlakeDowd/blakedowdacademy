"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2, Plus, Trash2, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { isCoachEmail } from "@/lib/coachEmails";
import { createClient } from "@/lib/supabase/client";
import {
  INVOICE_DEFAULT_JUNIORS,
  INVOICE_DEFAULTS,
  INVOICE_PRESET_DESCRIPTIONS,
  INVOICE_STORAGE,
} from "@/lib/invoice/constants";
import {
  defaultTermsYmd,
  formatInvoiceDate,
  formatLessonDate,
  gstFromInclusive,
  invoiceSubtotal,
  lineDescriptionWithDates,
  lineTotal,
  money,
  parseLocalYmd,
  todayYmd,
} from "@/lib/invoice/math";
import type {
  InvoiceDraft,
  InvoiceHistoryEntry,
  InvoiceLineItem,
  InvoiceLineKind,
  InvoiceSavedCustom,
} from "@/lib/invoice/types";

const CLINIC_EMAILS_KEY = "clinic-saved-emails";
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;

function newId() {
  return `line-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function ymdFromParts(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

function monthLabel(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString("en-AU", { month: "long", year: "numeric" });
}

/** Monday-first grid cells for a calendar month. */
function monthCells(year: number, monthIndex: number): Array<{ ymd: string; day: number } | null> {
  const first = new Date(year, monthIndex, 1);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const mondayIndex = (first.getDay() + 6) % 7;
  const cells: Array<{ ymd: string; day: number } | null> = [];
  for (let i = 0; i < mondayIndex; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ day, ymd: ymdFromParts(year, monthIndex, day) });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function LessonMonthPicker({
  selected,
  onToggle,
  hint = "Tap every lesson day · {count} selected",
}: {
  selected: string[];
  onToggle: (ymd: string) => void;
  hint?: string;
}) {
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const seed = selected[0] ? parseLocalYmd(selected[0]) : new Date();
  const [cursor, setCursor] = useState(() => ({
    year: (seed ?? new Date()).getFullYear(),
    month: (seed ?? new Date()).getMonth(),
  }));
  const cells = useMemo(() => monthCells(cursor.year, cursor.month), [cursor.year, cursor.month]);

  return (
    <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() =>
            setCursor((prev) => {
              const month = prev.month - 1;
              return month < 0 ? { year: prev.year - 1, month: 11 } : { year: prev.year, month };
            })
          }
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-stone-700 shadow-sm"
          aria-label="Previous month"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
        <p className="text-sm font-bold text-stone-900">{monthLabel(cursor.year, cursor.month)}</p>
        <button
          type="button"
          onClick={() =>
            setCursor((prev) => {
              const month = prev.month + 1;
              return month > 11 ? { year: prev.year + 1, month: 0 } : { year: prev.year, month };
            })
          }
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-stone-700 shadow-sm"
          aria-label="Next month"
        >
          <ChevronRight className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="mb-1 grid grid-cols-7 gap-1">
        {WEEKDAYS.map((day) => (
          <span key={day} className="py-1 text-center text-[10px] font-bold uppercase tracking-wide text-stone-400">
            {day}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((cell, index) => {
          if (!cell) return <span key={`empty-${index}`} className="h-10" />;
          const on = selectedSet.has(cell.ymd);
          return (
            <button
              key={cell.ymd}
              type="button"
              onClick={() => onToggle(cell.ymd)}
              className={`flex h-10 items-center justify-center rounded-xl text-sm font-semibold transition-colors ${
                on
                  ? "bg-[#014421] text-white shadow-sm"
                  : "bg-white text-stone-800 hover:bg-stone-100 active:bg-stone-200"
              }`}
              aria-pressed={on}
            >
              {cell.day}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-center text-[11px] text-stone-500">
        {hint.replace("{count}", String(selected.length))}
      </p>
    </div>
  );
}

function emptyLine(partial?: Partial<InvoiceLineItem>): InvoiceLineItem {
  return {
    id: newId(),
    description: "",
    dates: [],
    quantity: 1,
    unitPrice: INVOICE_DEFAULTS.unitPrice,
    kind: "custom",
    ...partial,
  };
}

function lineKind(line: InvoiceLineItem): InvoiceLineKind {
  return line.kind ?? "custom";
}

function readNextNumber(): number {
  if (typeof window === "undefined") return INVOICE_DEFAULTS.nextNumber;
  const raw = window.localStorage.getItem(INVOICE_STORAGE.nextNumber);
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : INVOICE_DEFAULTS.nextNumber;
}

function writeNextNumber(n: number) {
  window.localStorage.setItem(INVOICE_STORAGE.nextNumber, String(n));
}

function readClinicEmails(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(CLINIC_EMAILS_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => String(item).trim().toLowerCase()).filter((e) => e.includes("@"));
  } catch {
    return [];
  }
}

function writeClinicEmails(emails: string[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CLINIC_EMAILS_KEY, JSON.stringify(emails));
}

function normalizeJuniorName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function isPresetDescription(value: string): boolean {
  const name = normalizeJuniorName(value).toLowerCase();
  return INVOICE_PRESET_DESCRIPTIONS.some((item) => item.toLowerCase() === name);
}

function readJuniors(): { names: string[]; existed: boolean } {
  if (typeof window === "undefined") return { names: [], existed: false };
  try {
    const raw = window.localStorage.getItem(INVOICE_STORAGE.juniors);
    if (raw == null) return { names: [], existed: false };
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { names: [], existed: true };
    const seen = new Set<string>();
    const names: string[] = [];
    for (const item of parsed) {
      const name = normalizeJuniorName(String(item ?? ""));
      const key = name.toLowerCase();
      if (!name || isPresetDescription(name) || seen.has(key)) continue;
      seen.add(key);
      names.push(name);
    }
    return {
      names: names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })),
      existed: true,
    };
  } catch {
    return { names: [], existed: true };
  }
}

function writeJuniors(names: string[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(INVOICE_STORAGE.juniors, JSON.stringify(names));
}

function mergeNames(...lists: Array<string[] | undefined>): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const list of lists) {
    for (const item of list ?? []) {
      const name = normalizeJuniorName(item);
      const key = name.toLowerCase();
      if (!name || isPresetDescription(name) || seen.has(key)) continue;
      seen.add(key);
      names.push(name);
    }
  }
  return names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

const PREFIX_CLEANUP_KEY = "invoice_prefix_cleanup_v1";

/** Remove names that are just the start of another saved name, unless they were really invoiced. */
function dropTypingPrefixes(names: string[], protectedNames: string[]): string[] {
  const keep = new Set(protectedNames.map((n) => normalizeJuniorName(n).toLowerCase()));
  const lower = names.map((n) => n.toLowerCase());
  return names.filter((name, i) => {
    const key = lower[i];
    if (keep.has(key)) return true;
    return !lower.some((other, j) => j !== i && other.length > key.length && other.startsWith(key));
  });
}

function readAdults(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(INVOICE_STORAGE.adults) || "[]");
    if (!Array.isArray(parsed)) return [];
    return mergeNames(parsed.map((item) => String(item ?? "")));
  } catch {
    return [];
  }
}

function writeAdults(names: string[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(INVOICE_STORAGE.adults, JSON.stringify(names));
}

function readCustoms(): InvoiceSavedCustom[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(INVOICE_STORAGE.customs) || "[]");
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const rows: InvoiceSavedCustom[] = [];
    for (const item of parsed) {
      const description = normalizeJuniorName(String((item as InvoiceSavedCustom)?.description ?? ""));
      const key = description.toLowerCase();
      const unitPrice = Number((item as InvoiceSavedCustom)?.unitPrice);
      if (!description || isPresetDescription(description) || seen.has(key)) continue;
      seen.add(key);
      rows.push({
        description,
        unitPrice: Number.isFinite(unitPrice) && unitPrice >= 0 ? unitPrice : INVOICE_DEFAULTS.unitPrice,
      });
    }
    return rows.sort((a, b) =>
      a.description.localeCompare(b.description, undefined, { sensitivity: "base" }),
    );
  } catch {
    return [];
  }
}

function writeCustoms(rows: InvoiceSavedCustom[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(INVOICE_STORAGE.customs, JSON.stringify(rows.slice(0, 80)));
}

function mergeCustoms(...lists: Array<InvoiceSavedCustom[] | undefined>): InvoiceSavedCustom[] {
  const map = new Map<string, InvoiceSavedCustom>();
  for (const list of lists) {
    for (const item of list ?? []) {
      const description = normalizeJuniorName(item.description);
      const key = description.toLowerCase();
      if (!description || isPresetDescription(description)) continue;
      const unitPrice = Number(item.unitPrice);
      map.set(key, {
        description,
        unitPrice: Number.isFinite(unitPrice) && unitPrice >= 0 ? unitPrice : INVOICE_DEFAULTS.unitPrice,
      });
    }
  }
  return [...map.values()].sort((a, b) =>
    a.description.localeCompare(b.description, undefined, { sensitivity: "base" }),
  );
}

function readDraft(): InvoiceDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(INVOICE_STORAGE.draft);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as InvoiceDraft;
    if (!parsed || !Array.isArray(parsed.lines)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeDraft(draft: InvoiceDraft) {
  window.localStorage.setItem(INVOICE_STORAGE.draft, JSON.stringify(draft));
}

function readHistory(): InvoiceHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(INVOICE_STORAGE.history) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((row) => row && typeof row === "object" && row.draft)
      .map((row) => ({
        id: String(row.id ?? newId()),
        sentAt: String(row.sentAt ?? ""),
        total: Number(row.total) || 0,
        emailNote: row.emailNote ? String(row.emailNote) : undefined,
        draft: row.draft as InvoiceDraft,
      }))
      .sort((a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime());
  } catch {
    return [];
  }
}

function writeHistory(entries: InvoiceHistoryEntry[]) {
  window.localStorage.setItem(INVOICE_STORAGE.history, JSON.stringify(entries.slice(0, 100)));
}

function formatSentAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || "Sent";
  return date.toLocaleString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function freshDraft(): InvoiceDraft {
  const invoiceDate = todayYmd();
  return {
    invoiceNumber: readNextNumber(),
    invoiceDate,
    termsDate: defaultTermsYmd(invoiceDate),
    orderNo: "",
    billTo: INVOICE_DEFAULTS.billTo,
    emails: readClinicEmails().slice(0, 4),
    lines: [],
  };
}

export default function CoachInvoicePage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [draft, setDraft] = useState<InvoiceDraft | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [emailDraft, setEmailDraft] = useState("");
  const [emailNote, setEmailNote] = useState("");
  const [savedEmails, setSavedEmails] = useState<string[]>([]);
  const [savedJuniors, setSavedJuniors] = useState<string[]>([]);
  const [savedAdults, setSavedAdults] = useState<string[]>([]);
  const [savedCustoms, setSavedCustoms] = useState<InvoiceSavedCustom[]>([]);
  const [history, setHistory] = useState<InvoiceHistoryEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.push("/login");
      return;
    }
    if (!isCoachEmail(user.email)) {
      router.push("/");
      return;
    }
    setSavedEmails(readClinicEmails());
    const historyRows = readHistory();
    setHistory(historyRows);
    const historyJuniors = historyRows.flatMap((row) =>
      row.draft.lines.filter((line) => lineKind(line) === "junior").map((line) => line.description),
    );
    const historyAdults = historyRows.flatMap((row) =>
      row.draft.lines.filter((line) => lineKind(line) === "adult").map((line) => line.description),
    );
    const historyCustoms = historyRows.flatMap((row) =>
      row.draft.lines
        .filter((line) => lineKind(line) === "custom")
        .map((line) => ({ description: line.description, unitPrice: line.unitPrice })),
    );
    const stored = readJuniors();
    // One-time cleanup of partial names ("S", "Se", "Sea"…) saved by an earlier per-keystroke bug.
    const cleanup = window.localStorage.getItem(PREFIX_CLEANUP_KEY) !== "1";
    let juniors = mergeNames(
      stored.names,
      historyJuniors,
      stored.existed ? [] : [...INVOICE_DEFAULT_JUNIORS],
    );
    let adults = mergeNames(readAdults(), historyAdults);
    let customs = mergeCustoms(readCustoms(), historyCustoms);
    if (cleanup) {
      juniors = dropTypingPrefixes(juniors, [...historyJuniors, ...INVOICE_DEFAULT_JUNIORS]);
      adults = dropTypingPrefixes(adults, historyAdults);
      const keptCustoms = new Set(
        dropTypingPrefixes(
          customs.map((item) => item.description),
          historyCustoms.map((item) => item.description),
        ).map((name) => name.toLowerCase()),
      );
      customs = customs.filter((item) => keptCustoms.has(item.description.toLowerCase()));
      window.localStorage.setItem(PREFIX_CLEANUP_KEY, "1");
    }
    writeJuniors(juniors);
    setSavedJuniors(juniors);
    writeAdults(adults);
    setSavedAdults(adults);
    writeCustoms(customs);
    setSavedCustoms(customs);
    const saved = readDraft();
    setDraft(saved ?? freshDraft());
  }, [user, loading, router]);

  useEffect(() => {
    if (!draft) return;
    writeDraft(draft);
  }, [draft]);

  const total = useMemo(() => (draft ? invoiceSubtotal(draft.lines) : 0), [draft]);
  const gst = useMemo(() => gstFromInclusive(total), [total]);
  const selectedEmails = draft?.emails ?? [];
  const unusedSavedEmails = useMemo(
    () => savedEmails.filter((email) => !selectedEmails.includes(email)),
    [savedEmails, selectedEmails],
  );

  const rememberLine = useCallback((line: Pick<InvoiceLineItem, "description" | "unitPrice" | "kind">) => {
    const name = normalizeJuniorName(line.description);
    if (!name || isPresetDescription(name)) return;
    const kind = line.kind ?? "custom";
    if (kind === "junior") {
      setSavedJuniors((prev) => {
        const next = mergeNames(prev, [name]);
        writeJuniors(next);
        return next;
      });
      return;
    }
    if (kind === "adult") {
      setSavedAdults((prev) => {
        const next = mergeNames(prev, [name]);
        writeAdults(next);
        return next;
      });
      return;
    }
    setSavedCustoms((prev) => {
      const next = mergeCustoms(prev, [{ description: name, unitPrice: line.unitPrice }]);
      writeCustoms(next);
      return next;
    });
  }, []);

  const updateLine = useCallback(
    (id: string, patch: Partial<InvoiceLineItem>) => {
      setDraft((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          lines: prev.lines.map((line) => (line.id === id ? { ...line, ...patch } : line)),
        };
      });
    },
    [],
  );

  /** Save a line's name only once it is finished (blur / collapse / date picked / send), never per keystroke. */
  const rememberLineById = (id: string) => {
    const line = draft?.lines.find((item) => item.id === id);
    if (line) rememberLine(line);
  };

  const addLine = (partial?: Partial<InvoiceLineItem>) => {
    const line = emptyLine(partial);
    if (line.description) rememberLine(line);
    setDraft((prev) => (prev ? { ...prev, lines: [...prev.lines, line] } : prev));
    setEditingId(line.id);
    setError(null);
    setSuccess(null);
  };

  const addJuniorLine = (name: string) => {
    addLine({ description: name, quantity: 0, dates: [], kind: "junior" });
  };

  const addAdultLine = (name = "") => {
    addLine({ description: name, quantity: 0, dates: [], kind: "adult" });
  };

  const addCustomLine = (item?: Partial<InvoiceSavedCustom>) => {
    addLine({
      description: item?.description ?? "",
      quantity: 1,
      dates: [],
      unitPrice: item?.unitPrice ?? INVOICE_DEFAULTS.unitPrice,
      kind: "custom",
    });
  };

  const deleteSavedJunior = (name: string) => {
    if (!window.confirm(`Delete saved junior ${name}?`)) return;
    setSavedJuniors((prev) => {
      const next = prev.filter((item) => item.toLowerCase() !== name.toLowerCase());
      writeJuniors(next);
      return next;
    });
  };

  const deleteSavedAdult = (name: string) => {
    if (!window.confirm(`Delete saved adult ${name}?`)) return;
    setSavedAdults((prev) => {
      const next = prev.filter((item) => item.toLowerCase() !== name.toLowerCase());
      writeAdults(next);
      return next;
    });
  };

  const deleteSavedCustom = (description: string) => {
    if (!window.confirm(`Delete saved line "${description}"?`)) return;
    setSavedCustoms((prev) => {
      const next = prev.filter((item) => item.description.toLowerCase() !== description.toLowerCase());
      writeCustoms(next);
      return next;
    });
  };

  const removeLine = (id: string) => {
    setDraft((prev) => (prev ? { ...prev, lines: prev.lines.filter((line) => line.id !== id) } : prev));
    if (editingId === id) setEditingId(null);
  };

  const toggleDateOnLine = (lineId: string, ymd: string) => {
    // Picking a date means the name is finished (iOS doesn't always blur the input first).
    rememberLineById(lineId);
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        lines: prev.lines.map((line) => {
          if (line.id !== lineId) return line;
          const has = line.dates.includes(ymd);
          const dates = has ? line.dates.filter((d) => d !== ymd) : [...line.dates, ymd].sort();
          return { ...line, dates, quantity: dates.length };
        }),
      };
    });
  };

  const removeDate = (lineId: string, ymd: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        lines: prev.lines.map((line) => {
          if (line.id !== lineId) return line;
          const dates = line.dates.filter((d) => d !== ymd);
          return {
            ...line,
            dates,
            quantity: dates.length > 0 ? dates.length : line.quantity,
          };
        }),
      };
    });
  };

  const addEmailAddress = (raw: string) => {
    const email = raw.trim().toLowerCase();
    if (!email.includes("@")) return;
    setDraft((prev) => {
      if (!prev) return prev;
      if (prev.emails.includes(email)) return prev;
      return { ...prev, emails: [...prev.emails, email] };
    });
    setSavedEmails((prev) => {
      if (prev.includes(email)) return prev;
      const next = [...prev, email];
      writeClinicEmails(next);
      return next;
    });
    setEmailDraft("");
  };

  const addEmail = () => addEmailAddress(emailDraft);

  const removeEmailAddress = (email: string) => {
    if (!window.confirm(`Remove ${email} from this invoice?`)) return;
    setDraft((prev) => (prev ? { ...prev, emails: prev.emails.filter((item) => item !== email) } : prev));
  };

  const deleteSavedEmail = (email: string) => {
    if (!window.confirm(`Delete saved email ${email}? You can add it again later.`)) return;
    setSavedEmails((prev) => {
      const next = prev.filter((item) => item !== email);
      writeClinicEmails(next);
      return next;
    });
    setDraft((prev) => (prev ? { ...prev, emails: prev.emails.filter((item) => item !== email) } : prev));
  };

  const deleteHistoryEntry = (id: string) => {
    const entry = history.find((row) => row.id === id);
    const label = entry ? `invoice ${entry.draft.invoiceNumber}` : "this invoice";
    if (!window.confirm(`Are you sure you want to delete ${label} from history?`)) return;
    setHistory((prev) => {
      const next = prev.filter((row) => row.id !== id);
      writeHistory(next);
      return next;
    });
  };

  const loadHistoryEntry = (entry: InvoiceHistoryEntry) => {
    if (
      draft &&
      draft.lines.length > 0 &&
      !window.confirm("Replace the current draft with this invoice from history?")
    ) {
      return;
    }
    setDraft({
      ...entry.draft,
      lines: entry.draft.lines.map((line) => ({ ...line, id: line.id || newId() })),
    });
    setEmailNote(entry.emailNote || "");
    setEditingId(null);
    setError(null);
    setSuccess(`Loaded invoice ${entry.draft.invoiceNumber} from history.`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const sendInvoice = async () => {
    if (!draft) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      if (draft.lines.length === 0) throw new Error("Add at least one line.");
      if (draft.emails.length === 0) throw new Error("Add the club email.");
      for (const line of draft.lines) {
        if (!line.description.trim()) throw new Error("Every line needs a description.");
        if (!(line.quantity > 0)) throw new Error(`Set a quantity for ${line.description}.`);
      }

      const snapshot: InvoiceDraft = {
        ...draft,
        lines: draft.lines.map((line) => ({ ...line, dates: [...line.dates] })),
        emails: [...draft.emails],
      };
      const note = emailNote;

      const res = await fetch("/api/coach/invoice", {
        method: "POST",
        headers: await coachHeaders(),
        body: JSON.stringify({ ...snapshot, emailNote: note }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        invoiceNumber?: number;
        total?: number;
      };
      if (!res.ok) throw new Error(body.error || "Send failed.");

      const sentNumber = body.invoiceNumber ?? snapshot.invoiceNumber;
      const entry: InvoiceHistoryEntry = {
        id: `inv-${sentNumber}-${Date.now()}`,
        sentAt: new Date().toISOString(),
        total: Number(body.total) || invoiceSubtotal(snapshot.lines),
        emailNote: note.trim() || undefined,
        draft: { ...snapshot, invoiceNumber: sentNumber },
      };
      setHistory((prev) => {
        const next = [entry, ...prev.filter((row) => row.draft.invoiceNumber !== sentNumber)];
        writeHistory(next);
        return next;
      });
      for (const line of snapshot.lines) rememberLine(line);

      const next = sentNumber + 1;
      writeNextNumber(next);
      setSuccess(`Invoice ${sentNumber} sent.`);
      setDraft({
        ...freshDraft(),
        invoiceNumber: next,
        emails: snapshot.emails,
      });
      setEditingId(null);
      setEmailNote("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Send failed.");
    } finally {
      setBusy(false);
    }
  };

  if (loading || !draft) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-stone-500">
        <Loader2 className="h-6 w-6 animate-spin" aria-hidden />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-md flex-col overflow-x-hidden pb-28">
      <header className="shrink-0 border-b border-[#014421]/10 bg-[#014421] px-4 pb-5 pt-4">
        <Link
          href="/dashboard/coach"
          className="inline-flex items-center gap-1.5 py-1.5 pr-2 text-sm font-semibold text-white hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Coach
        </Link>
        <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.12em] text-[#FFC966]">Club billing</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-white">Invoice</h1>
        <p className="mt-1 text-sm font-medium text-white/90">
          Add students, tap lesson dates, send the PDF to the club.
        </p>
      </header>

      <div className="space-y-4 px-4 pt-4">
        <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-stone-400">
                Invoice No.
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={draft.invoiceNumber}
                onChange={(e) =>
                  setDraft({ ...draft, invoiceNumber: Math.max(1, Math.round(Number(e.target.value) || 1)) })
                }
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-3 text-base font-semibold text-stone-900 outline-none focus:border-[#014421]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-stone-400">
                Invoice date
              </span>
              <input
                type="date"
                value={draft.invoiceDate}
                onChange={(e) => {
                  const invoiceDate = e.target.value;
                  setDraft({
                    ...draft,
                    invoiceDate,
                    termsDate: draft.termsDate || defaultTermsYmd(invoiceDate),
                  });
                }}
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-3 text-base text-stone-900 outline-none focus:border-[#014421]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-stone-400">
                Terms / due
              </span>
              <input
                type="date"
                value={draft.termsDate}
                onChange={(e) => setDraft({ ...draft, termsDate: e.target.value })}
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-3 text-base text-stone-900 outline-none focus:border-[#014421]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-stone-400">
                Order No.
              </span>
              <input
                type="text"
                value={draft.orderNo}
                onChange={(e) => setDraft({ ...draft, orderNo: e.target.value })}
                placeholder="Optional"
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-3 text-base text-stone-900 outline-none focus:border-[#014421]"
              />
            </label>
          </div>
          <label className="mt-3 block">
            <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-stone-400">Bill to</span>
            <input
              type="text"
              value={draft.billTo}
              onChange={(e) => setDraft({ ...draft, billTo: e.target.value })}
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-3 text-base text-stone-900 outline-none focus:border-[#014421]"
            />
          </label>
        </section>

        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-stone-900">Line items</h2>
            <span className="text-xs text-stone-500">{draft.lines.length} lines</span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => addLine({ description: "", quantity: 0, dates: [], kind: "junior" })}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#014421] px-3 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              Junior
            </button>
            <button
              type="button"
              onClick={() => addAdultLine()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#014421] px-3 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              Adult lesson
            </button>
            <button
              type="button"
              onClick={() => addCustomLine()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#014421] bg-white px-3 py-2 text-xs font-semibold text-[#014421]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              Custom line
            </button>
            <button
              type="button"
              onClick={() =>
                addLine({
                  description: "Junior Thursday Training Per Hour",
                  quantity: 0,
                  dates: [],
                  kind: "custom",
                })
              }
              className="rounded-full border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700"
            >
              Junior clinic
            </button>
            <button
              type="button"
              onClick={() =>
                addLine({
                  description: "Cadet Training",
                  quantity: 1.5,
                  dates: [],
                  kind: "custom",
                })
              }
              className="rounded-full border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700"
            >
              Cadet
            </button>
          </div>

          {savedJuniors.length > 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-3 shadow-sm">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-stone-400">
                Saved juniors · tap to add
              </p>
              <div className="flex flex-wrap gap-1.5">
                {savedJuniors.map((name) => (
                  <span
                    key={name}
                    className="inline-flex max-w-full items-center gap-1 rounded-full border border-stone-200 bg-stone-50 pl-3 pr-1 py-1"
                  >
                    <button
                      type="button"
                      onClick={() => addJuniorLine(name)}
                      className="truncate text-xs font-semibold text-stone-800"
                    >
                      {name}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSavedJunior(name)}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-stone-400 hover:bg-white hover:text-red-600"
                      aria-label={`Delete saved junior ${name}`}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {savedAdults.length > 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-3 shadow-sm">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-stone-400">
                Saved adults · tap to add
              </p>
              <div className="flex flex-wrap gap-1.5">
                {savedAdults.map((name) => (
                  <span
                    key={name}
                    className="inline-flex max-w-full items-center gap-1 rounded-full border border-stone-200 bg-stone-50 pl-3 pr-1 py-1"
                  >
                    <button
                      type="button"
                      onClick={() => addAdultLine(name)}
                      className="truncate text-xs font-semibold text-stone-800"
                    >
                      {name}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSavedAdult(name)}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-stone-400 hover:bg-white hover:text-red-600"
                      aria-label={`Delete saved adult ${name}`}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {savedCustoms.length > 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-3 shadow-sm">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-stone-400">
                Saved custom lines · tap to add
              </p>
              <ul className="space-y-1.5">
                {savedCustoms.map((item) => (
                  <li
                    key={item.description}
                    className="flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => addCustomLine(item)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block truncate text-xs font-semibold text-stone-800">
                        {item.description}
                      </span>
                      <span className="text-[11px] text-stone-500">{money(item.unitPrice)} each</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSavedCustom(item.description)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-400 hover:bg-white hover:text-red-600"
                      aria-label={`Delete saved line ${item.description}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {draft.lines.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-stone-200 bg-stone-50 px-4 py-6 text-center text-sm text-stone-500">
              Add a junior, adult lesson, or any custom line with your own amount.
            </p>
          ) : (
            <ul className="space-y-2">
              {draft.lines.map((line) => {
                const open = editingId === line.id;
                const kind = lineKind(line);
                const isPerson = kind === "junior" || kind === "adult";
                return (
                  <li
                    key={line.id}
                    className={`rounded-2xl border bg-white shadow-sm ${
                      open ? "border-[#014421]" : "border-stone-200"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (editingId) rememberLineById(editingId);
                        setEditingId(open ? null : line.id);
                      }}
                      className="flex w-full items-start gap-3 px-4 py-3 text-left"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold text-stone-900">
                          {line.description.trim() || (kind === "adult" ? "Adult lesson" : kind === "junior" ? "Junior" : "Custom line")}
                        </span>
                        <span className="mt-0.5 block text-xs text-stone-500">
                          {line.dates.length > 0
                            ? `${line.dates.length} lesson${line.dates.length === 1 ? "" : "s"} · ${line.dates.map(formatLessonDate).join(" · ")}`
                            : isPerson
                              ? "Tap to name + pick dates"
                              : "Tap to set description, qty & price"}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-sm font-bold text-stone-900">{money(lineTotal(line))}</span>
                        <span className="text-[11px] text-stone-400">
                          {line.quantity} × {money(line.unitPrice)}
                        </span>
                      </span>
                    </button>

                    {open ? (
                      <div className="space-y-3 border-t border-stone-100 px-4 pb-4 pt-3">
                        <label className="block">
                          <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-stone-400">
                            {kind === "junior"
                              ? "Junior name"
                              : kind === "adult"
                                ? "Adult name"
                                : "Description"}
                          </span>
                          <input
                            type="text"
                            value={line.description}
                            onChange={(e) => updateLine(line.id, { description: e.target.value })}
                            onBlur={() => rememberLineById(line.id)}
                            placeholder={
                              kind === "junior"
                                ? "e.g. Sean Sammons"
                                : kind === "adult"
                                  ? "e.g. Jane Smith"
                                  : "e.g. Charity Golf Day"
                            }
                            className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-3 text-base text-stone-900 outline-none focus:border-[#014421]"
                            autoFocus={!line.description}
                          />
                        </label>

                        <div className="grid grid-cols-2 gap-3">
                          <label className="block">
                            <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-stone-400">
                              Quantity
                            </span>
                            <input
                              type="number"
                              inputMode="decimal"
                              step="0.5"
                              min={0}
                              value={line.quantity}
                              onChange={(e) =>
                                updateLine(line.id, { quantity: Math.max(0, Number(e.target.value) || 0) })
                              }
                              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-3 text-base text-stone-900 outline-none focus:border-[#014421]"
                            />
                          </label>
                          <label className="block">
                            <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-stone-400">
                              Price each (inc GST)
                            </span>
                            <input
                              type="number"
                              inputMode="decimal"
                              step="1"
                              min={0}
                              value={line.unitPrice}
                              onBlur={() => rememberLineById(line.id)}
                              onChange={(e) =>
                                updateLine(line.id, {
                                  unitPrice: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-3 text-base text-stone-900 outline-none focus:border-[#014421]"
                            />
                          </label>
                        </div>
                        <p className="text-xs font-semibold text-stone-700">
                          Line total: {money(lineTotal(line))}
                        </p>

                        <div>
                          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-stone-400">
                            {isPerson ? "Lesson dates" : "Dates (optional)"}
                          </span>
                          <LessonMonthPicker
                            selected={line.dates}
                            onToggle={(ymd) => toggleDateOnLine(line.id, ymd)}
                            hint={
                              isPerson
                                ? "Tap every lesson day · {count} selected"
                                : "Optional dates · {count} selected"
                            }
                          />
                          {line.dates.length > 0 ? (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {line.dates.map((ymd) => (
                                <button
                                  key={ymd}
                                  type="button"
                                  onClick={() => removeDate(line.id, ymd)}
                                  className="inline-flex items-center gap-1 rounded-full bg-[#014421]/10 px-2.5 py-1.5 text-xs font-semibold text-[#014421]"
                                >
                                  {formatLessonDate(ymd)}
                                  <X className="h-3 w-3 opacity-60" aria-hidden />
                                </button>
                              ))}
                            </div>
                          ) : null}
                          <p className="mt-1.5 text-[11px] text-stone-400">
                            {isPerson
                              ? "Quantity follows dates you tap — override above if needed."
                              : "Set quantity and price above. Dates only if you want them on the invoice."}
                          </p>
                        </div>

                        <p className="rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-600">
                          On invoice: {lineDescriptionWithDates(line) || "—"}
                        </p>

                        <button
                          type="button"
                          onClick={() => removeLine(line.id)}
                          className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                          Remove line
                        </button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-sm font-bold text-stone-900">Send to</h2>

          {draft.emails.length > 0 ? (
            <div className="mb-3 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-stone-400">Selected</p>
              <ul className="space-y-1.5">
                {draft.emails.map((email) => (
                  <li
                    key={email}
                    className="flex items-center gap-2 rounded-xl border border-[#014421]/20 bg-[#014421]/5 px-3 py-2.5"
                  >
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-stone-900">{email}</span>
                    <button
                      type="button"
                      onClick={() => removeEmailAddress(email)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-500 hover:bg-white"
                      aria-label={`Remove ${email}`}
                    >
                      <X className="h-4 w-4" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mb-3 text-xs text-stone-500">Add the club email below, or tap a saved one.</p>
          )}

          {unusedSavedEmails.length > 0 ? (
            <div className="mb-3 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-stone-400">Saved · tap to add</p>
              <ul className="space-y-1.5">
                {unusedSavedEmails.map((email) => (
                  <li
                    key={email}
                    className="flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => addEmailAddress(email)}
                      className="min-w-0 flex-1 truncate text-left text-xs font-semibold text-stone-700"
                    >
                      {email}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSavedEmail(email)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-400 hover:bg-white hover:text-red-600"
                      aria-label={`Delete saved email ${email}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="flex gap-2">
            <input
              type="email"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              value={emailDraft}
              onChange={(e) => setEmailDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addEmail();
                }
              }}
              placeholder="club@email.com"
              className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-3 text-base text-stone-900 outline-none focus:border-[#014421]"
            />
            <button
              type="button"
              onClick={addEmail}
              className="rounded-xl bg-[#014421] px-4 py-3 text-sm font-semibold text-white"
            >
              Add
            </button>
          </div>
          <label className="mt-3 block">
            <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-stone-400">
              Email note (optional)
            </span>
            <textarea
              value={emailNote}
              onChange={(e) => setEmailNote(e.target.value)}
              rows={2}
              placeholder="Anything for the club email body"
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-3 text-base text-stone-900 outline-none focus:border-[#014421]"
            />
          </label>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-sm">
            <span className="text-stone-500">Total including GST</span>
            <span className="text-lg font-bold text-stone-900">{money(total)}</span>
          </div>
          <div className="mt-1 flex items-center justify-between text-sm">
            <span className="text-stone-500">GST</span>
            <span className="font-medium text-stone-700">{money(gst)}</span>
          </div>
          <div className="mt-1 flex items-center justify-between text-sm">
            <span className="text-stone-500">Balance due</span>
            <span className="font-bold text-stone-900">{money(total)}</span>
          </div>
          <p className="mt-2 text-[11px] text-stone-400">
            Invoice {draft.invoiceNumber} · {formatInvoiceDate(draft.invoiceDate)}
            {draft.termsDate ? ` · terms ${formatInvoiceDate(draft.termsDate)}` : ""}
          </p>
        </section>

        {error ? (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
        ) : null}
        {success ? (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {success}
          </p>
        ) : null}

        <div className="flex gap-2 pb-4">
          <button
            type="button"
            onClick={() => {
              if (!window.confirm("Clear this draft and start a new invoice?")) return;
              setDraft(freshDraft());
              setEditingId(null);
              setEmailNote("");
              setError(null);
              setSuccess(null);
            }}
            className="rounded-xl border border-stone-200 px-4 py-3.5 text-sm font-semibold text-stone-700"
          >
            New
          </button>
          <button
            type="button"
            onClick={sendInvoice}
            disabled={busy || draft.lines.length === 0 || draft.emails.length === 0}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#FFA500] py-3.5 text-sm font-bold text-white shadow-md disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            {busy ? "Sending…" : `Send invoice · ${money(total)}`}
          </button>
        </div>
        {draft.lines.length === 0 || draft.emails.length === 0 ? (
          <p className="-mt-2 pb-2 text-center text-xs text-stone-500">
            {draft.lines.length === 0
              ? "Add at least one line item to send."
              : "Add a club email above to send."}
          </p>
        ) : null}

        <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-stone-900">Invoice history</h2>
            <span className="text-xs text-stone-500">{history.length}</span>
          </div>
          {history.length === 0 ? (
            <p className="text-sm text-stone-500">Sent invoices will show up here on this phone.</p>
          ) : (
            <ul className="space-y-2">
              {history.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-3"
                >
                  <div className="flex items-start gap-2">
                    <button
                      type="button"
                      onClick={() => loadHistoryEntry(entry)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block text-sm font-bold text-stone-900">
                        Invoice {entry.draft.invoiceNumber}
                      </span>
                      <span className="mt-0.5 block text-xs text-stone-500">
                        {formatSentAt(entry.sentAt)} · {money(entry.total)}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-stone-400">
                        {entry.draft.billTo}
                        {entry.draft.emails.length
                          ? ` · ${entry.draft.emails.join(", ")}`
                          : ""}
                      </span>
                      <span className="mt-0.5 block text-xs text-stone-400">
                        {entry.draft.lines.length} line
                        {entry.draft.lines.length === 1 ? "" : "s"} · tap to reload
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteHistoryEntry(entry.id)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-stone-400 hover:bg-white hover:text-red-600"
                      aria-label={`Delete invoice ${entry.draft.invoiceNumber}`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

async function coachHeaders(): Promise<HeadersInit> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const { data } = await createClient().auth.getSession();
  const token = data.session?.access_token;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}
