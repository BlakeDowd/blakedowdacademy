import { Suspense } from "react";
import { JuniorClinicBook } from "@/components/booking/JuniorClinicBook";
import { OfferFlow } from "@/components/booking/OfferFlow";
import { BookShell } from "@/components/booking/BookShell";

export default async function OfferPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug === "on-course") {
    return (
      <BookShell title="On-course lesson" lede="$280 · 2 hours · Stonecutters Ridge Golf Club" backHref="/book">
        <p className="max-w-xl text-base leading-relaxed text-[#5d6b64]">
          A playing lesson at Stonecutters Ridge Golf Club. Contact Blake to book. He arranges the tee time.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href="tel:+61421409662" className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#e57025] px-4 text-sm font-semibold text-[#1a140f]">
            0421 409 662
          </a>
          <a
            href="mailto:bdowd@pgamember.org.au"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-black/10 bg-white px-4 text-sm font-semibold"
          >
            bdowd@pgamember.org.au
          </a>
        </div>
      </BookShell>
    );
  }
  if (slug === "junior-clinic") {
    return (
      <Suspense fallback={<p className="p-8 text-[#5d6b64]">Loading…</p>}>
        <JuniorClinicBook />
      </Suspense>
    );
  }
  return (
    <Suspense fallback={<p className="p-8 text-[#5d6b64]">Loading…</p>}>
      <OfferFlow slug={slug} />
    </Suspense>
  );
}
