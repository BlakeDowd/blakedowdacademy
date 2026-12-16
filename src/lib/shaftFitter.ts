/**
 * Coach-facing shaft recommender over SHAFT_CATALOGUE.
 * Guidance for fittings — not a substitute for launch-monitor builds.
 */

import {
  SHAFT_CATALOGUE,
  type LaunchLevel,
  type ShaftCategory,
  type ShaftMaterial,
  type ShaftProfile,
  type SpinLevel,
  type StiffnessZone,
} from "@/lib/shaftCatalogue";
import { getClubHead } from "@/lib/clubHeadCatalogue";

export type HeadDesign =
  | "unknown"
  | "low-spin"
  | "mid"
  | "high-moi"
  | "draw-biased"
  | "fade-biased"
  | "compact-players";

export type LieBias = "upright" | "standard" | "flat";
export type LengthBias = "short" | "standard" | "long";
export type Tempo = "smooth" | "average" | "aggressive";
export type Transition = "smooth" | "average" | "quick";
export type TypicalMiss =
  | "none"
  | "left"
  | "right"
  | "balloon"
  | "knuckle"
  | "thin"
  | "fat";
export type FeelPref = "soft" | "balanced" | "firm";
export type WeightPref = "light" | "mid" | "heavy" | "any";
/** Observed or desired flight band — not club loft. */
export type FlightBand = LaunchLevel | "unknown";
export type SpinBand = SpinLevel | "unknown";

export type ShaftFitterInputs = {
  category: ShaftCategory;
  headDesign: HeadDesign;
  /** Selected OEM head from clubHeadCatalogue — drives headDesign when set. */
  headId: string | null;
  /** Static loft stamped / measured on the head (°) — not launch angle. */
  loftDeg: number | null;
  lie: LieBias;
  length: LengthBias;
  clubHeadSpeedMph: number | null;
  tempo: Tempo;
  transition: Transition;
  miss: TypicalMiss;
  /** What they launch / spin today (monitor or eye). */
  currentLaunch: FlightBand;
  currentSpin: SpinBand;
  /** Where you want them to finish. */
  desiredLaunch: FlightBand;
  desiredSpin: SpinBand;
  feel: FeelPref;
  weight: WeightPref;
  material: ShaftMaterial | "any";
};

export const DEFAULT_SHAFT_FITTER_INPUTS: ShaftFitterInputs = {
  category: "driver",
  headDesign: "unknown",
  headId: null,
  loftDeg: null,
  lie: "standard",
  length: "standard",
  clubHeadSpeedMph: null,
  tempo: "average",
  transition: "average",
  miss: "none",
  currentLaunch: "unknown",
  currentSpin: "unknown",
  desiredLaunch: "unknown",
  desiredSpin: "unknown",
  feel: "balanced",
  weight: "any",
  material: "any",
};

const LAUNCH_BAND_LABEL: Record<LaunchLevel, string> = {
  low: "low",
  "mid-low": "mid-low",
  mid: "mid",
  "mid-high": "mid-high",
  high: "high",
};

/** Map measured driver launch angle (°) → band. */
export function launchDegToBand(deg: number): LaunchLevel {
  if (deg < 10) return "low";
  if (deg < 12) return "mid-low";
  if (deg < 14) return "mid";
  if (deg < 16) return "mid-high";
  return "high";
}

/** Map measured driver spin (rpm) → band. */
export function spinRpmToBand(rpm: number): SpinLevel {
  if (rpm < 1800) return "low";
  if (rpm < 2200) return "mid-low";
  if (rpm < 2600) return "mid";
  if (rpm < 3000) return "mid-high";
  return "high";
}

export type ShaftRecommendation = {
  shaft: ShaftProfile;
  score: number;
  reasons: string[];
  watchouts: string[];
  suggestedFlex: string;
  suggestedWeightG: string;
};

const LAUNCH_RANK: Record<LaunchLevel, number> = {
  low: 0,
  "mid-low": 1,
  mid: 2,
  "mid-high": 3,
  high: 4,
};

