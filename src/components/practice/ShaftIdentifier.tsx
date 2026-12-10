"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Search, Slash } from "lucide-react";
import {
  SHAFT_BRANDS,
  SHAFT_CATALOGUE,
  searchShafts,
  type LaunchLevel,
  type ShaftCategory,
  type ShaftMaterial,
  type ShaftProfile,
  type StiffnessZone,
} from "@/lib/shaftCatalogue";

function labelStiffness(z: StiffnessZone): string {
  if (z === "x-stiff") return "X-stiff";
  return z[0]!.toUpperCase() + z.slice(1);
}

function labelLaunch(l: LaunchLevel): string {
  return l
    .split("-")
    .map((p) => p[0]!.toUpperCase() + p.slice(1))
    .join("-");
}

function SpecChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">{label}</p>
      <p className="mt-0.5 text-xs font-bold text-stone-800">{value}</p>
    </div>
  );
}

function ShaftCard({ shaft, defaultOpen }: { shaft: ShaftProfile; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(Boolean(defaultOpen));
  return (
    <article className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-start gap-3 px-3 py-3 text-left"
        aria-expanded={open}
      >
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#014421]/10">
          <Slash className="h-4 w-4 text-[#014421]" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-[#014421]">
            {shaft.brand}
          </span>
          <span className="block text-sm font-bold text-stone-900">{shaft.model}</span>
          <span className="mt-0.5 block text-xs text-stone-500">
            {shaft.material} · {shaft.weightMinG}–{shaft.weightMaxG}g · {labelLaunch(shaft.launch)} launch ·{" "}
            {labelLaunch(shaft.spin)} spin
          </span>
        </span>
        <ChevronDown
          className={`mt-1 h-4 w-4 shrink-0 text-stone-400 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>

      {open && (
        <div className="space-y-3 border-t border-stone-100 px-3 pb-3 pt-3">
          <p className="text-sm leading-relaxed text-stone-700">{shaft.bendProfile}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <SpecChip label="Launch" value={labelLaunch(shaft.launch)} />
            <SpecChip label="Spin" value={labelLaunch(shaft.spin)} />
            <SpecChip label="Material" value={shaft.material} />
            <SpecChip label="Tip" value={labelStiffness(shaft.tipStiffness)} />
            <SpecChip label="Mid" value={labelStiffness(shaft.midStiffness)} />
            <SpecChip label="Butt" value={labelStiffness(shaft.buttStiffness)} />
            <SpecChip label="Weight" value={`${shaft.weightMinG}–${shaft.weightMaxG}g`} />
            <SpecChip label="Torque" value={shaft.torque ?? "—"} />
            <SpecChip label="Family" value={shaft.family} />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">Use</p>
            <p className="mt-0.5 text-xs font-semibold capitalize text-stone-800">
              {shaft.categories.join(" · ")}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">
              Common flexes
            </p>
            <p className="mt-1 flex flex-wrap gap-1">
              {shaft.flexes.map((f) => (
                <span
                  key={f}
                  className="rounded-full bg-[#014421]/8 px-2 py-0.5 text-[10px] font-bold text-[#014421]"
                >
                  {f}
                </span>
              ))}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">Feel</p>
            <p className="mt-0.5 text-xs text-stone-700">{shaft.feel}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">Coach note</p>
            <p className="mt-0.5 text-xs leading-relaxed text-stone-600">{shaft.notes}</p>
          </div>
        </div>
      )}
    </article>
  );
}

export default function ShaftIdentifier({ compact = false }: { compact?: boolean }) {
  const [query, setQuery] = useState("");
  const [brand, setBrand] = useState<string>("");
  const [category, setCategory] = useState<ShaftCategory | "all">("all");
  const [material, setMaterial] = useState<ShaftMaterial | "all">("all");
  const [launch, setLaunch] = useState<LaunchLevel | "all">("all");

  const results = useMemo(
    () =>
      searchShafts(query, {
        brand: brand || null,
        category,
        material,
        launch,
      }),
    [brand, category, launch, material, query],
  );

  const selectClass =
    "w-full rounded-xl border border-stone-200 bg-white px-2.5 py-2 text-xs font-semibold text-stone-800 outline-none focus:border-[#014421]";

  return (
    <div className={compact ? "space-y-3" : "space-y-4"}>
      {!compact && (
        <div className="rounded-2xl border border-[#014421]/15 bg-[#f3f8f4] px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-[#014421]">
            <Slash className="h-4 w-4" aria-hidden />
            Shaft identifier
          </p>
          <p className="mt-1 text-xs leading-relaxed text-stone-600">
            Search what&apos;s stamped on the client&apos;s shaft — bend profile, launch, spin, tip/mid/butt
            stiffness, weight and flex options. Reference guide for fittings, not lab certs.
          </p>
          <p className="mt-1 text-[11px] text-stone-400">
            {SHAFT_CATALOGUE.length} shafts in catalogue · growing list of AU-common models
          </p>
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search brand or model (e.g. Ventus Blue, Modus 120)"
          className="w-full rounded-xl border border-stone-200 bg-white py-2.5 pl-9 pr-3 text-sm text-stone-900 outline-none focus:border-[#014421]"
        />
      </div>

      <div className={`grid gap-2 ${compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4"}`}>
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-stone-400">
            Brand
          </span>
          <select value={brand} onChange={(e) => setBrand(e.target.value)} className={selectClass}>
            <option value="">All brands</option>
            {SHAFT_BRANDS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-stone-400">
            Club
          </span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ShaftCategory | "all")}
            className={selectClass}
          >
            <option value="all">All</option>
            <option value="driver">Driver</option>
            <option value="fairway">Fairway</option>
            <option value="hybrid">Hybrid</option>
            <option value="iron">Iron</option>
            <option value="wedge">Wedge</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-stone-400">
            Material
          </span>
          <select
            value={material}
            onChange={(e) => setMaterial(e.target.value as ShaftMaterial | "all")}
            className={selectClass}
          >
            <option value="all">All</option>
            <option value="graphite">Graphite</option>
            <option value="steel">Steel</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-stone-400">
            Launch
          </span>
          <select
            value={launch}
            onChange={(e) => setLaunch(e.target.value as LaunchLevel | "all")}
            className={selectClass}
          >
            <option value="all">All</option>
            <option value="low">Low</option>
            <option value="mid-low">Mid-low</option>
            <option value="mid">Mid</option>
            <option value="mid-high">Mid-high</option>
            <option value="high">High</option>
          </select>
        </label>
      </div>

      <p className="text-xs text-stone-500">
        {results.length} match{results.length === 1 ? "" : "es"}
        {query.trim() ? ` for “${query.trim()}”` : ""}
      </p>

      <div className="space-y-2">
        {results.slice(0, compact ? 6 : 40).map((shaft, i) => (
          <ShaftCard key={shaft.id} shaft={shaft} defaultOpen={!compact && i === 0 && Boolean(query.trim())} />
        ))}
        {results.length === 0 && (
          <p className="rounded-xl bg-stone-50 px-3 py-4 text-center text-sm text-stone-500">
            No shafts match. Try another spelling, or filter by brand only.
          </p>
        )}
        {compact && results.length > 6 && (
          <p className="text-center text-xs text-stone-400">
            Showing 6 of {results.length} — open full screen for the full list
          </p>
        )}
      </div>
    </div>
  );
}
