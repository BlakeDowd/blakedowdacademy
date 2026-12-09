"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatMoney } from "@/lib/booking/time";

export type AppointmentType = {
  slug: string;
  name: string;
  description: string;
  durationMinutes: number;
  priceCents: number;
  capacity: number;
  active: boolean;
  listed: boolean;
};

export const STARTER_APPOINTMENTS: AppointmentType[] = [
  {
    slug: "hour",
    name: "1 hour lesson",
    description: "A private hour for contact, direction, wedges or putting. TrackMan, Capto, force plates, HackMotion, Sportsbox and video are there for the part that needs them.",
    durationMinutes: 60,
    priceCents: 16000,
    capacity: 1,
    active: true,
    listed: true,
  },
  {
    slug: "two-hour",
    name: "2 hour lesson",
    description: "Two hours in one visit, enough for the full swing and the short game. Same tools as the one hour lesson.",
    durationMinutes: 120,
    priceCents: 28000,
    capacity: 1,
    active: true,
    listed: true,
  },
  {
    slug: "beginner",
    name: "Beginner clinic",
    description: "One hour if you are new, rusty, or not sure a full lesson is for you yet.",
    durationMinutes: 60,
    priceCents: 3000,
    capacity: 1,
    active: true,
    listed: true,
  },
  {
    slug: "junior",
    name: "Junior lesson",
    description: "A private hour for golfers under 18. Instruction is matched to their age and standard, and the lesson finishes with one part of the game to practise.",
    durationMinutes: 60,
    priceCents: 10000,
    capacity: 1,
    active: true,
    listed: true,
  },
  {
    slug: "on-course",
    name: "On-course lesson",
    description: "A playing lesson at Stonecutters Ridge Golf Club. Contact Blake to book. He arranges the tee time.",
    durationMinutes: 120,
    priceCents: 28000,
    capacity: 1,
    active: true,
    listed: true,
  },
  {
    slug: "junior-clinic",
    name: "Junior clinic",
    description: "Thursday 4–5 pm at Stonecutters Ridge. Juniors have to be a member of the golf club to join.",
    durationMinutes: 60,
    priceCents: 0,
    capacity: 12,
    active: true,
    listed: true,
  },
  {
    slug: "scholarship",
    name: "Scholarship lesson",
    description: "This is reserved for Scholarship students at Stonecutters Ridge Golf Club.",
    durationMinutes: 60,
    priceCents: 0,
    capacity: 1,
    active: true,
    listed: true,
  },
];

const LENGTHS = [30, 45, 60, 90, 120, 180];

type Draft = {
  slug: string;
  name: string;
  description: string;
  durationMinutes: number;
  priceDollars: string;
  capacity: number;
  listed: boolean;
  active: boolean;
};

