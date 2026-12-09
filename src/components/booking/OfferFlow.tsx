"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CardLink } from "@/components/booking/CardLink";
import { BookButton, BookShell, bookFieldClass } from "@/components/booking/BookShell";
import { LESSON_FOCUSES, cleanHandle } from "@/lib/booking/focus";
import { loadSavedDetails, storeSavedDetails } from "@/lib/booking/savedDetails";
import { formatMoney } from "@/lib/booking/time";

type Offer = {
  slug: string;
  name: string;
  description: string;
  kind: string;
  credits: number;
  durationMinutes: number | null;
  priceCents: number;
  currency: string;
};

function lessonLede(offer: Offer, location: string) {
  const length = offer.durationMinutes ? `${offer.durationMinutes} minutes` : "";
  if (offer.slug === "scholarship") return [length, location].filter(Boolean).join(" · ");
  return [formatMoney(offer.priceCents, offer.currency), length, location].filter(Boolean).join(" · ");
}

type Slot = { start: string; label: string; priceCents: number; listPriceCents: number; full?: boolean };

type SlotDay = {
  date: string;
  label: string;
  closed: boolean;
  discounted: boolean;
  slots: Slot[];
};

export function OfferFlow({ slug }: { slug: string }) {
  const params = useSearchParams();
  const [offer, setOffer] = useState<Offer | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    fetch("/api/bookings/offers")
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "The lesson list didn't load.");
        return body.offers as Offer[];
      })
      .then((offers) => {
        if (cancel) return;
        const found = offers.find((item) => item.slug === slug) ?? null;
        setOffer(found);
        setMissing(!found);
      })
      .catch((err: Error) => {
        if (!cancel) setError(err.message);
      });
    return () => {
      cancel = true;
    };
  }, [slug]);

  if (error) {
    return (
      <BookShell title="Book a lesson" backHref="/book">
        <p className="rounded-2xl bg-white p-4 text-sm text-[#9a3412]">{error}</p>
      </BookShell>
    );
  }
  if (missing) {
    return (
      <BookShell title="That lesson is not listed" backHref="/book">
        <p className="text-[#5d6b64]">Go back and pick one from the list.</p>
      </BookShell>
    );
  }
  if (!offer) {
    return (
      <BookShell title="Book a lesson" backHref="/book">
        <p className="text-[#5d6b64]">Loading…</p>
      </BookShell>
    );
  }
  if (offer.kind === "appointment") {
    return <Scheduler offer={offer} initialCode={params.get("code") || ""} />;
  }
  return <PackForm offer={offer} />;
}