const SPIN_RANK: Record<SpinLevel, number> = {
  low: 0,
  "mid-low": 1,
  mid: 2,
  "mid-high": 3,
  high: 4,
};

const STIFF_RANK: Record<StiffnessZone, number> = {
  soft: 0,
  mid: 1,
  stiff: 2,
  "x-stiff": 3,
};

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

function nearestLevel(rank: number, map: Record<string, number>): number {
  return clamp(Math.round(rank), 0, 4);
}

/** Target launch/spin ranks from current→desired gap + head design + miss. */
export function resolveFlightTargets(inputs: ShaftFitterInputs): {
  launchRank: number;
  spinRank: number;
  notes: string[];
} {
  const notes: string[] = [];

  // Desired band is the target; if missing, hold current; else start mid.
  let launch =
    inputs.desiredLaunch !== "unknown"
      ? LAUNCH_RANK[inputs.desiredLaunch]
      : inputs.currentLaunch !== "unknown"
        ? LAUNCH_RANK[inputs.currentLaunch]
        : 2;
  let spin =
    inputs.desiredSpin !== "unknown"
      ? SPIN_RANK[inputs.desiredSpin]
      : inputs.currentSpin !== "unknown"
        ? SPIN_RANK[inputs.currentSpin]
        : 2;

  if (inputs.currentLaunch !== "unknown" && inputs.desiredLaunch !== "unknown") {
    const from = LAUNCH_BAND_LABEL[inputs.currentLaunch];
    const to = LAUNCH_BAND_LABEL[inputs.desiredLaunch];
    if (from === to) notes.push(`Launch: keep ~${to} (current already there)`);
    else notes.push(`Launch change: ${from} → ${to} (shaft should move flight that way)`);
  } else if (inputs.desiredLaunch !== "unknown") {
    notes.push(`Desired launch ~${LAUNCH_BAND_LABEL[inputs.desiredLaunch]}`);
  } else if (inputs.currentLaunch !== "unknown") {
    notes.push(`Current launch ~${LAUNCH_BAND_LABEL[inputs.currentLaunch]} — holding unless head/miss says otherwise`);
  }

  if (inputs.currentSpin !== "unknown" && inputs.desiredSpin !== "unknown") {
    const from = LAUNCH_BAND_LABEL[inputs.currentSpin];
    const to = LAUNCH_BAND_LABEL[inputs.desiredSpin];
    if (from === to) notes.push(`Spin: keep ~${to}`);
    else notes.push(`Spin change: ${from} → ${to}`);
  } else if (inputs.desiredSpin !== "unknown") {
    notes.push(`Desired spin ~${LAUNCH_BAND_LABEL[inputs.desiredSpin]}`);
  }

  switch (inputs.headDesign) {
    case "unknown":
      notes.push("No head selected — ranking from speed, miss and flight goals only (no CG assumption)");
      break;
    case "low-spin":
      // Soft nudge only when desired wasn't set explicitly
      if (inputs.desiredLaunch === "unknown") launch -= 0.4;
      if (inputs.desiredSpin === "unknown") spin -= 0.5;
      notes.push("Low-spin / forward-CG style head already pulls flight down — don’t stack another ultra-low shaft unless they still balloon");
      break;
    case "high-moi":
      if (inputs.desiredLaunch === "unknown") launch += 0.35;
      if (inputs.desiredSpin === "unknown") spin += 0.2;
      notes.push("Forgiving / max-MOI head tends to launch up — watch balloon with soft tip shafts");
      break;
    case "draw-biased":
      notes.push("Draw-bias head (helps a slice): soft tip + quick transition can exaggerate left misses for some players");
      break;
    case "fade-biased":
      notes.push("Fade-bias / anti-hook head often pairs well with stable tip sections");
      break;
    case "compact-players":
      if (inputs.desiredLaunch === "unknown") launch -= 0.2;
      if (inputs.desiredSpin === "unknown") spin -= 0.2;
      notes.push("Compact players / blade-style head — firmer tip profiles usually keep face control");
      break;
    case "mid":
      notes.push("Neutral / everyday head — no strong CG bias applied");
      break;
    default:
      break;
  }

  // Miss is a soft override when they haven't set a desired band
  if (inputs.miss === "balloon") {
    if (inputs.desiredLaunch === "unknown") launch -= 0.8;
    if (inputs.desiredSpin === "unknown") spin -= 0.8;
    notes.push("Balloon miss → bias toward lower launch / firmer tip");
  }
  if (inputs.miss === "knuckle") {
    if (inputs.desiredLaunch === "unknown") launch += 0.7;
    if (inputs.desiredSpin === "unknown") spin += 0.5;
    notes.push("Knuckle / low-spinner → need more tip kick or higher-launch profile");
  }
  if (inputs.miss === "left" && inputs.transition === "quick") {
    notes.push("Left miss + quick transition → prefer tip-stable shafts");
  }
  if (inputs.miss === "right" && inputs.tempo === "smooth") {
    notes.push("Right miss with smooth load → slightly more active tip can help some players square");
  }
  if (inputs.miss === "thin") {
    notes.push("Thin miss is often attack angle / low-point — shaft secondary; keep mid launch unless flight is wrong");
  }
  if (inputs.miss === "fat") {
    notes.push("Fat miss is usually low-point — don’t chase heavier shafts until contact is stable");
  }

  if (inputs.category === "iron" || inputs.category === "wedge") {
    if (inputs.lie === "upright") notes.push("Upright lie tends to pull left — shaft won’t fix lie; check loft/lie machine");
    if (inputs.lie === "flat") notes.push("Flat lie tends to push right — confirm lie before chasing shaft for direction");
  } else if (inputs.lie !== "standard") {
    notes.push("Lie bias mainly matters on irons/wedges — noted for the build sheet");
  }

  if (inputs.length === "long") {
    notes.push("Longer playing length → often want slightly heavier / firmer butt for control");
  }
  if (inputs.length === "short") {
    notes.push("Shorter length → can go slightly lighter without losing control");
  }

  if (inputs.loftDeg != null) {
    notes.push(`Club loft ${inputs.loftDeg}° (head loft — not launch angle)`);
    if (inputs.category === "driver" && inputs.loftDeg <= 8.5 && inputs.desiredLaunch === "unknown") {
      launch += 0.3;
      notes.push("Strong loft driver — may need a touch more shaft launch help");
    }
    if (inputs.category === "driver" && inputs.loftDeg >= 11 && inputs.desiredLaunch === "unknown") {
      launch -= 0.3;
      notes.push("Higher loft head — avoid stacking soft high-launch shafts unless they knuckle it");
    }
  }

  return {
    launchRank: nearestLevel(launch, LAUNCH_RANK),
    spinRank: nearestLevel(spin, SPIN_RANK),
    notes,
  };
}

