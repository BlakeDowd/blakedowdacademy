"use client";

import { useMemo, useState } from "react";
import { CircleDot } from "lucide-react";
import {
  DEFAULT_BALL_INPUTS,
  recommendBalls,
  resolveSpeedBand,
  type BallSelectorInputs,
  type Priority,
  type SpinPref,
} from "@/lib/ballSelector";

type CarryUnit = "m" | "yd";

const YARDS_PER_METRE = 1.0936133;

function parseNum(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function carryToYards(value: number, unit: CarryUnit): number {
  return unit === "m" ? value * YARDS_PER_METRE : value;
}

function SpinToggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: SpinPref;
  onChange: (v: SpinPref) => void;
}) {
  const opts: { id: SpinPref; text: string }[] = [
    { id: "less", text: "Less" },
    { id: "balanced", text: "Balanced" },
    { id: "more", text: "More" },
  ];
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-stone-500">{label}</p>
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-stone-100 p-1">
        {opts.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => onChange(o.id)}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              value === o.id ? "bg-[#014421] text-white shadow-sm" : "text-stone-600 hover:text-stone-900"
            }`}
          >
            {o.text}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function BallSelector({ compact = false }: { compact?: boolean }) {
  const [chs, setChs] = useState("");
  const [carry, setCarry] = useState("");
  const [carryUnit, setCarryUnit] = useState<CarryUnit>("m");
  const [land, setLand] = useState("");
  const [driverSpin, setDriverSpin] = useState<SpinPref>(DEFAULT_BALL_INPUTS.driverSpin);
  const [ironSpin, setIronSpin] = useState<SpinPref>(DEFAULT_BALL_INPUTS.ironSpin);
  const [priority, setPriority] = useState<Priority>(DEFAULT_BALL_INPUTS.priority);
  const [submitted, setSubmitted] = useState(false);

  const inputs: BallSelectorInputs = useMemo(() => {
    const carryRaw = parseNum(carry);
    return {
      clubHeadSpeedMph: parseNum(chs),
      carryYards: carryRaw != null ? carryToYards(carryRaw, carryUnit) : null,
      landAngleDeg: parseNum(land),
      driverSpin,
      ironSpin,
      priority,
    };
  }, [carry, carryUnit, chs, driverSpin, ironSpin, land, priority]);

  const hasSignal =
    inputs.clubHeadSpeedMph != null ||
    inputs.carryYards != null ||
    inputs.driverSpin !== "balanced" ||
    inputs.ironSpin !== "balanced" ||
    inputs.priority !== "control";

  const results = useMemo(
    () => (submitted ? recommendBalls(inputs, compact ? 3 : 5) : []),
    [compact, inputs, submitted],
  );
  const band = resolveSpeedBand(inputs);

  const run = () => {
    setSubmitted(true);
  };

  const field =
    "mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-[#014421]";

  return (
    <div className={compact ? "space-y-3" : "space-y-4"}>
      {!compact && (
        <div className="rounded-2xl border border-[#014421]/15 bg-[#f3f8f4] px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-[#014421]">
            <CircleDot className="h-4 w-4" aria-hidden />
            Ball fitting
          </p>
          <p className="mt-1 text-xs leading-relaxed text-stone-600">
            Enter what you know — speed, carry, land angle, and whether you want more or less spin.
            We’ll rank balls that usually suit that profile.
          </p>
        </div>
      )}

      <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-3"}`}>
        <label className="block text-[11px] font-semibold uppercase tracking-wide text-stone-500">
          Club head speed (mph)
          <input
            inputMode="decimal"
            placeholder="e.g. 98"
            value={chs}
            onChange={(e) => {
              setChs(e.target.value);
              setSubmitted(false);
            }}
            className={field}
          />
        </label>
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
              Driver carry
            </span>
            <div className="inline-flex rounded-lg bg-stone-100 p-0.5">
              {(
                [
                  { id: "m" as const, label: "Metres" },
                  { id: "yd" as const, label: "Yards" },
                ] as const
              ).map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setCarryUnit(u.id);
                    setSubmitted(false);
                  }}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                    carryUnit === u.id
                      ? "bg-[#014421] text-white"
                      : "text-stone-500 hover:text-stone-800"
                  }`}
                >
                  {u.label}
                </button>
              ))}
            </div>
          </div>
          <input
            inputMode="decimal"
            placeholder={carryUnit === "m" ? "e.g. 220" : "e.g. 240"}
            value={carry}
            onChange={(e) => {
              setCarry(e.target.value);
              setSubmitted(false);
            }}
            aria-label={carryUnit === "m" ? "Driver carry in metres" : "Driver carry in yards"}
            className={field}
          />
          <p className="mt-1 text-[10px] text-stone-400">
            {carryUnit === "m" ? "Metres (default for AU)" : "Yards"}
          </p>
        </div>
        <label className="block text-[11px] font-semibold uppercase tracking-wide text-stone-500">
          Land angle (°)
          <input
            inputMode="decimal"
            placeholder="e.g. 38"
            value={land}
            onChange={(e) => {
              setLand(e.target.value);
              setSubmitted(false);
            }}
            className={field}
          />
        </label>
      </div>

      <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"}`}>
        <SpinToggle
          label="Driver spin"
          value={driverSpin}
          onChange={(v) => {
            setDriverSpin(v);
            setSubmitted(false);
          }}
        />
        <SpinToggle
          label="Irons / wedges spin"
          value={ironSpin}
          onChange={(v) => {
            setIronSpin(v);
            setSubmitted(false);
          }}
        />
      </div>

      <div>
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-stone-500">
          What matters most?
        </p>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {(
            [
              { id: "distance" as const, text: "Distance" },
              { id: "control" as const, text: "Control" },
              { id: "feel" as const, text: "Feel" },
              { id: "greenside" as const, text: "Greenside" },
            ] as const
          ).map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => {
                setPriority(o.id);
                setSubmitted(false);
              }}
              className={`rounded-xl border px-2 py-2.5 text-xs font-bold transition ${
                priority === o.id
                  ? "border-[#014421] bg-[#014421] text-white"
                  : "border-stone-200 bg-white text-stone-700 hover:border-[#014421]/30"
              }`}
            >
              {o.text}
            </button>
          ))}
        </div>
      </div>

      {band && (
        <p className="text-xs text-stone-500">
          Speed profile: <span className="font-semibold capitalize text-stone-800">{band}</span>
        </p>
      )}

      <button
        type="button"
        onClick={run}
        disabled={!hasSignal}
        className="flex w-full items-center justify-center rounded-xl bg-[#FFA500] py-3 text-sm font-bold text-white disabled:opacity-40"
      >
        Find my balls
      </button>

      {submitted && results.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#014421]">
            Suggested balls
          </p>
          <ol className="space-y-2">
            {results.map((rec, i) => (
              <li
                key={rec.ball.id}
                className="rounded-2xl border border-stone-200 bg-white px-3 py-3 shadow-sm"
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#014421] text-xs font-bold text-[#FFC966]">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-stone-900">
                      {rec.ball.brand} {rec.ball.name}
                    </p>
                    <p className="mt-0.5 text-xs text-stone-500">{rec.ball.blurb}</p>
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {rec.reasons.map((r) => (
                        <li
                          key={r}
                          className="rounded-full bg-[#014421]/8 px-2 py-0.5 text-[10px] font-semibold text-[#014421]"
                        >
                          {r}
                        </li>
                      ))}
                      <li className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-500">
                        {rec.ball.cover} · {rec.ball.priceTier}
                      </li>
                    </ul>
                  </div>
                </div>
              </li>
            ))}
          </ol>
          <p className="text-[11px] leading-relaxed text-stone-400">
            Guidance only — loft, attack angle and conditions matter. Try 1–2 sleeves before you buy a dozen.
          </p>
        </div>
      )}

      {submitted && results.length === 0 && (
        <p className="rounded-xl bg-stone-50 px-3 py-3 text-center text-sm text-stone-500">
          Add speed or carry, or change a spin preference, then try again.
        </p>
      )}
    </div>
  );
}
