"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Slash, Sparkles } from "lucide-react";
import {
  DEFAULT_SHAFT_FITTER_INPUTS,
  launchDegToBand,
  recommendShafts,
  spinRpmToBand,
  type FeelPref,
  type FlightBand,
  type HeadDesign,
  type LengthBias,
  type LieBias,
  type ShaftFitterInputs,
  type SpinBand,
  type Tempo,
  type Transition,
  type TypicalMiss,
  type WeightPref,
} from "@/lib/shaftFitter";
import type { ShaftCategory, ShaftMaterial } from "@/lib/shaftCatalogue";
import {
  brandsForCategory,
  getClubHead,
  headsForBrand,
} from "@/lib/clubHeadCatalogue";

const FLIGHT_BAND_OPTS: { id: FlightBand; text: string }[] = [
  { id: "unknown", text: "?" },
  { id: "low", text: "Low" },
  { id: "mid-low", text: "M-Lo" },
  { id: "mid", text: "Mid" },
  { id: "mid-high", text: "M-Hi" },
  { id: "high", text: "High" },
];

function designLabel(d: HeadDesign): string {
  switch (d) {
    case "low-spin":
      return "low-spin / forward CG";
    case "high-moi":
      return "forgiving / high MOI";
    case "draw-biased":
      return "draw bias";
    case "fade-biased":
      return "fade bias";
    case "compact-players":
      return "compact players";
    case "mid":
      return "neutral mid CG";
    default:
      return "unknown";
  }
}