/** Preferred raw weight window (grams) from speed + length + weight pref. */
export function resolveWeightWindow(inputs: ShaftFitterInputs): { min: number; max: number } {
  const chs = inputs.clubHeadSpeedMph;
  let min = 50;
  let max = 75;

  if (inputs.category === "iron" || inputs.category === "wedge") {
    min = 95;
    max = 125;
    if (chs != null) {
      if (chs < 80) {
        min = 75;
        max = 105;
      } else if (chs < 95) {
        min = 90;
        max = 115;
      } else if (chs >= 105) {
        min = 110;
        max = 130;
      }
    }
  } else if (inputs.category === "hybrid") {
    min = 70;
    max = 95;
    if (chs != null && chs >= 100) {
      min = 80;
      max = 105;
    }
  } else {
    // driver / fairway
    if (chs != null) {
      if (chs < 85) {
        min = 40;
        max = 55;
      } else if (chs < 95) {
        min = 45;
        max = 60;
      } else if (chs < 105) {
        min = 55;
        max = 70;
      } else if (chs < 115) {
        min = 60;
        max = 75;
      } else {
        min = 65;
        max = 85;
      }
    }
  }

  if (inputs.length === "long") {
    min += 5;
    max += 5;
  }
  if (inputs.length === "short") {
    min -= 5;
    max -= 5;
  }

  if (inputs.weight === "light") {
    max = Math.min(max, min + 12);
    min -= 5;
  } else if (inputs.weight === "heavy") {
    min = Math.max(min, max - 12);
    max += 8;
  } else if (inputs.weight === "mid") {
    const mid = (min + max) / 2;
    min = mid - 8;
    max = mid + 8;
  }

  return { min: Math.max(35, min), max: Math.min(140, max) };
}

