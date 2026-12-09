"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { isCoachEmail } from "@/lib/coachEmails";
import { createClient } from "@/lib/supabase/client";
import { CoachCalendar } from "@/components/booking/CoachCalendar";
import { LessonFocus } from "@/components/booking/LessonFocus";
import { WaitingList, type WaitEntry } from "@/components/booking/WaitingList";
import { SectionNav, type SectionId } from "@/components/booking/SectionNav";
import { focusLabel } from "@/lib/booking/focus";
import { AppointmentTypes, STARTER_APPOINTMENTS } from "@/components/booking/AppointmentTypes";
import { CoachVouchers } from "@/components/booking/CoachVouchers";
import { LessonImport } from "@/components/booking/LessonImport";
import { formatWhen, minutesLabel, weekdayName } from "@/lib/booking/time";

type Agenda = {
  squareReady: boolean;
  settings: {
    timezone: string;
    slotMinutes: number;
    bufferMinutes: number;
    minNoticeMinutes: number;
    discountWithinDays: number;
    discountPercent: number;
    noshowFeeCents: number;
    location: string;
  } | null;
  hours: { weekday: number; startMinute: number; endMinute: number; active: boolean }[];
  blocks: { id: string; starts_at: string; ends_at: string; reason: string | null }[];
  bookings: {
    id: string;
    startsAt: string;
    endsAt: string;
    status: string;
    note: string | null;
    focus: string;
    repeat: string;
    socialHandle: string;
    payAtLesson: boolean;
    capacity: number;
    offerName: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    newsletter: boolean;
    feeStatus: string | null;
  }[];
  waitlist: WaitEntry[];
  credits: {
    id: string;
    code: string;
    remaining: number;
    recipientName: string;
    recipientEmail: string;
    offerName: string;
    expiresAt: string | null;
    note: string;
    source: string;
  }[];
  offers: { slug: string; name: string; durationMinutes: number }[];
  appointmentTypes: {
    slug: string;
    name: string;
    description: string;
    durationMinutes: number;
    priceCents: number;
    capacity: number;
    active: boolean;
    listed: boolean;
  }[];
  scholarship: {
    year: string;
    players: { name: string; email: string; used: number }[];
  };
  regulars: { name: string; lessons: number }[];
};

type Span = { startMinute: number; endMinute: number };
type DayHours = { weekday: number; active: boolean; mode: "split" | "full"; full: Span; morning: Span; afternoon: Span };

