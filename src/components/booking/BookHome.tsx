"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BookShell } from "@/components/booking/BookShell";
import { SectionNav, type SectionId } from "@/components/booking/SectionNav";
import { formatMoney, nextClinicStart } from "@/lib/booking/time";

type Offer = {
  slug: string;
  name: string;
  description: string;
  kind: string;
  listGroup: string;
  credits: number;
  durationMinutes: number | null;
  priceCents: number;
  currency: string;
  capacity: number;
};

function isClinic(offer: Offer) {
  return /clinic/i.test(offer.name) || /clinic/i.test(offer.slug);
}

export function BookHome() {
  const params = useSearchParams();
  const requested = params.get("tab");
  const tab: SectionId = requested === "clinic" || requested === "group" || requested === "voucher" ? requested : "lessons";
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    fetch("/api/bookings/offers")
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "The lesson list didn't load.");
        return body.offers as Offer[];
      })
      .then((rows) => {
        if (!cancel) setOffers(rows);
      })
      .catch((err: Error) => {
        if (!cancel) setError(err.message);
      });
    return () => {
      cancel = true;
    };
  }, []);

  const listed = (offers ?? []).filter((offer) => offer.listGroup === "lesson");
  const lessons = listed.filter((offer) => !isClinic(offer) && !(offer.kind === "appointment" && offer.capacity > 1));
  const clinics = listed.filter((offer) => isClinic(offer) && offer.slug !== "junior-clinic");
  const groups = listed.filter((offer) => offer.kind === "appointment" && offer.capacity > 1 && !isClinic(offer));
  const vouchers = (offers ?? []).filter((offer) => offer.listGroup === "voucher");
  const clinicWhen = nextClinicStart();

  return (
    <BookShell title="Book a lesson" lede="Pick a lesson, the clinic, a group, or a gift voucher.">
      <SectionNav mode="public" current={tab} />
      {error ? <p className="mt-6 rounded-2xl bg-white p-4 text-sm text-[#9a3412]">{error}</p> : null}
      {!offers && !error ? <p className="mt-6 text-[#5d6b64]">Loading lessons…</p> : null}
      {offers && tab === "lessons" ? (
        <div className="mt-6 space-y-10">
          <OfferGrid
            title="Lessons"
            offers={lessons}
            action={(offer) => (offer.slug === "on-course" ? "Contact Blake to book" : offer.kind === "appointment" ? "Book" : "Buy the pack")}
          />
        </div>
      ) : null}
      {offers && tab === "clinic" ? (
        <div className="mt-6 space-y-6">
          <article className="rounded-2xl border border-black/10 bg-white p-4">
            <h2 className="text-lg font-semibold">Junior clinic</h2>
            <p className="mt-1 text-sm font-semibold text-[#014421]">{clinicWhen.label}</p>
            <p className="mt-2 text-sm leading-relaxed text-[#7c2d12]">
              Juniors have to be a member of Stonecutters Ridge Golf Club to join.
            </p>
            <p className="mt-2 text-sm leading-relaxed text-[#5d6b64]">Thursday at Stonecutters Ridge, 4–5 pm.</p>
            <Link
              href="/book/junior-clinic"
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-[#e57025] px-4 text-sm font-semibold text-[#1a140f]"
            >
              Book the junior clinic
            </Link>
          </article>
          <OfferGrid title="Book a clinic" offers={clinics} action={() => "Book"} />
        </div>
      ) : null}
      {offers && tab === "group" ? (
        <div className="mt-6">
          {groups.length ? (
            <OfferGrid title="Group" offers={groups} action={() => "Book"} />
          ) : (
            <p className="rounded-2xl bg-white p-4 text-sm text-[#5d6b64]">No group session is open to book yet.</p>
          )}
        </div>
      ) : null}
      {offers && tab === "voucher" ? (
        <div className="mt-6">
          <OfferGrid title="Gift voucher" offers={vouchers} action={() => "Buy voucher"} />
        </div>
      ) : null}
    </BookShell>
  );
}

function OfferGrid({
  title,
  offers,
  action,
}: {
  title: string;
  offers: Offer[];
  action: (offer: Offer) => string;
}) {
  if (!offers.length) return null;
  return (
    <section>
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {offers.map((offer) => (
          <article key={offer.slug} className="flex flex-col rounded-2xl border border-black/10 bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-lg font-semibold">{offer.name}</h3>
              {offer.slug === "scholarship" ? null : (
                <span className="shrink-0 font-semibold">{offer.priceCents === 0 ? "No charge" : formatMoney(offer.priceCents, offer.currency)}</span>
              )}
            </div>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-[#5d6b64]">{offer.description}</p>
            <Link
              href={`/book/${offer.slug}`}
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-[#e57025] px-4 text-sm font-semibold text-[#1a140f]"
            >
              {action(offer)}
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}
