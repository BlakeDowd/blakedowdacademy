"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import ShaftTools from "@/components/practice/ShaftTools";
import { trackScreen } from "@/lib/appUsage";

export default function ShaftIdentifierPage() {
  useEffect(() => {
    trackScreen("shaft-identifier");
  }, []);

  return (
    <div className="mx-auto min-h-screen max-w-lg bg-white px-4 pb-24 pt-4">
      <Link
        href="/practice"
        className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-[#014421]"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden />
        Practice
      </Link>
      <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-stone-900">
        Shaft Identifier
        <span className="rounded bg-[#FFA500]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#c77c00]">
          Beta
        </span>
      </h1>
      <p className="mt-1 text-sm text-stone-500">
        Look up what&apos;s in the bag, or recommend shafts from head design, lie, length and flight goals.
      </p>
      <div className="mt-4">
        <ShaftTools />
      </div>
    </div>
  );
}