export function suggestFlexLabel(inputs: ShaftFitterInputs, shaft: ShaftProfile): string {
  const chs = inputs.clubHeadSpeedMph;
  const flexes = shaft.flexes;
  if (!flexes.length) return "—";

  let want = "S";
  if (chs != null) {
    if (chs < 80) want = "R";
    else if (chs < 90) want = "R/S";
    else if (chs < 100) want = "S";
    else if (chs < 110) want = "S/X";
    else want = "X";
  } else if (inputs.tempo === "aggressive" || inputs.transition === "quick") {
    want = "S/X";
  } else if (inputs.tempo === "smooth") {
    want = "R/S";
  }

  const pick =
    flexes.find((f) => {
      const u = f.toUpperCase();
      if (want === "R") return /\bR\b|5\.0|5\.5|REGULAR|F2|F3|4F|50R|55R|5R/.test(u);
      if (want === "R/S") return /\bR\b|\bS\b|5\.5|6\.0|F3|F4|60S|5S|6S/.test(u);
      if (want === "S") return /\bS\b|6\.0|6\.5|F4|60S|65S|6S|7S|S300|S400/.test(u) && !/TX|X100/.test(u);
      if (want === "S/X") return /\bS\b|\bX\b|6\.5|7\.0|F5|70X|7X|X100/.test(u);
      return /\bX\b|TX|7\.0|8X|X100|F5/.test(u);
    }) ?? flexes[Math.min(flexes.length - 1, Math.floor(flexes.length / 2))]!;

  return `${pick} (aim ${want})`;
}

function weightOverlap(shaft: ShaftProfile, window: { min: number; max: number }): number {
  const lo = Math.max(shaft.weightMinG, window.min);
  const hi = Math.min(shaft.weightMaxG, window.max);
  if (hi < lo) {
    const gap = lo > hi ? Math.min(Math.abs(shaft.weightMaxG - window.min), Math.abs(window.max - shaft.weightMinG)) : 0;
    return clamp(1 - gap / 40, 0, 0.4);
  }
  const overlap = hi - lo;
  const span = Math.max(1, shaft.weightMaxG - shaft.weightMinG);
  return clamp(0.5 + (overlap / span) * 0.5, 0, 1);
}

function feelScore(shaft: ShaftProfile, pref: FeelPref): number {
  const text = `${shaft.feel} ${shaft.bendProfile} ${shaft.notes}`.toLowerCase();
  const tip = STIFF_RANK[shaft.tipStiffness];
  if (pref === "soft") {
    let s = tip <= 1 ? 1 : tip === 2 ? 0.45 : 0.15;
    if (/soft|smooth|lively|active tip|easy load/.test(text)) s += 0.2;
    if (/boardy|firm|minimal tip/.test(text)) s -= 0.25;
    return clamp(s, 0, 1);
  }
  if (pref === "firm") {
    let s = tip >= 2 ? 1 : tip === 1 ? 0.5 : 0.2;
    if (/firm|boardy|stable|stiff tip|tour/.test(text)) s += 0.2;
    if (/soft|whip|very light/.test(text)) s -= 0.25;
    return clamp(s, 0, 1);
  }
  // balanced
  return tip === 1 || tip === 2 ? 0.9 : 0.55;
}