export function AppointmentTypes({
  types,
  onChanged,
  onError,
}: {
  types: AppointmentType[];
  onChanged: () => Promise<void>;
  onError: (message: string | null) => void;
}) {
  const [rows, setRows] = useState<AppointmentType[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const shown = rows ?? types;

  function startNew() {
    setDraft({
      slug: "",
      name: "",
      description: "",
      durationMinutes: 60,
      priceDollars: "30",
      capacity: 8,
      listed: true,
      active: true,
    });
  }

  function startEdit(type: AppointmentType) {
    setDraft({
      slug: type.slug,
      name: type.name,
      description: type.description,
      durationMinutes: type.durationMinutes,
      priceDollars: String(type.priceCents / 100),
      capacity: type.capacity,
      listed: type.listed,
      active: type.active,
    });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setBusy(true);
    onError(null);
    const payload = {
      action: "save-appointment",
      slug: draft.slug || undefined,
      name: draft.name,
      description: draft.description,
      durationMinutes: draft.durationMinutes,
      priceDollars: Number(draft.priceDollars),
      capacity: draft.capacity,
      listed: draft.listed,
      active: draft.active,
    };
    try {
      const res = await fetch("/api/bookings/admin", {
        method: "POST",
        headers: await coachHeaders(true),
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      const local: AppointmentType = {
        slug: body.slug || draft.slug || draft.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "lesson",
        name: draft.name.trim(),
        description: draft.description.trim(),
        durationMinutes: draft.durationMinutes,
        priceCents: Math.round(Number(draft.priceDollars) * 100) || 0,
        capacity: draft.capacity,
        active: draft.active,
        listed: draft.listed,
      };
      const keepLocal = () => {
        setRows((current) => {
          const base = current ?? types;
          return base.some((item) => item.slug === local.slug)
            ? base.map((item) => (item.slug === local.slug ? local : item))
            : [...base, local];
        });
      };
      if (!res.ok) {
        if (/not turned on|not connected|not set up/i.test(body.error || "")) keepLocal();
        throw new Error(body.error || "That appointment didn't save.");
      }
      keepLocal();
      setDraft(null);
      await onChanged();
      setRows(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : "That appointment didn't save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-stone-900">Appointment types</h2>
          <p className="mt-1 text-xs text-stone-500">
            Set the price, the length, and how many people can book the same time. One person is a private lesson. More than one is a group.
          </p>
        </div>
        <button type="button" onClick={startNew} className="shrink-0 text-xs font-semibold text-[#014421]">
          Add
        </button>
      </div>

      <ul className="mt-3 space-y-2">
        {shown.map((type) => (
          <li key={type.slug} className="flex items-start justify-between gap-2 border-t border-stone-100 pt-2 first:border-0 first:pt-0">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-stone-900">
                {type.name}
                {!type.active ? <span className="ml-1 text-xs font-normal text-stone-400">Hidden</span> : null}
              </p>
              <p className="text-xs text-stone-500">
                {type.slug === "scholarship" ? "" : `${type.priceCents === 0 ? "No charge" : formatMoney(type.priceCents)} · `}
                {type.durationMinutes} min ·{" "}
                {type.capacity === 1 ? "Private" : `${type.capacity} in the group`}
                {type.listed ? "" : " · Link only"}
              </p>
              {type.description ? <p className="mt-1 text-xs leading-relaxed text-stone-600">{type.description}</p> : null}
            </div>
            <button type="button" onClick={() => startEdit(type)} className="text-xs font-semibold text-stone-700">
              Edit
            </button>
          </li>
        ))}
      </ul>

      {draft ? (
        <form onSubmit={save} className="mt-3 space-y-2 border-t border-stone-100 pt-3">
          <input
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            placeholder="Name, such as Thursday junior clinic"
            required
            className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
          />
          <textarea
            value={draft.description}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
            rows={8}
            placeholder="What this session is, optional"
            className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-3 gap-2">
            <label className="block text-xs font-semibold text-stone-600">
              Price $
              <input
                inputMode="decimal"
                value={draft.priceDollars}
                onChange={(event) => setDraft({ ...draft, priceDollars: event.target.value })}
                className="mt-1 w-full rounded-xl border border-stone-200 px-2 py-2 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-stone-600">
              Length
              <select
                value={draft.durationMinutes}
                onChange={(event) => setDraft({ ...draft, durationMinutes: Number(event.target.value) })}
                className="mt-1 w-full rounded-xl border border-stone-200 px-2 py-2 text-sm font-normal"
              >
                {LENGTHS.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} min
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-stone-600">
              Places
              <input
                type="number"
                min={1}
                max={40}
                value={draft.capacity}
                onChange={(event) => setDraft({ ...draft, capacity: Number(event.target.value) })}
                className="mt-1 w-full rounded-xl border border-stone-200 px-2 py-2 text-sm font-normal"
              />
            </label>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={draft.listed}
              onChange={(event) => setDraft({ ...draft, listed: event.target.checked })}
            />
            <span>Show it on the booking page</span>
          </label>
          {draft.slug ? (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={draft.active}
                onChange={(event) => setDraft({ ...draft, active: event.target.checked })}
              />
              <span>Open for booking</span>
            </label>
          ) : null}
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="rounded-xl bg-[#014421] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {busy ? "Saving…" : "Save appointment"}
            </button>
            <button type="button" onClick={() => setDraft(null)} className="rounded-xl px-3 py-2 text-xs font-semibold text-stone-600">
              Cancel
            </button>
          </div>
        </form>
      ) : null}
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