function parseNum(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
  cols = 3,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { id: T; text: string }[];
  cols?: 2 | 3 | 4 | 6;
}) {
  const grid =
    cols === 2
      ? "grid-cols-2"
      : cols === 4
        ? "grid-cols-2 sm:grid-cols-4"
        : cols === 6
          ? "grid-cols-6"
          : "grid-cols-3";
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-stone-500">{label}</p>
      <div className={`grid gap-1 rounded-xl bg-stone-100 p-1 ${grid}`}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => onChange(o.id)}
            className={`rounded-lg px-1 py-2 text-[10px] font-bold leading-tight transition sm:text-[11px] sm:px-1.5 ${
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

export default function ShaftFitter({ compact = false }: { compact?: boolean }) {
  const [category, setCategory] = useState<ShaftCategory>(DEFAULT_SHAFT_FITTER_INPUTS.category);
  const [headBrand, setHeadBrand] = useState("");
  const [headId, setHeadId] = useState<string>("");
  const [headDesign, setHeadDesign] = useState<HeadDesign>(DEFAULT_SHAFT_FITTER_INPUTS.headDesign);
  const [loft, setLoft] = useState("");
  const [lie, setLie] = useState<LieBias>(DEFAULT_SHAFT_FITTER_INPUTS.lie);
  const [length, setLength] = useState<LengthBias>(DEFAULT_SHAFT_FITTER_INPUTS.length);
  const [chs, setChs] = useState("");
  const [tempo, setTempo] = useState<Tempo>(DEFAULT_SHAFT_FITTER_INPUTS.tempo);
  const [transition, setTransition] = useState<Transition>(DEFAULT_SHAFT_FITTER_INPUTS.transition);
  const [miss, setMiss] = useState<TypicalMiss>(DEFAULT_SHAFT_FITTER_INPUTS.miss);
  const [currentLaunch, setCurrentLaunch] = useState<FlightBand>(DEFAULT_SHAFT_FITTER_INPUTS.currentLaunch);
  const [desiredLaunch, setDesiredLaunch] = useState<FlightBand>(DEFAULT_SHAFT_FITTER_INPUTS.desiredLaunch);
  const [currentSpin, setCurrentSpin] = useState<SpinBand>(DEFAULT_SHAFT_FITTER_INPUTS.currentSpin);
  const [desiredSpin, setDesiredSpin] = useState<SpinBand>(DEFAULT_SHAFT_FITTER_INPUTS.desiredSpin);
  const [currentLaunchDeg, setCurrentLaunchDeg] = useState("");
  const [desiredLaunchDeg, setDesiredLaunchDeg] = useState("");
  const [currentSpinRpm, setCurrentSpinRpm] = useState("");
  const [desiredSpinRpm, setDesiredSpinRpm] = useState("");
  const [feel, setFeel] = useState<FeelPref>(DEFAULT_SHAFT_FITTER_INPUTS.feel);
  const [weight, setWeight] = useState<WeightPref>(DEFAULT_SHAFT_FITTER_INPUTS.weight);
  const [material, setMaterial] = useState<ShaftMaterial | "any">(DEFAULT_SHAFT_FITTER_INPUTS.material);
  const [submitted, setSubmitted] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const headBrands = useMemo(() => brandsForCategory(category), [category]);
  const headModels = useMemo(
    () => (headBrand ? headsForBrand(headBrand, category) : []),
    [category, headBrand],
  );
  const selectedHead = useMemo(() => getClubHead(headId || null), [headId]);
  const catalogueCoversHeads = headBrands.length > 0;

  const inputs: ShaftFitterInputs = useMemo(
    () => ({
      category,
      headDesign: selectedHead?.design ?? headDesign,
      headId: selectedHead?.id ?? null,
      loftDeg: parseNum(loft),
      lie,
      length,
      clubHeadSpeedMph: parseNum(chs),
      tempo,
      transition,
      miss,
      currentLaunch,
      currentSpin,
      desiredLaunch,
      desiredSpin,
      feel,
      weight,
      material,
    }),
    [
      category,
      chs,
      currentLaunch,
      currentSpin,
      desiredLaunch,
      desiredSpin,
      feel,
      headDesign,
      length,
      lie,
      loft,
      material,
      miss,
      selectedHead,
      tempo,
      transition,
      weight,
    ],
  );

  const { recommendations, briefing } = useMemo(
    () => (submitted ? recommendShafts(inputs, compact ? 3 : 5) : { recommendations: [], briefing: [] }),
    [compact, inputs, submitted],
  );

  const dirty = () => setSubmitted(false);

  const field =
    "mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-[#014421]";
  const selectClass =
    "mt-1 w-full rounded-xl border border-stone-200 bg-white px-2.5 py-2.5 text-sm font-semibold text-stone-800 outline-none focus:border-[#014421]";

  return (
    <div className={compact ? "space-y-3" : "space-y-4"}>
      {!compact && (
        <div className="rounded-2xl border border-[#014421]/15 bg-[#f3f8f4] px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-[#014421]">
            <Sparkles className="h-4 w-4" aria-hidden />
            Shaft fitter
          </p>
          <p className="mt-1 text-xs leading-relaxed text-stone-600">
            Pick the driver brand and model on the sole (current and older gens) — we infer typical CG /
            MOI from that. If it&apos;s not listed, leave brand blank. Confirm on a monitor before you build.
          </p>
        </div>
      )}

      <label className="block text-[11px] font-semibold uppercase tracking-wide text-stone-500">
        Club
        <select
          value={category}
          onChange={(e) => {
            const next = e.target.value as ShaftCategory;
            setCategory(next);
            setHeadBrand("");
            setHeadId("");
            setHeadDesign("unknown");
            dirty();
          }}
          className={selectClass}
        >
          <option value="driver">Driver</option>
          <option value="fairway">Fairway</option>
          <option value="hybrid">Hybrid</option>
          <option value="iron">Iron</option>
          <option value="wedge">Wedge</option>
        </select>
      </label>

      {catalogueCoversHeads ? (
        <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#014421]">Head on the club</p>
          <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"}`}>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-stone-500">
              Brand
              <select
                value={headBrand}
                onChange={(e) => {
                  setHeadBrand(e.target.value);
                  setHeadId("");
                  if (!e.target.value) setHeadDesign("unknown");
                  dirty();
                }}
                className={selectClass}
              >
                <option value="">Not sure / not listed</option>
                {headBrands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-stone-500">
              Model
              <select
                value={headId}
                disabled={!headBrand}
                onChange={(e) => {
                  const id = e.target.value;
                  setHeadId(id);
                  const head = getClubHead(id);
                  setHeadDesign(head?.design ?? "unknown");
                  dirty();
                }}
                className={`${selectClass} disabled:opacity-50`}
              >
                <option value="">{headBrand ? "Select model" : "Pick a brand first"}</option>
                {headModels.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.model}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {selectedHead ? (
            <div className="rounded-xl bg-[#f3f8f4] px-3 py-2">
              <p className="text-xs font-semibold text-[#014421]">
                Inferred: {designLabel(selectedHead.design)}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-stone-600">{selectedHead.cgNote}</p>
              {selectedHead.loftHint && (
                <p className="mt-1 text-[11px] text-stone-400">Typical lofts: {selectedHead.loftHint}</p>
              )}
            </div>
          ) : (
            <p className="text-[11px] leading-relaxed text-stone-400">
              Brands in catalogue: {headBrands.join(", ")}. Choosing a model sets CG bias automatically.
            </p>
          )}
        </div>
      ) : (
        <label className="block text-[11px] font-semibold uppercase tracking-wide text-stone-500">
          Head type (no model list for this club yet)
          <select
            value={headDesign}
            onChange={(e) => {
              setHeadDesign(e.target.value as HeadDesign);
              dirty();
            }}
            className={selectClass}
          >
            <option value="unknown">Not sure — skip head bias</option>
            <option value="high-moi">Forgiving / big &amp; easy (GI)</option>
            <option value="mid">Everyday / standard players</option>
            <option value="compact-players">Smaller players / blade-style</option>
            <option value="low-spin">Tour / low-spin looking head</option>
            <option value="draw-biased">Draw bias (helps a slice)</option>
            <option value="fade-biased">Fade bias (anti-hook)</option>
          </select>
        </label>
      )}

      <div className={`grid gap-3 ${compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4"}`}>
        <label className="block text-[11px] font-semibold uppercase tracking-wide text-stone-500">
          Club loft (°)
          <input
            inputMode="decimal"
            placeholder="e.g. 9"
            value={loft}
            onChange={(e) => {
              setLoft(e.target.value);
              dirty();
            }}
            className={field}
          />
          <span className="mt-1 block text-[10px] font-normal normal-case tracking-normal text-stone-400">
            Head loft on the sole — not ball launch
          </span>
        </label>
        <label className="block text-[11px] font-semibold uppercase tracking-wide text-stone-500">
          CHS (mph)
          <input
            inputMode="decimal"
            placeholder="e.g. 98"
            value={chs}
            onChange={(e) => {
              setChs(e.target.value);
              dirty();
            }}
            className={field}
          />
        </label>
        <label className="block text-[11px] font-semibold uppercase tracking-wide text-stone-500">
          Material
          <select
            value={material}
            onChange={(e) => {
              setMaterial(e.target.value as ShaftMaterial | "any");
              dirty();
            }}
            className={selectClass}
          >
            <option value="any">Any</option>
            <option value="graphite">Graphite</option>
            <option value="steel">Steel</option>
          </select>
        </label>
        <label className="block text-[11px] font-semibold uppercase tracking-wide text-stone-500">
          Weight bias
          <select
            value={weight}
            onChange={(e) => {
              setWeight(e.target.value as WeightPref);
              dirty();
            }}
            className={selectClass}
          >
            <option value="any">Any</option>
            <option value="light">Light</option>
            <option value="mid">Mid</option>
            <option value="heavy">Heavy</option>
          </select>
        </label>
      </div>

      <Segmented
        label="Lie"
        value={lie}
        onChange={(v) => {
          setLie(v);
          dirty();
        }}
        options={[
          { id: "upright", text: "Upright" },
          { id: "standard", text: "Standard" },
          { id: "flat", text: "Flat" },
        ]}
      />

      <Segmented
        label="Playing length"
        value={length}
        onChange={(v) => {
          setLength(v);
          dirty();
        }}
        options={[
          { id: "short", text: "Short" },
          { id: "standard", text: "Standard" },
          { id: "long", text: "Long" },
        ]}
      />

      <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"}`}>
        <Segmented
          label="Tempo"
          value={tempo}
          onChange={(v) => {
            setTempo(v);
            dirty();
          }}
          options={[
            { id: "smooth", text: "Smooth" },
            { id: "average", text: "Average" },
            { id: "aggressive", text: "Aggressive" },
          ]}
        />
        <Segmented
          label="Transition"
          value={transition}
          onChange={(v) => {
            setTransition(v);
            dirty();
          }}
          options={[
            { id: "smooth", text: "Smooth" },
            { id: "average", text: "Average" },
            { id: "quick", text: "Quick" },
          ]}
        />
      </div>

      <Segmented
        label="Typical miss"
        value={miss}
        cols={4}
        onChange={(v) => {
          setMiss(v);
          dirty();
        }}
        options={[
          { id: "none", text: "None" },
          { id: "left", text: "Left" },
          { id: "right", text: "Right" },
          { id: "balloon", text: "Balloon" },
          { id: "knuckle", text: "Knuckle" },
          { id: "thin", text: "Thin" },
          { id: "fat", text: "Fat" },
        ]}
      />

      <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#014421]">Launch condition</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-stone-400">
            Ball launch angle / window — not club loft. Set current vs desired so we aim at the gap.
          </p>
        </div>
        <Segmented
          label="Current launch"
          value={currentLaunch}
          cols={6}
          onChange={(v) => {
            setCurrentLaunch(v);
            dirty();
          }}
          options={FLIGHT_BAND_OPTS}
        />
        <Segmented
          label="Desired launch"
          value={desiredLaunch}
          cols={6}
          onChange={(v) => {
            setDesiredLaunch(v);
            dirty();
          }}
          options={FLIGHT_BAND_OPTS}
        />
        <div className={`grid gap-2 ${compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4"}`}>
          <label className="block text-[10px] font-semibold uppercase tracking-wide text-stone-400">
            Current launch °
            <input
              inputMode="decimal"
              placeholder="e.g. 13"
              value={currentLaunchDeg}
              onChange={(e) => {
                const raw = e.target.value;
                setCurrentLaunchDeg(raw);
                const n = parseNum(raw);
                if (n != null) setCurrentLaunch(launchDegToBand(n));
                dirty();
              }}
              className={field}
            />
          </label>
          <label className="block text-[10px] font-semibold uppercase tracking-wide text-stone-400">
            Desired launch °
            <input
              inputMode="decimal"
              placeholder="e.g. 11"
              value={desiredLaunchDeg}
              onChange={(e) => {
                const raw = e.target.value;
                setDesiredLaunchDeg(raw);
                const n = parseNum(raw);
                if (n != null) setDesiredLaunch(launchDegToBand(n));
                dirty();
              }}
              className={field}
            />
          </label>
          <label className="block text-[10px] font-semibold uppercase tracking-wide text-stone-400">
            Current spin rpm
            <input
              inputMode="numeric"
              placeholder="e.g. 2800"
              value={currentSpinRpm}
              onChange={(e) => {
                const raw = e.target.value;
                setCurrentSpinRpm(raw);
                const n = parseNum(raw);
                if (n != null) setCurrentSpin(spinRpmToBand(n));
                dirty();
              }}
              className={field}
            />
          </label>
          <label className="block text-[10px] font-semibold uppercase tracking-wide text-stone-400">
            Desired spin rpm
            <input
              inputMode="numeric"
              placeholder="e.g. 2300"
              value={desiredSpinRpm}
              onChange={(e) => {
                const raw = e.target.value;
                setDesiredSpinRpm(raw);
                const n = parseNum(raw);
                if (n != null) setDesiredSpin(spinRpmToBand(n));
                dirty();
              }}
              className={field}
            />
          </label>
        </div>
        <Segmented
          label="Current spin"
          value={currentSpin}
          cols={6}
          onChange={(v) => {
            setCurrentSpin(v);
            dirty();
          }}
          options={FLIGHT_BAND_OPTS as { id: SpinBand; text: string }[]}
        />
        <Segmented
          label="Desired spin"
          value={desiredSpin}
          cols={6}
          onChange={(v) => {
            setDesiredSpin(v);
            dirty();
          }}
          options={FLIGHT_BAND_OPTS as { id: SpinBand; text: string }[]}
        />
      </div>

      <Segmented
        label="Feel"
        value={feel}
        onChange={(v) => {
          setFeel(v);
          dirty();
        }}
        options={[
          { id: "soft", text: "Soft" },
          { id: "balanced", text: "Balanced" },
          { id: "firm", text: "Firm" },
        ]}
      />

      <button
        type="button"
        onClick={() => {
          setSubmitted(true);
          setOpenId(null);
        }}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FFA500] py-3 text-sm font-bold text-white"
      >
        <Slash className="h-4 w-4" aria-hidden />
        Recommend shafts
      </button>

      {submitted && briefing.length > 0 && (
        <div className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5">
          <p className="text-[10px] font-bold uppercase tracking-wide text-stone-400">Fit briefing</p>
          <ul className="mt-1.5 space-y-1">
            {briefing.map((b) => (
              <li key={b} className="text-xs leading-relaxed text-stone-600">
                · {b}
              </li>
            ))}
          </ul>
        </div>
      )}

      {submitted && recommendations.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#014421]">
            Suggested shafts
          </p>
          <ol className="space-y-2">
            {recommendations.map((rec, i) => {
              const open = openId === rec.shaft.id;
              return (
                <li
                  key={rec.shaft.id}
                  className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => setOpenId(open ? null : rec.shaft.id)}
                    className="flex w-full items-start gap-3 px-3 py-3 text-left"
                    aria-expanded={open}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#014421] text-xs font-bold text-[#FFC966]">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11px] font-semibold uppercase tracking-wide text-[#014421]">
                        {rec.shaft.brand}
                      </span>
                      <span className="block text-sm font-bold text-stone-900">{rec.shaft.model}</span>
                      <span className="mt-0.5 block text-xs text-stone-500">
                        {rec.suggestedFlex} · {rec.suggestedWeightG}
                      </span>
                      <span className="mt-1.5 flex flex-wrap gap-1">
                        {rec.reasons.slice(0, 2).map((r) => (
                          <span
                            key={r}
                            className="rounded-full bg-[#014421]/8 px-2 py-0.5 text-[10px] font-semibold text-[#014421]"
                          >
                            {r}
                          </span>
                        ))}
                      </span>
                    </span>
                    <ChevronDown
                      className={`mt-1 h-4 w-4 shrink-0 text-stone-400 transition-transform ${open ? "rotate-180" : ""}`}
                      aria-hidden
                    />
                  </button>
                  {open && (
                    <div className="space-y-2 border-t border-stone-100 px-3 pb-3 pt-2">
                      <p className="text-sm leading-relaxed text-stone-700">{rec.shaft.bendProfile}</p>
                      <p className="text-xs text-stone-600">
                        <span className="font-semibold text-stone-800">Feel:</span> {rec.shaft.feel}
                      </p>
                      <ul className="flex flex-wrap gap-1.5">
                        {rec.reasons.map((r) => (
                          <li
                            key={r}
                            className="rounded-full bg-[#014421]/8 px-2 py-0.5 text-[10px] font-semibold text-[#014421]"
                          >
                            {r}
                          </li>
                        ))}
                      </ul>
                      {rec.watchouts.length > 0 && (
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                            Watchouts
                          </p>
                          <ul className="mt-1 space-y-0.5">
                            {rec.watchouts.map((w) => (
                              <li key={w} className="text-xs text-amber-800/90">
                                · {w}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <p className="text-xs leading-relaxed text-stone-500">{rec.shaft.notes}</p>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="text-[11px] leading-relaxed text-stone-400">
            Guidance only — tip trim, soft/hard step, grip weight and monitor numbers decide the final build.
            Lie angle is a loft/lie job, not a shaft swap.
          </p>
        </div>
      )}

      {submitted && recommendations.length === 0 && (
        <p className="rounded-xl bg-stone-50 px-3 py-3 text-center text-sm text-stone-500">
          No catalogue shafts matched those filters. Try material &quot;Any&quot; or a different club type.
        </p>
      )}
    </div>
  );
}