function tipNeed(inputs: ShaftFitterInputs): StiffnessZone {
  if (inputs.miss === "balloon" || inputs.transition === "quick" || inputs.tempo === "aggressive") {
    return inputs.clubHeadSpeedMph != null && inputs.clubHeadSpeedMph >= 110 ? "x-stiff" : "stiff";
  }
  if (inputs.miss === "knuckle" || inputs.tempo === "smooth") return "mid";
  if (inputs.headDesign === "compact-players" || inputs.headDesign === "fade-biased") return "stiff";
  if (inputs.headDesign === "high-moi" || inputs.headDesign === "unknown") return "mid";
  return "mid";
}

function scoreShaft(
  shaft: ShaftProfile,
  inputs: ShaftFitterInputs,
  targets: { launchRank: number; spinRank: number },
  weightWindow: { min: number; max: number },
): { score: number; reasons: string[]; watchouts: string[] } {
  const reasons: string[] = [];
  const watchouts: string[] = [];
  let score = 0;

  if (!shaft.categories.includes(inputs.category)) {
    return { score: -1, reasons, watchouts };
  }

  if (inputs.material !== "any" && shaft.material !== inputs.material) {
    return { score: -1, reasons, watchouts };
  }

  // Launch / spin proximity (0–30 each)
  const launchDelta = Math.abs(LAUNCH_RANK[shaft.launch] - targets.launchRank);
  const spinDelta = Math.abs(SPIN_RANK[shaft.spin] - targets.spinRank);
  const launchPts = clamp(30 - launchDelta * 10, 0, 30);
  const spinPts = clamp(30 - spinDelta * 10, 0, 30);
  score += launchPts + spinPts;
  if (launchDelta === 0) reasons.push(`${shaft.launch} launch matches target`);
  else if (launchDelta === 1) reasons.push(`Launch close (${shaft.launch})`);
  if (spinDelta === 0) reasons.push(`${shaft.spin} spin window`);
  else if (spinDelta === 1) reasons.push(`Spin close (${shaft.spin})`);

  // Tip / transition (0–20)
  const need = tipNeed(inputs);
  const tipDelta = Math.abs(STIFF_RANK[shaft.tipStiffness] - STIFF_RANK[need]);
  const tipPts = clamp(20 - tipDelta * 8, 0, 20);
  score += tipPts;
  if (tipDelta === 0) reasons.push(`Tip stiffness fits ${inputs.transition} transition`);
  if (inputs.miss === "balloon" && STIFF_RANK[shaft.tipStiffness] >= 2) {
    reasons.push("Firmer tip helps kill balloon");
  }
  if (inputs.miss === "knuckle" && STIFF_RANK[shaft.tipStiffness] <= 1) {
    reasons.push("More tip activity for knuckle / low flight");
  }

  // Weight (0–15)
  const wOverlap = weightOverlap(shaft, weightWindow);
  score += wOverlap * 15;
  if (wOverlap >= 0.7) {
    reasons.push(`Weight window ${shaft.weightMinG}–${shaft.weightMaxG}g fits build`);
  } else if (wOverlap < 0.35) {
    watchouts.push(`Weight ${shaft.weightMinG}–${shaft.weightMaxG}g may sit outside preferred band`);
  }

  // Feel (0–10)
  const feelPts = feelScore(shaft, inputs.feel) * 10;
  score += feelPts;
  if (feelPts >= 8) reasons.push(`Feel leans ${inputs.feel}`);

  // Head design synergy — skipped when unknown so clients who don't know CG aren't forced into a wrong bias
  if (inputs.headDesign !== "unknown") {
    if (
      inputs.headDesign === "low-spin" &&
      LAUNCH_RANK[shaft.launch] <= 1 &&
      (inputs.desiredLaunch === "unknown" || LAUNCH_RANK[inputs.desiredLaunch] >= 2)
    ) {
      score -= 6;
      watchouts.push("Low-spin head + very low shaft can get too flat — verify peak height");
    }
    if (inputs.headDesign === "high-moi" && LAUNCH_RANK[shaft.launch] >= 3 && STIFF_RANK[shaft.tipStiffness] <= 1) {
      score -= 8;
      watchouts.push("Forgiving head + soft high-launch shaft → balloon risk");
    }
    if (inputs.headDesign === "draw-biased" && STIFF_RANK[shaft.tipStiffness] === 0 && inputs.miss === "left") {
      score -= 7;
      watchouts.push("Draw head + soft tip with left miss — consider more tip stability");
    }
    if (inputs.headDesign === "compact-players" && STIFF_RANK[shaft.tipStiffness] >= 2) {
      score += 4;
      reasons.push("Stable tip pairs well with compact players heads");
    }
  }

  // Length / lie soft cues
  if (inputs.length === "long" && shaft.weightMinG >= weightWindow.min) {
    score += 2;
  }
  if ((inputs.category === "iron" || inputs.category === "wedge") && inputs.lie !== "standard") {
    watchouts.push(`Lie is ${inputs.lie} — bend loft/lie on the machine; shaft ranks flight/feel only`);
  }

  // Prefer shafts with clearer coach notes when scores tie-ish
  if (shaft.notes.length > 40) score += 1;

  // Cap reasons
  const uniqReasons = [...new Set(reasons)].slice(0, 4);
  const uniqWatch = [...new Set(watchouts)].slice(0, 3);
  return { score, reasons: uniqReasons, watchouts: uniqWatch };
}