function Scheduler({ offer, initialCode }: { offer: Offer; initialCode: string }) {
  const router = useRouter();
  const [days, setDays] = useState<SlotDay[] | null>(null);
  const [location, setLocation] = useState("Stonecutters Ridge Golf Club");
  const [noshowFeeCents, setNoshowFeeCents] = useState(5000);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [date, setDate] = useState<string | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [focus, setFocus] = useState("");
  const [capacity, setCapacity] = useState(1);
  const [votes, setVotes] = useState<{ id: string; label: string; count: number }[]>([]);
  const [leader, setLeader] = useState("");
  const [code, setCode] = useState(initialCode);
  const [newsletter, setNewsletter] = useState(false);
  const [regular, setRegular] = useState(false);
  const [repeat, setRepeat] = useState<"weekly" | "fortnight">("weekly");
  const [social, setSocial] = useState(false);
  const [socialHandle, setSocialHandle] = useState("");
  const [remember, setRemember] = useState(false);
  const [policy, setPolicy] = useState(false);
  const [cardLinked, setCardLinked] = useState(true);
  const [cardRequired, setCardRequired] = useState(false);
  const [joined, setJoined] = useState(false);

  useEffect(() => {
    const saved = loadSavedDetails();
    if (!saved) return;
    setName(saved.name);
    setEmail(saved.email);
    setPhone(saved.phone);
    setRemember(true);
  }, []);

  useEffect(() => {
    let cancel = false;
    fetch(`/api/bookings/slots?offer=${encodeURIComponent(offer.slug)}&days=21`)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "The times didn't load.");
        return body as {
          days: SlotDay[];
          location?: string;
          noshowFeeCents?: number;
          discountPercent?: number;
          capacity?: number;
        };
      })
      .then((body) => {
        if (cancel) return;
        setDays(body.days);
        if (typeof body.capacity === "number") setCapacity(body.capacity);
        if (body.location) setLocation(body.location);
        if (typeof body.noshowFeeCents === "number") setNoshowFeeCents(body.noshowFeeCents);
        if (typeof body.discountPercent === "number") setDiscountPercent(body.discountPercent);
        const first = body.days.find((day) => day.slots.length > 0);
        setDate(first?.date ?? body.days[0]?.date ?? null);
      })
      .catch((err: Error) => {
        if (!cancel) setLoadError(err.message);
      });
    return () => {
      cancel = true;
    };
  }, [offer.slug]);

  useEffect(() => {
    if (!start || capacity < 2) {
      setVotes([]);
      setLeader("");
      return;
    }
    let cancel = false;
    fetch(`/api/bookings/votes?offer=${encodeURIComponent(offer.slug)}&start=${encodeURIComponent(start)}`)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) return null;
        return body as { votes?: { id: string; label: string; count: number }[]; leader?: string };
      })
      .then((body) => {
        if (cancel || !body) return;
        setVotes(body.votes ?? []);
        setLeader(body.leader ?? "");
      })
      .catch(() => {
        if (!cancel) {
          setVotes([]);
          setLeader("");
        }
      });
    return () => {
      cancel = true;
    };
  }, [start, capacity, offer.slug]);

  const selectedDay = useMemo(() => days?.find((day) => day.date === date) ?? null, [days, date]);
  const selectedSlot = selectedDay?.slots.find((slot) => slot.start === start) ?? null;
  const selectedLabel = selectedSlot?.label;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!start) {
      setFormError("Pick a time first.");
      return;
    }
    if (!focus) {
      setFormError(capacity > 1 ? "Choose the focus of the session." : "Choose the focus of the lesson.");
      return;
    }
    if (!selectedSlot?.full && !policy) {
      setFormError("Tick that you accept the fee for cancelling inside 24 hours.");
      return;
    }
    if (!selectedSlot?.full && cardRequired && !cardLinked) {
      setFormError("Link a card for the no-show fee. It is not charged today.");
      return;
    }
    if (social && !selectedSlot?.full && !cleanHandle(socialHandle)) {
      setFormError("Add the Instagram or handle so the post can tag you.");
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      if (selectedSlot?.full) {
        const waiting = await fetch("/api/bookings/waitlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ offerSlug: offer.slug, start, name, email, phone, focus, note }),
        });
        const waitingBody = await waiting.json().catch(() => ({}));
        if (!waiting.ok) throw new Error(waitingBody.error || "That didn't join the waiting list.");
        storeSavedDetails({ name, email, phone }, remember);
        setJoined(true);
        setBusy(false);
        return;
      }
      const res = await fetch("/api/bookings/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          offerSlug: offer.slug,
          start,
          name,
          email,
          phone,
          note,
          focus,
          repeat: regular && !selectedSlot?.full ? repeat : "",
          social,
          socialHandle,
          creditCode: code,
          newsletter,
          policyAccepted: policy,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "That time didn't save.");
      storeSavedDetails({ name, email, phone }, remember);
      if (body.mode === "pay" && body.checkoutUrl) {
        window.location.href = body.checkoutUrl;
        return;
      }
      router.push(`/book/confirmed?order=${body.orderId}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "That time didn't save.");
      setBusy(false);
    }
  }

  return (
    <BookShell
      title={offer.name}
      lede={lessonLede(offer, location)}
      backHref="/book"
    >
      <p className="max-w-xl text-base leading-relaxed text-[#5d6b64]">{offer.description}</p>
      {loadError ? <p className="mt-4 rounded-2xl bg-white p-4 text-sm text-[#9a3412]">{loadError}</p> : null}
      {!days && !loadError ? <p className="mt-6 text-[#5d6b64]">Loading times…</p> : null}
      {days ? (
        <>
          <div className="mt-6 flex gap-2 overflow-x-auto pb-2">
            {days.map((day) => {
              const on = day.date === date;
              const sale = day.slots.find((slot) => !slot.full && slot.priceCents < slot.listPriceCents);
              const off = sale ? Math.round(((sale.listPriceCents - sale.priceCents) / sale.listPriceCents) * 100) : 0;
              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => {
                    setDate(day.date);
                    setStart(null);
                    setJoined(false);
                  }}
                  className={`shrink-0 rounded-2xl px-3 py-2 text-left text-sm ${
                    on ? "bg-[#121816] text-white" : "border border-black/10 bg-white"
                  }`}
                >
                  <span className="block font-semibold">{day.label}</span>
                  <span className={`block text-xs ${on ? "text-white/70" : "text-[#5d6b64]"}`}>
                    {day.closed
                      ? "Closed"
                      : day.discounted
                        ? `${off}% off`
                        : day.slots.some((slot) => !slot.full)
                          ? `${day.slots.filter((slot) => !slot.full).length} times`
                          : "Full"}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {selectedDay?.slots.map((slot) => {
              const on = slot.start === start;
              return (
                <button
                  key={slot.start}
                  type="button"
                  onClick={() => {
                    setStart(slot.start);
                    setJoined(false);
                  }}
                  className={`rounded-xl px-2 py-2.5 text-sm font-semibold ${
                    on ? "bg-[#e57025] text-[#1a140f]" : slot.full ? "border border-black/10 bg-stone-100 text-stone-500" : "border border-black/10 bg-white"
                  }`}
                >
                  <span className="block">{slot.label}</span>
                  {slot.full ? <span className="block text-xs font-medium">Full</span> : null}
                  {!slot.full && slot.priceCents < slot.listPriceCents ? (
                    <span className="block text-xs font-medium">
                      {formatMoney(slot.priceCents, offer.currency)}
                      <span className="ml-1 line-through opacity-70">{formatMoney(slot.listPriceCents, offer.currency)}</span>
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          {selectedDay && !selectedDay.slots.length ? (
            <p className="mt-4 text-sm text-[#5d6b64]">
              {selectedDay.closed ? "Closed this day." : "Nothing left this day. Try another."}
            </p>
          ) : null}
        </>
      ) : null}

      <form onSubmit={submit} className="mt-8 space-y-3 rounded-2xl border border-black/10 bg-white p-4">
        <h2 className="text-lg font-semibold">
          {selectedSlot?.full ? `Waiting list · ${selectedLabel}` : selectedLabel ? `Your details · ${selectedLabel}` : "Your details"}
        </h2>
        <label className="block text-sm">
          Name
          <input className={bookFieldClass} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
        </label>
        <label className="block text-sm">
          Email
          <input className={bookFieldClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
        <label className="block text-sm">
          Mobile
          <input className={bookFieldClass} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
        </label>
        <label className="block text-sm">
          {capacity > 1 ? "Focus of the session" : "Focus of the lesson"}
          {capacity > 1 ? (
            <span className="mt-1 block text-xs font-normal leading-relaxed text-[#5d6b64]">
              Each person booked on this time chooses one. The focus with the most votes is the one for the session.
              {leader ? ` ${leader}` : ""}
            </span>
          ) : (
            <span className="mt-1 block text-xs font-normal text-[#5d6b64]">Blake plans the lesson around this.</span>
          )}
          <select className={bookFieldClass} value={focus} onChange={(event) => setFocus(event.target.value)}>
            <option value="">Choose a focus</option>
            {LESSON_FOCUSES.map(([id, label]) => {
              const count = votes.find((vote) => vote.id === id)?.count ?? 0;
              return (
                <option key={id} value={id}>
                  {label}
                  {capacity > 1 && count > 0 ? ` · ${count}` : ""}
                </option>
              );
            })}
          </select>
        </label>
        <label className="block text-sm">
          The issue
          <textarea
            className={bookFieldClass}
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="The miss, the feel, or the problem to sort out"
          />
        </label>
        {start && !selectedSlot?.full ? (
          <div className="space-y-2">
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={regular}
                onChange={(event) => setRegular(event.target.checked)}
              />
              <span>Regular appointment. Keep this time.</span>
            </label>
            {regular ? (
              <>
                <label className="block text-sm">
                  How often
                  <select
                    className={bookFieldClass}
                    value={repeat}
                    onChange={(event) => setRepeat(event.target.value === "fortnight" ? "fortnight" : "weekly")}
                  >
                    <option value="weekly">Every week</option>
                    <option value="fortnight">Every fortnight</option>
                  </select>
                </label>
                <p className="text-xs text-[#5d6b64]">
                  The first lesson is paid at the lesson. The same time is held for the next 8 weeks where the calendar is open and the time is free.
                </p>
              </>
            ) : null}
          </div>
        ) : null}
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={social} onChange={(event) => setSocial(event.target.checked)} />
          <span>Blake Dowd Golf can use my lesson video on social media.</span>
        </label>
        {social ? (
          <label className="block text-sm">
            Instagram or handle
            <input
              className={bookFieldClass}
              value={socialHandle}
              onChange={(event) => setSocialHandle(event.target.value)}
              placeholder="@yourname"
              autoCapitalize="off"
              autoCorrect="off"
            />
            <span className="mt-1 block text-xs text-[#5d6b64]">So the post can tag you.</span>
          </label>
        ) : null}
        <label className="block text-sm">
          Pack or voucher code
          <input className={bookFieldClass} value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" placeholder="Leave blank to pay at the lesson" />
        </label>
        {start && !selectedSlot?.full ? (
          <CardLink name={name} email={email} phone={phone} onLinked={setCardLinked} onRequired={setCardRequired} />
        ) : null}
        {start && !selectedSlot?.full ? (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={policy} onChange={(event) => setPolicy(event.target.checked)} />
            <span>
              I accept that cancelling inside 24 hours, or missing the lesson, is a {formatMoney(noshowFeeCents, offer.currency)} fee.
            </span>
          </label>
        ) : null}
        <DetailChoices
          newsletter={newsletter}
          remember={remember}
          onNewsletter={setNewsletter}
          onRemember={setRemember}
        />
        {formError ? <p className="text-sm text-[#9a3412]">{formError}</p> : null}
        <BookButton type="submit" disabled={busy || !start || joined}>
          {joined ? "On the waiting list" : busy ? "Saving…" : selectedSlot?.full ? "Join the waiting list" : "Book this time"}
        </BookButton>
        <p className="text-xs text-[#5d6b64]">
          {joined
            ? "You're on the waiting list. If that time opens, you'll get an email. It is not held for you."
            : selectedSlot?.full
              ? "This time is full. Joining the list does not hold it. If it opens, the first person waiting gets an email."
              : `The time is booked straight away. Pay at the lesson. Cash is fine. A linked card is only charged for the no-show fee.${
                  discountPercent > 0
                    ? " Tomorrow's open times are 10% off until 6 pm, then 20% off. That 20% stays on through the lesson day."
                    : ""
                }`}
        </p>
      </form>
    </BookShell>
  );
}

function PackForm({ offer }: { offer: Offer }) {
  const router = useRouter();
  const voucher = offer.kind === "voucher";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [recipientNote, setRecipientNote] = useState("");
  const [newsletter, setNewsletter] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const saved = loadSavedDetails();
    if (!saved) return;
    setName(saved.name);
    setEmail(saved.email);
    setPhone(saved.phone);
    setRemember(true);
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/bookings/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          offerSlug: offer.slug,
          name,
          email,
          phone,
          recipientName,
          recipientEmail,
          recipientNote,
          newsletter,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "The payment didn't start.");
      storeSavedDetails({ name, email, phone }, remember);
      if (body.checkoutUrl) {
        window.location.href = body.checkoutUrl;
        return;
      }
      router.push(`/book/confirmed?order=${body.orderId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The payment didn't start.");
      setBusy(false);
    }
  }

  return (
    <BookShell
      title={offer.name}
      lede={`${formatMoney(offer.priceCents, offer.currency)} · ${offer.credits} ${offer.credits === 1 ? "lesson" : "lessons"}`}
      backHref="/book"
    >
      <p className="max-w-xl text-base leading-relaxed text-[#5d6b64]">{offer.description}</p>
      <form onSubmit={submit} className="mt-6 space-y-3 rounded-2xl border border-black/10 bg-white p-4">
        <h2 className="text-lg font-semibold">{voucher ? "Your details" : "Who the pack is for"}</h2>
        <label className="block text-sm">
          Name
          <input className={bookFieldClass} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
        </label>
        <label className="block text-sm">
          Email
          <input className={bookFieldClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
        <label className="block text-sm">
          Mobile
          <input className={bookFieldClass} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
        </label>
        {voucher ? (
          <>
            <h2 className="pt-2 text-lg font-semibold">Who it is for</h2>
            <p className="text-sm text-[#5d6b64]">They get the code by email, and you get a copy. Put their name on it.</p>
            <label className="block text-sm">
              Their name
              <input className={bookFieldClass} value={recipientName} onChange={(e) => setRecipientName(e.target.value)} required />
            </label>
            <label className="block text-sm">
              Their email
              <input className={bookFieldClass} type="email" value={recipientEmail} onChange={(e) => setRecipientEmail(e.target.value)} required />
            </label>
            <label className="block text-sm">
              A note for them, optional
              <textarea className={bookFieldClass} rows={2} maxLength={240} value={recipientNote} onChange={(e) => setRecipientNote(e.target.value)} />
            </label>
          </>
        ) : (
          <p className="text-sm text-[#5d6b64]">After payment you get a code. Use it each time you book one of the lessons.</p>
        )}
        <DetailChoices
          newsletter={newsletter}
          remember={remember}
          onNewsletter={setNewsletter}
          onRemember={setRemember}
        />
        {error ? <p className="text-sm text-[#9a3412]">{error}</p> : null}
        <BookButton type="submit" disabled={busy}>
          {busy ? "Opening Square…" : `Pay ${formatMoney(offer.priceCents, offer.currency)}`}
        </BookButton>
      </form>
    </BookShell>
  );
}

function DetailChoices({
  newsletter,
  remember,
  onNewsletter,
  onRemember,
}: {
  newsletter: boolean;
  remember: boolean;
  onNewsletter: (value: boolean) => void;
  onRemember: (value: boolean) => void;
}) {
  return (
    <div className="space-y-2 pt-1">
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={newsletter} onChange={(event) => onNewsletter(event.target.checked)} />
        <span>
          Sign up to the newsletter for app updates, news, and exclusive offers on lessons.{" "}
          <a href="/newsletter" className="underline" onClick={(event) => event.stopPropagation()}>
            The newsletter page
          </a>
        </span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={remember} onChange={(event) => onRemember(event.target.checked)} />
        <span>Save my name, email and mobile on this device so the next booking is faster.</span>
      </label>
    </div>
  );
}