async function coachHeaders(json = false) {
  const { data } = await createClient().auth.getSession();
  const token = data.session?.access_token;
  const headers: Record<string, string> = {};
  if (json) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export default function CoachBookingsPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [agenda, setAgenda] = useState<Agenda | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notLive, setNotLive] = useState(false);
  const [hours, setHours] = useState<DayHours[]>([]);
  const [location, setLocation] = useState("Stonecutters Ridge Golf Club");
  const [buffer, setBuffer] = useState(15);
  const [notice, setNotice] = useState(120);
  const [discountDays, setDiscountDays] = useState(3);
  const [discountPercent, setDiscountPercent] = useState(20);
  const [noshowDollars, setNoshowDollars] = useState(50);
  const [saving, setSaving] = useState(false);
  const [noticeText, setNoticeText] = useState<string | null>(null);
  const [blockDate, setBlockDate] = useState("");
  const [blockStart, setBlockStart] = useState("08:00");
  const [blockEnd, setBlockEnd] = useState("17:00");
  const [blockReason, setBlockReason] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/bookings/admin", { headers: await coachHeaders() });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "The diary didn't load.");
    const next = body as Agenda;
    setAgenda(next);
    setHours(daysFromHours(next.hours));
    if (next.settings) {
      setLocation(next.settings.location);
      setBuffer(next.settings.bufferMinutes);
      setNotice(next.settings.minNoticeMinutes);
      setDiscountDays(next.settings.discountWithinDays);
      setDiscountPercent(next.settings.discountPercent);
      setNoshowDollars(Math.round(next.settings.noshowFeeCents / 100));
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user || !isCoachEmail(user.email)) {
      router.push("/login");
      return;
    }
    load().catch((err: Error) => {
      if (/not turned on|not connected|not set up/i.test(err.message)) setNotLive(true);
      else setError(err.message);
    });
  }, [user, loading, router, load]);

  async function saveHours() {
    setSaving(true);
    setNoticeText(null);
    try {
      const res = await fetch("/api/bookings/admin", {
        method: "PUT",
        headers: await coachHeaders(true),
        body: JSON.stringify({
          location,
          bufferMinutes: buffer,
          minNoticeMinutes: notice,
          discountWithinDays: discountDays,
          discountPercent,
          noshowFeeCents: Math.round(noshowDollars * 100),
          hours: hours.flatMap((day) =>
            day.mode === "full"
              ? [{ weekday: day.weekday, ...day.full, active: day.active }]
              : [
                  { weekday: day.weekday, ...day.morning, active: day.active },
                  { weekday: day.weekday, ...day.afternoon, active: day.active },
                ],
          ),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Those hours didn't save.");
      setNoticeText("Hours saved.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Those hours didn't save.");
    } finally {
      setSaving(false);
    }
  }

  async function addBlock(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const res = await fetch("/api/bookings/admin", {
      method: "POST",
      headers: await coachHeaders(true),
      body: JSON.stringify({
        date: blockDate,
        start: blockStart,
        end: blockEnd,
        reason: blockReason,
        timeZone: agenda?.settings?.timezone || "Australia/Sydney",
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || "That block didn't save.");
      return;
    }
    setBlockReason("");
    await load();
  }

  async function removeBlock(id: string) {
    await fetch("/api/bookings/admin", {
      method: "POST",
      headers: await coachHeaders(true),
      body: JSON.stringify({ action: "remove-block", blockId: id }),
    });
    await load();
  }

  async function markNoShow(id: string) {
    const fee = noshowDollars > 0 ? ` and email them the $${noshowDollars} fee` : "";
    if (!window.confirm(`Mark this as a no-show${fee}?`)) return;
    const res = await fetch("/api/bookings/admin", {
      method: "POST",
      headers: await coachHeaders(true),
      body: JSON.stringify({ action: "noshow", bookingId: id }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || "That no-show didn't save.");
      return;
    }
    await load();
  }

  async function removeWait(id: string) {
    const res = await fetch("/api/bookings/admin", {
      method: "POST",
      headers: await coachHeaders(true),
      body: JSON.stringify({ action: "remove-wait", bookingId: id }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || "That person stayed on the list.");
      return;
    }
    await load();
  }

  async function cancelBooking(id: string) {
    if (!window.confirm("Cancel this lesson? A card payment is refunded by you in Square.")) return;
    const res = await fetch(`/api/bookings/admin/bookings/${id}/cancel`, {
      method: "POST",
      headers: await coachHeaders(),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || "That cancel didn't go through.");
      return;
    }
    await load();
  }

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-md flex-col bg-stone-50">
      <header className="px-4 pt-4">
        <Link href="/dashboard/coach" className="inline-flex items-center gap-1.5 py-1.5 text-sm font-semibold text-stone-600">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Player reports
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-stone-900">Diary</h1>
        <p className="mt-0.5 text-sm text-stone-500">Your calendar. Students cannot book until you turn this on.</p>
      </header>

      <div className="space-y-4 px-4 pb-32 pt-4">
        {error ? <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p> : null}
        {!agenda && !error && !notLive ? (
          <p className="flex items-center gap-2 text-sm text-stone-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading the diary…
          </p>
        ) : null}

        {notLive ? (
          <section className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm text-stone-600">
            Not live yet. The day, week, and month views are here. Lessons show up after the booking database is turned on.
          </section>
        ) : null}

        {agenda && !agenda.squareReady ? (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <p className="font-semibold">Square is not connected yet</p>
            <p className="mt-1">
              Add <code>SQUARE_ACCESS_TOKEN</code>, <code>SQUARE_APPLICATION_ID</code>, <code>SQUARE_LOCATION_ID</code>, and <code>SQUARE_ENV</code> on the server. The application id lets a client link a card for the no-show fee. The lesson is still paid at the lesson.
              For the payment to confirm if someone closes the tab, also add <code>SQUARE_WEBHOOK_SIGNATURE_KEY</code> and{" "}
              <code>SQUARE_WEBHOOK_URL</code> for <code>/api/bookings/square/webhook</code>. Set <code>NEXT_PUBLIC_SITE_URL</code> to this app&apos;s address so Square sends people back to the right page.
            </p>
          </section>
        ) : null}

        <DiaryNav />

        {agenda ? (
          <a href="/book" className="block rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm font-semibold text-[#014421]">
            Open the public booking page
          </a>
        ) : null}

        <div id="diary-lessons" className="scroll-mt-4">
          <CoachCalendar
            bookings={agenda?.bookings ?? []}
            blocks={agenda?.blocks ?? []}
            timeZone={agenda?.settings?.timezone}
            onCancel={(id) => void cancelBooking(id)}
            onNoShow={(id) => void markNoShow(id)}
            onRemoveBlock={(id) => void removeBlock(id)}
          />
        </div>

        <section className="rounded-2xl border border-stone-200 bg-white px-4 py-3">
          <h2 className="text-sm font-bold text-stone-900">Most lessons</h2>
          <p className="mt-1 text-xs leading-relaxed text-stone-500">
            Everyone brought across from the previous diary, plus lessons booked here.
          </p>
          <ul className="mt-3 space-y-1 text-sm text-stone-700">
            {(agenda?.regulars ?? []).length === 0 ? <li className="text-stone-500">None yet.</li> : null}
            {(agenda?.regulars ?? []).map((row, index) => (
              <li key={`${row.name}-${index}`} className="flex items-baseline justify-between gap-3">
                <span className="font-semibold">{row.name}</span>
                <span className="shrink-0 text-stone-600">{row.lessons}</span>
              </li>
            ))}
          </ul>
        </section>

        <LessonImport lessons={agenda?.offers ?? []} onChanged={load} onError={setError} />

        <section id="diary-scholarship" className="scroll-mt-4 rounded-2xl border border-stone-200 bg-white px-4 py-3">
          <h2 className="text-sm font-bold text-stone-900">Scholarship lessons</h2>
          <p className="mt-1 text-xs leading-relaxed text-stone-500">
            For the club reimbursement. Each lesson is counted for {agenda?.scholarship.year || "the year from 1 September"}.
          </p>
          <ul className="mt-3 space-y-1 text-sm text-stone-700">
            {(agenda?.scholarship.players ?? []).length === 0 ? <li className="text-stone-500">None used this year.</li> : null}
            {(agenda?.scholarship.players ?? []).map((row) => (
              <li key={`${row.email}-${row.name}`} className="flex items-baseline justify-between gap-3">
                <span className="font-semibold">{row.name}</span>
                <span className="shrink-0 text-stone-600">{row.used}</span>
              </li>
            ))}
          </ul>
          <Link
            href="/book/scholarship"
            className="mt-3 inline-flex min-h-11 items-center justify-center rounded-full bg-[#e57025] px-4 text-sm font-semibold text-[#1a140f]"
          >
            Book a scholarship lesson
          </Link>
        </section>

        <GroupSessions bookings={agenda?.bookings ?? []} />

        <LessonFocus bookings={agenda?.bookings ?? []} />

        <WaitingList entries={agenda?.waitlist ?? []} onRemove={(id) => void removeWait(id)} />

        <section className="rounded-2xl border border-stone-200 bg-white px-4 py-3">
          <h2 className="text-sm font-bold text-stone-900">Block a stretch</h2>
          <form onSubmit={addBlock} className="mt-3 space-y-2">
            <input type="date" required value={blockDate} onChange={(e) => setBlockDate(e.target.value)} className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm" />
            <div className="grid grid-cols-2 gap-2">
              <input type="time" step={1800} value={blockStart} onChange={(e) => setBlockStart(e.target.value)} className="rounded-xl border border-stone-200 px-3 py-2 text-sm" />
              <input type="time" step={1800} value={blockEnd} onChange={(e) => setBlockEnd(e.target.value)} className="rounded-xl border border-stone-200 px-3 py-2 text-sm" />
            </div>
            <input value={blockReason} onChange={(e) => setBlockReason(e.target.value)} placeholder="Reason, optional" className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm" />
            <button type="submit" className="rounded-xl bg-[#014421] px-3 py-2 text-xs font-semibold text-white">
              Block it
            </button>
          </form>
          <ul className="mt-3 space-y-2">
            {(agenda?.blocks ?? []).map((block) => (
              <li key={block.id} className="flex items-start justify-between gap-2 text-xs text-stone-600">
                <span>
                  {formatWhen(new Date(block.starts_at))} – {formatWhen(new Date(block.ends_at))}
                  {block.reason ? ` · ${block.reason}` : ""}
                </span>
                <button type="button" onClick={() => void removeBlock(block.id)} className="font-semibold text-stone-800">
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white px-4 py-3">
          <h2 className="text-sm font-bold text-stone-900">Hours</h2>
          <p className="mt-1 text-xs leading-relaxed text-stone-500">
            Sydney time. Morning and afternoon is the split day, when you go home and come back. Full day is one block. Times follow that block’s start, so a 6:30 morning with an hour lesson offers 6:30, 7:30 and 8:30.
          </p>
          <label className="mt-3 block text-xs font-semibold text-stone-600">
            Where the lesson is
            <input value={location} onChange={(e) => setLocation(e.target.value)} className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-normal text-stone-900" />
          </label>
          <p className="mt-3 text-xs leading-relaxed text-stone-500">
            Tomorrow’s open individual lessons are 10% off until 6 pm, then 20% off. An email goes to anyone on the newsletter, and that 20% stays on through the lesson day. Group lessons stay at full price.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="text-xs font-semibold text-stone-600">
              Gap after a lesson
              <select value={buffer} onChange={(e) => setBuffer(Number(e.target.value))} className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-normal">
                {[0, 15, 30, 45, 60].map((value) => (
                  <option key={value} value={value}>
                    {value} min
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-stone-600">
              No-show fee
              <input
                type="number"
                min={0}
                max={500}
                value={noshowDollars}
                onChange={(e) => setNoshowDollars(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-normal"
              />
            </label>
            <label className="text-xs font-semibold text-stone-600">
              Soonest booking
              <select value={notice} onChange={(e) => setNotice(Number(e.target.value))} className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-normal">
                <option value={0}>No notice</option>
                <option value={60}>1 hour</option>
                <option value={120}>2 hours</option>
                <option value={240}>4 hours</option>
                <option value={1440}>1 day</option>
              </select>
            </label>
          </div>
          <div className="mt-3 space-y-2">
            {hours.map((day) => (
              <div key={day.weekday} className="rounded-xl border border-stone-100 px-2 py-2">
                <div className="flex items-center gap-2">
                  <label className="flex shrink-0 items-center gap-2 text-xs font-semibold text-stone-800">
                    <input
                      type="checkbox"
                      checked={day.active}
                      onChange={(e) => updateDay(setHours, day.weekday, { active: e.target.checked })}
                    />
                    {weekdayName(day.weekday).slice(0, 3)}
                  </label>
                  <select
                    value={day.mode}
                    disabled={!day.active}
                    onChange={(e) => updateDay(setHours, day.weekday, { mode: e.target.value === "split" ? "split" : "full" })}
                    className="min-w-0 flex-1 rounded-lg border border-stone-200 px-2 py-1 text-xs font-normal disabled:opacity-40"
                  >
                    <option value="split">Morning and afternoon</option>
                    <option value="full">Full day</option>
                  </select>
                </div>
                {day.mode === "full" ? (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <TimeField
                      value={day.full.startMinute}
                      disabled={!day.active}
                      onChange={(startMinute) => updateDay(setHours, day.weekday, { full: { ...day.full, startMinute } })}
                    />
                    <TimeField
                      value={day.full.endMinute}
                      disabled={!day.active}
                      onChange={(endMinute) => updateDay(setHours, day.weekday, { full: { ...day.full, endMinute } })}
                    />
                  </div>
                ) : (
                  <div className="mt-2 space-y-2">
                    <BlockTimes
                      label="Morning"
                      span={day.morning}
                      disabled={!day.active}
                      onChange={(morning) => updateDay(setHours, day.weekday, { morning })}
                    />
                    <BlockTimes
                      label="Afternoon"
                      span={day.afternoon}
                      disabled={!day.active}
                      onChange={(afternoon) => updateDay(setHours, day.weekday, { afternoon })}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
          <button type="button" onClick={() => void saveHours()} disabled={saving} className="mt-3 rounded-xl bg-[#014421] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">
            {saving ? "Saving…" : "Save hours"}
          </button>
          {noticeText ? <p className="mt-2 text-xs text-[#014421]">{noticeText}</p> : null}
        </section>

        <AppointmentTypes
          types={agenda?.appointmentTypes ?? STARTER_APPOINTMENTS}
          onChanged={load}
          onError={setError}
        />

        <div id="diary-vouchers" className="scroll-mt-4">
          <CoachVouchers
            credits={agenda?.credits ?? []}
            lessons={agenda?.offers ?? []}
            onChanged={load}
            onError={setError}
          />
        </div>
      </div>
    </div>
  );
}

function clockToMinutes(value: string) {
  const [hour, minute] = value.split(":").map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return 0;
  return hour * 60 + minute;
}

function splitFromFull(full: Span): { morning: Span; afternoon: Span } {
  const morningEnd = Math.min(full.endMinute, 12 * 60);
  const morning =
    morningEnd - full.startMinute >= 60
      ? { startMinute: full.startMinute, endMinute: morningEnd }
      : { startMinute: full.startMinute, endMinute: Math.min(full.endMinute, full.startMinute + 3 * 60) };
  const startMinute = Math.max(15 * 60, morning.endMinute + 60);
  const endMinute = Math.max(full.endMinute, startMinute + 4 * 60);
  return { morning, afternoon: { startMinute, endMinute: Math.min(21 * 60, endMinute) } };
}

function daysFromHours(rows: { weekday: number; startMinute: number; endMinute: number; active: boolean }[]) {
  return [0, 1, 2, 3, 4, 5, 6].map((weekday) => {
    const blocks = rows
      .filter((row) => row.weekday === weekday)
      .sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute);
    const fullSpan = { startMinute: 8 * 60, endMinute: 17 * 60 };
    if (blocks.length >= 2) {
      const morning = { startMinute: blocks[0].startMinute, endMinute: blocks[0].endMinute };
      const afternoon = { startMinute: blocks[1].startMinute, endMinute: blocks[1].endMinute };
      return {
        weekday,
        active: blocks.some((block) => block.active),
        mode: "split" as const,
        full: { startMinute: morning.startMinute, endMinute: afternoon.endMinute },
        morning,
        afternoon,
      };
    }
    const only = blocks[0];
    const full = only ? { startMinute: only.startMinute, endMinute: only.endMinute } : fullSpan;
    return { weekday, active: only?.active ?? false, mode: "full" as const, full, ...splitFromFull(full) };
  });
}

function updateDay(
  setHours: (value: DayHours[] | ((current: DayHours[]) => DayHours[])) => void,
  weekday: number,
  patch: Partial<DayHours>,
) {
  setHours((current) => current.map((day) => (day.weekday === weekday ? { ...day, ...patch } : day)));
}

function DiaryNav() {
  const [current, setCurrent] = useState<SectionId>("lessons");
  useEffect(() => {
    const sync = () => {
      if (window.location.hash === "#diary-groups") setCurrent("group");
      else if (window.location.hash === "#diary-vouchers") setCurrent("voucher");
      else setCurrent("lessons");
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  return <SectionNav mode="coach" current={current} />;
}

function GroupSessions({
  bookings,
}: {
  bookings: {
    id: string;
    startsAt: string;
    status: string;
    focus: string;
    capacity: number;
    offerName: string;
    customerName: string;
  }[];
}) {
  const now = Date.now();
  const groups = bookings.filter(
    (booking) => booking.capacity > 1 && (booking.status === "confirmed" || booking.status === "held") && new Date(booking.startsAt).getTime() >= now,
  );
  return (
    <section id="diary-groups" className="scroll-mt-4 rounded-2xl border border-stone-200 bg-white px-4 py-3">
      <h2 className="text-sm font-bold text-stone-900">Group</h2>
      {groups.length === 0 ? (
        <p className="mt-2 text-sm text-stone-500">No group session booked.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {groups.map((booking) => (
            <li key={booking.id} className="text-sm text-stone-700">
              <span className="font-semibold text-stone-900">{formatWhen(new Date(booking.startsAt))}</span>
              {` · ${booking.offerName}`}
              {booking.customerName ? ` · ${booking.customerName}` : ""}
              {booking.focus ? ` · ${focusLabel(booking.focus)}` : ""}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TimeField({ value, disabled, onChange }: { value: number; disabled?: boolean; onChange: (minutes: number) => void }) {
  return (
    <input
      type="time"
      step={1800}
      disabled={disabled}
      value={minutesLabel(value)}
      onChange={(event) => onChange(clockToMinutes(event.target.value))}
      className="rounded-lg border border-stone-200 px-1 py-1 text-xs disabled:opacity-40"
    />
  );
}

function BlockTimes({
  label,
  span,
  disabled,
  onChange,
}: {
  label: string;
  span: Span;
  disabled?: boolean;
  onChange: (span: Span) => void;
}) {
  return (
    <div>
      <p className="text-[11px] font-semibold text-stone-500">{label}</p>
      <div className="mt-1 grid grid-cols-2 gap-2">
        <TimeField value={span.startMinute} disabled={disabled} onChange={(startMinute) => onChange({ ...span, startMinute })} />
        <TimeField value={span.endMinute} disabled={disabled} onChange={(endMinute) => onChange({ ...span, endMinute })} />
      </div>
    </div>
  );
}