export function recommendShafts(
  inputs: ShaftFitterInputs,
  limit = 5,
): { recommendations: ShaftRecommendation[]; briefing: string[] } {
  const targets = resolveFlightTargets(inputs);
  const weightWindow = resolveWeightWindow(inputs);
  const head = getClubHead(inputs.headId);
  const briefing = [
    ...(head
      ? [`Head: ${head.brand} ${head.model} → treating as ${head.design.replace(/-/g, " ")} (${head.cgNote})`]
      : []),
    ...targets.notes,
    `Target flight band ~${(["low", "mid-low", "mid", "mid-high", "high"] as LaunchLevel[])[targets.launchRank]} launch / ${(["low", "mid-low", "mid", "mid-high", "high"] as SpinLevel[])[targets.spinRank]} spin`,
    `Preferred raw weight ~${Math.round(weightWindow.min)}–${Math.round(weightWindow.max)}g`,
  ];

  const scored: ShaftRecommendation[] = [];
  for (const shaft of SHAFT_CATALOGUE) {
    const { score, reasons, watchouts } = scoreShaft(shaft, inputs, targets, weightWindow);
    if (score < 0) continue;
    const midW = Math.round((shaft.weightMinG + shaft.weightMaxG) / 2);
    scored.push({
      shaft,
      score,
      reasons: reasons.length ? reasons : ["Fits category and general flight window"],
      watchouts,
      suggestedFlex: suggestFlexLabel(inputs, shaft),
      suggestedWeightG: `${shaft.weightMinG}–${shaft.weightMaxG}g (try ~${midW}g)`,
    });
  }

  scored.sort((a, b) => b.score - a.score || a.shaft.brand.localeCompare(b.shaft.brand));

  // Diversity: avoid 5 from the same family
  const picked: ShaftRecommendation[] = [];
  const familyCount = new Map<string, number>();
  for (const rec of scored) {
    const fam = `${rec.shaft.brand}-${rec.shaft.family}`;
    const n = familyCount.get(fam) ?? 0;
    if (n >= 2) continue;
    familyCount.set(fam, n + 1);
    picked.push(rec);
    if (picked.length >= limit) break;
  }

  // Fallback if diversity filtered too hard
  while (picked.length < Math.min(limit, scored.length)) {
    const next = scored.find((s) => !picked.includes(s));
    if (!next) break;
    picked.push(next);
  }

  return { recommendations: picked, briefing: [...new Set(briefing)].slice(0, 6) };
}
