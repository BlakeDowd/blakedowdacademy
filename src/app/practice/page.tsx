"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useStats } from "@/contexts/StatsContext";
import { useAuth } from "@/contexts/AuthContext";
import Link from "next/link";
import { Sparkles, Calendar, Clock, Home, Target, Flag, FlagTriangleRight, Check, CheckCircle2, PlayCircle, BookOpen, Apple, PersonStanding, Gamepad2, Crosshair, PenLine, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, ExternalLink, Download, X, RefreshCw, Pencil, File, Plus, Minus, BookHeart, Timer, ListOrdered, CircleDot, Slash } from "lucide-react";
import FeelLog from "@/components/feel/FeelLog";
import TeeShotSimulator from "@/components/practice/TeeShotSimulator";
import ApproachShotSimulator from "@/components/practice/ApproachShotSimulator";
import LocalSwingAnalyzer from "@/components/practice/LocalSwingAnalyzer";
import WedgeClockTool from "@/components/practice/WedgeClockTool";
import BallSelector from "@/components/practice/BallSelector";
import ShaftTools from "@/components/practice/ShaftTools";
import { HomePracticeHandicapCard } from "@/components/HomePracticeHandicapCard";
import RoutineBuilder from "@/components/routine/RoutineBuilder";
import { OFFICIAL_DRILLS, DESCRIPTION_BY_DRILL_ID, type DrillRecord } from "@/data/official_drills";
import DrillCard, { type FacilityType } from "@/components/DrillCard";
import { AIPlayerInsights } from "@/components/AIPlayerInsights";
import { DrillLibrary } from "@/components/DrillLibrary";
import { GuidedPracticeSession, type GuidedSessionDrill } from "@/components/GuidedPracticeSession";
import { finderTagBoost, getDrillFinderTagsMap, useDrillFinderTags } from "@/lib/drillFinderTags";
import { stableDrillKey } from "@/lib/drillPersonalBests";
import DrillBunnyVideo from "@/components/DrillBunnyVideo";
import { bunnyVideoIdFromLink } from "@/lib/bunnyStream";
import { WeekDayStrip } from "@/components/WeekDayStrip";
import { NutritionPlannerPanel } from "@/components/NutritionPlannerPanel";
import { getBenchmarkGoals } from "@/lib/benchmarkGoals";
import {
  fairwaysPossibleFor,
  roundTracksStat,
  roundsTrackingStat,
  sandSaveAttempts,
  upAndDownAttempts,
  type RoundStatKey,
} from "@/lib/roundStatTracking";
import { trackScreen } from "@/lib/appUsage";
import {
  fetchDrillsCatalogRows,
  fetchDrillRowById,
} from "@/lib/fetchDrillsCatalog";
import {
  COMBINE_TEST_CARDS,
  type CombineCategoryId,
} from "@/lib/combineTestsCatalog";
import { PracticeCombinePicker } from "@/components/combine/TestingForSelect";
import { FAVOURITE_DRILL_WEIGHT, drillInKeys, useDrillCollections } from "@/hooks/useDrillCollections";
import {
  buildAcademyCombinesLeaderboard,
  type CombineLeaderboardTestId,
} from "@/lib/academyCombinesLeaderboard";
import {
  isFreestyleFacilityPracticeType,
  practiceRowMarksScheduleComplete,
} from "@/lib/practiceActivity";

type RoundType = '9-hole' | '18-hole' | null;

interface DayPlan {
  dayIndex: number;
  dayName: string;
  selected: boolean;
  availableTime: number; // in minutes
  /** Local HH:MM — phone alert to open the app (optional). */
  alertTime?: string | null;
  selectedFacilities: FacilityType[]; // Multi-select
  roundType: RoundType;
  drills: Array<{
    id: string;
    title: string;
    category: string;
    estimatedMinutes: number;
    isSet?: boolean; // For recurring sets
    setCount?: number; // Number of times to repeat
    facility?: FacilityType; // Which facility this drill is for
    completed?: boolean; // Completion status
    xpEarned?: number; // XP earned for this drill
    isRound?: boolean; // Flag to identify round cards
    contentType?: 'video' | 'pdf' | 'text'; // Content type for display
    source?: string; // Source URL or content
    description?: string; // Description for text-based drills
    drill_id?: string; // Drill code for lookup (e.g. PUTT-GATE-001)
    pdf_url?: string; // PDF resource URL
    youtube_url?: string; // YouTube video URL
    video_url?: string; // Video URL (alias)
    levels?: Array<{ id: string; name: string; completed?: boolean }>; // Drill levels/checklist
    goal?: string; // Goal/Reps for this drill (merged / legacy)
    /** Tiered copy from `drills.goal_reps` when present — preferred for Daily Plan UI */
    goal_reps?: string;
    /** Catalog `xp_value` from `drills` — shown next to Goal/Reps */
    xp_value?: number;
    /** Set when this row was loaded from a `practice` table completion (one row per log). */
    practiceLogId?: string;
    isCombine?: boolean;
    combineHref?: string;
    combineLogType?: string;
  }>;
  date?: string; // Date this plan was generated
}

interface WeeklyPlan {
  [key: number]: DayPlan;
}

interface Drill {
  id: string;
  drill_id?: string;
  title: string;
  drill_name?: string; // Matches Supabase column drill_name
  category: string;
  sub_category?: string;
  focus?: string;
  estimatedMinutes: number;
  xpValue: number;
  /** Supabase `goal_reps` (tiered text) when present */
  goal_reps?: string;
  contentType?: 'video' | 'pdf' | 'text';
  source?: string;
  description?: string; // Matches Supabase column description
  video_url?: string;
  pdf_url?: string;
  youtube_url?: string;
  drill_levels?: any;
  levels?: Array<{ id: string; name: string; completed?: boolean }>;
  goal?: string;
  /** `drills.score_type` override, e.g. "makes/10" or "strokes: putts". */
  score_type?: string;
  isCombine?: boolean;
  combineHref?: string;
  combineLogType?: string;
}

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAY_ABBREVIATIONS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** Shared expand/collapse control for the five practice page sections. */
const PRACTICE_SECTION_TOGGLE_BTN =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white/90 shadow-sm transition hover:bg-stone-50/90";
const PRACTICE_SECTION_TOGGLE_ICON = "h-3.5 w-3.5 text-stone-500";

/** Catalog rows often omit duration; scheduling still needs a block length to fill slider time. */
const DEFAULT_DRILL_DURATION_MINUTES = 30;
const MIN_DRILL_SCHEDULE_BLOCK_MINUTES = 15;
const MAX_DRILLS_PER_FACILITY_SLOT = 48;
const GUIDED_SESSION_MAX_DRILLS = 12;
const GUIDED_SESSION_MIN_BLOCK_MINUTES = 5;

function durationMinutesForScheduling(drill: Drill): number {
  const n = Number((drill as { estimatedMinutes?: unknown }).estimatedMinutes);
  if (Number.isFinite(n) && n > 0) return Math.min(Math.round(n), 240);
  return DEFAULT_DRILL_DURATION_MINUTES;
}

/**
 * Prefer drills not yet scheduled in this block; randomize among ties so we don't repeat one drill.
 * `weightOf` makes some drills (the player's favourites) more likely to be picked.
 */
function pickDrillForRemainingTime(
  pool: Drill[],
  usedIds: Set<string>,
  minutesLeft: number,
  weightOf: (drill: Drill) => number = () => 1,
): { drill: Drill; est: number } | null {
  const fitting: { drill: Drill; est: number }[] = [];
  for (const drill of pool) {
    const est = durationMinutesForScheduling(drill);
    if (est > 0 && est <= minutesLeft) {
      fitting.push({ drill, est });
    }
  }
  if (fitting.length === 0) return null;
  const unused = fitting.filter((x) => !usedIds.has(x.drill.id));
  const pickFrom = unused.length > 0 ? unused : fitting;
  const weights = pickFrom.map((x) => Math.max(0, weightOf(x.drill)));
  let roll = Math.random() * weights.reduce((sum, w) => sum + w, 0);
  for (let i = 0; i < pickFrom.length; i++) {
    roll -= weights[i];
    if (roll < 0) return pickFrom[i];
  }
  return pickFrom[pickFrom.length - 1] ?? null;
}

/** Calendar date in the user's local timezone (matches `selected_date` / planner `date`). */
function toLocalDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDrillLevelsForPlan(
  raw: unknown
): Array<{ id: string; name: string; completed?: boolean }> | undefined {
  if (raw == null) return undefined;
  try {
    let parsed: unknown = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (typeof parsed === "string") parsed = JSON.parse(parsed);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const o = parsed as Record<string, unknown>;
      const vals = Object.values(o);
      if (vals.length > 0 && typeof vals[0] === "object" && vals[0] != null) {
        parsed = vals;
      } else if (vals.some((v) => typeof v === "string" && String(v).trim())) {
        // e.g. { "Beginner": "…", "Intermediate": "…", "Advanced": "…" } from manual DB/JSON edits
        parsed = Object.entries(o)
          .filter(([, v]) => typeof v === "string" && String(v).trim())
          .map(([k, v], idx) => ({
            id: `level-${idx}`,
            name: `${k}: ${String(v).trim()}`,
          }));
      }
    }
    if (!Array.isArray(parsed) || parsed.length === 0) return undefined;
    return parsed.map((level: { id?: string; name?: string } | string, idx: number) => ({
      id: (typeof level === "object" && level?.id) || `level-${idx}`,
      name:
        (typeof level === "object" && (level as { name?: string }).name) || String(level),
      completed: typeof level === "object" && (level as { completed?: boolean }).completed === true,
    }));
  } catch {
    if (typeof raw === "string" && raw.trim().length > 0) {
      return [{ id: "level-0", name: raw.trim() }];
    }
    return undefined;
  }
}

/** When `goal` is empty in DB, join level names (Beginner/Intermediate/Advanced) for display. */
function goalTextFromDrillLevelsRaw(raw: unknown): string {
  const parsed = parseDrillLevelsForPlan(raw);
  if (!parsed?.length) return "";
  return parsed
    .map((l) => l.name)
    .join("\n")
    .trim();
}

function resolvedGoalForPlanFromCatalog(
  full: Record<string, unknown> | undefined,
  cat: Drill | undefined
): string {
  if (full) {
    const gr = full.goal_reps;
    if (gr != null && String(gr).trim()) return String(gr).trim();
    const fg = full.goal;
    if (fg != null && String(fg).trim()) return String(fg).trim();
    const fromLv = goalTextFromDrillLevelsRaw(full.drill_levels);
    if (fromLv) return fromLv;
  }
  const catGr = cat && (cat as { goal_reps?: string }).goal_reps;
  if (catGr != null && String(catGr).trim()) return String(catGr).trim();
  if (cat?.goal != null && String(cat.goal).trim()) return String(cat.goal).trim();
  if (cat && (cat as { drill_levels?: unknown }).drill_levels != null) {
    const fromCatLv = goalTextFromDrillLevelsRaw(
      (cat as { drill_levels?: unknown }).drill_levels
    );
    if (fromCatLv) return fromCatLv;
  }
  return "";
}

/** user_drills + swap/replace can leave ids that are not the Supabase row id; try all for catalog match. */
function catalogLookupKeysForPlanRow(row: { id: string; drill_id?: string }): string[] {
  const keys: string[] = [];
  if (row.drill_id != null && String(row.drill_id).trim()) {
    keys.push(String(row.drill_id).trim());
  }
  const id = String(row.id);
  const swapped = id.match(/^swapped-\d+-\d+-\d+-(.+)$/i);
  if (swapped?.[1]) keys.push(String(swapped[1]).trim());
  if (id && !id.startsWith("swapped-") && !id.startsWith("p-") && !id.startsWith("freestyle-") && !id.startsWith("round-") && !id.startsWith("mental-")) {
    keys.push(id);
  }
  return [...new Set(keys.filter(Boolean))];
}

function parseCatalogXp(v: unknown): number | undefined {
  if (v == null || v === "") return undefined;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.round(n);
}

function mergeDrillMapEntry(
  existing: unknown,
  incoming: Record<string, unknown>
): Record<string, unknown> {
  return existing && typeof existing === "object"
    ? { ...(existing as Record<string, unknown>), ...incoming }
    : { ...incoming };
}

/** `user_drills.drill_id` and planner rows are often the human code (e.g. PUTT-GATE-001), not the UUID. */
function buildDrillDetailsMap(
  allDrillsData: unknown[] | null | undefined
): Record<string, unknown> {
  const drillDetailsMap: Record<string, unknown> = {};
  if (typeof OFFICIAL_DRILLS !== "undefined") {
    OFFICIAL_DRILLS.forEach((drill: { id?: string; drill_id?: string; drill_name?: string; title?: string }) => {
      if (drill.id) drillDetailsMap[drill.id] = mergeDrillMapEntry(drillDetailsMap[drill.id], drill as unknown as Record<string, unknown>);
      if (drill.drill_id != null && String(drill.drill_id).trim()) {
        const c = String(drill.drill_id).trim();
        drillDetailsMap[c] = mergeDrillMapEntry(drillDetailsMap[c], drill as unknown as Record<string, unknown>);
      }
      const name = drill.drill_name ?? drill.title;
      if (name) {
        const key = String(name).toLowerCase().trim();
        drillDetailsMap[key] = mergeDrillMapEntry(drillDetailsMap[key], drill as unknown as Record<string, unknown>);
      }
    });
  }
  (allDrillsData as unknown[] | undefined)?.forEach((d) => {
    const drill = d as Record<string, unknown>;
    if (drill.id) drillDetailsMap[String(drill.id)] = mergeDrillMapEntry(drillDetailsMap[String(drill.id)], drill);
    if (drill.drill_id != null && String(drill.drill_id).trim()) {
      const c = String(drill.drill_id).trim();
      drillDetailsMap[c] = mergeDrillMapEntry(drillDetailsMap[c], drill);
    }
    const name = drill.drill_name ?? drill.title;
    if (name) {
      const key = String(name).toLowerCase().trim();
      drillDetailsMap[key] = mergeDrillMapEntry(drillDetailsMap[key], drill);
    }
  });
  return drillDetailsMap;
}

function findDrillInDetailsMap(
  map: Record<string, unknown>,
  row: { id: string; drill_id?: string; isCombine?: boolean }
): Record<string, unknown> | undefined {
  if (row.isCombine) return undefined;
  for (const k of catalogLookupKeysForPlanRow(row)) {
    if (k && map[k]) return map[k] as Record<string, unknown>;
  }
  for (const k of catalogLookupKeysForPlanRow(row)) {
    if (!k) continue;
    const lo = k.toLowerCase();
    for (const mk of Object.keys(map)) {
      if (mk.toLowerCase() === lo) return map[mk] as Record<string, unknown>;
    }
  }
  return undefined;
}

/** Fills goal/levels for localStorage-only or stale rows. Never replaces a non-empty goal with an empty string. */
function enrichWeeklyPlanFromDrillMap(plan: WeeklyPlan, map: Record<string, unknown>): void {
  for (let di = 0; di <= 6; di++) {
    const day = plan[di];
    if (!day?.drills?.length) continue;
    for (let ri = 0; ri < day.drills.length; ri++) {
      const row = day.drills[ri];
      if (row.isCombine) continue;
      const hit = findDrillInDetailsMap(map, row);
      if (!hit) continue;
      const gResolved = resolvedGoalForPlanFromCatalog(hit, undefined);
      const currentG = row.goal != null && String(row.goal).trim() ? String(row.goal).trim() : "";
      const g =
        gResolved != null && String(gResolved).trim()
          ? String(gResolved).trim()
          : currentG;

      let nextLevels = row.levels;
      if (hit.drill_levels != null) {
        const parsed = parseDrillLevelsForPlan(hit.drill_levels);
        if (parsed && parsed.length > 0) {
          const done = new Map(
            (row.levels || []).filter((l) => l.completed).map((l) => [l.id, true] as const)
          );
          nextLevels = parsed.map((l) => ({
            ...l,
            completed: done.get(l.id) ? true : l.completed,
          }));
        }
      }
      const sameLevels =
        JSON.stringify(nextLevels ?? null) === JSON.stringify(row.levels ?? null);
      const gr =
        hit.goal_reps != null && String(hit.goal_reps).trim()
          ? String(hit.goal_reps).trim()
          : undefined;
      const xpV = parseCatalogXp(hit.xp_value);
      const goalRepsMatch =
        (row.goal_reps ?? "") === (gr ?? "");
      const xpMatch = row.xp_value === xpV || (xpV === undefined && row.xp_value === undefined);

      if (g === currentG && sameLevels && goalRepsMatch && xpMatch) continue;
      day.drills[ri] = {
        ...row,
        goal: g,
        levels: nextLevels,
        ...(gr !== undefined ? { goal_reps: gr } : {}),
        ...(xpV !== undefined ? { xp_value: xpV } : {}),
      };
    }
  }
}

/**
 * Weekly planner slots are keyed 0–6 (Mon–Sun). localStorage kept slider state without a week id,
 * so "Tuesday" could show last week's 55m. Reset slots whose `date` is missing or not in this week.
 */
function sanitizeWeeklyPlanToCurrentWeek(plan: WeeklyPlan, weekMonday: Date): void {
  const weekStartStr = toLocalDateString(weekMonday);
  const sunday = new Date(weekMonday);
  sunday.setDate(weekMonday.getDate() + 6);
  const weekEndStr = toLocalDateString(sunday);

  for (let idx = 0; idx <= 6; idx++) {
    const day = plan[idx];
    if (!day) continue;

    const ds = day.date;
    const inWeek = !!(ds && ds >= weekStartStr && ds <= weekEndStr);
    if (inWeek) continue;

    const slotDate = new Date(weekMonday);
    slotDate.setDate(weekMonday.getDate() + idx);
    plan[idx] = {
      dayIndex: idx,
      dayName: DAY_NAMES[idx],
      selected: false,
      availableTime: 0,
      selectedFacilities: [],
      roundType: null,
      drills: [],
      date: toLocalDateString(slotDate),
    };
  }
}

// Map Stats categories to Drill categories
const categoryMapping: Record<string, string[]> = {
  'Putting': ['Putting'],
  'Driving': ['Driving', 'Tee'],
  'Short Game': ['Short Game', 'Wedge Play', 'Chipping', 'Bunkers'],
  'Approach': ['Irons', 'Skills', 'Full Swing'],
  'Sand Play': ['Short Game', 'Wedge Play', 'Bunkers'],
  'Chipping': ['Short Game', 'Wedge Play', 'Chipping'],
  'Irons': ['Irons', 'Skills', 'Full Swing'],
  'Wedges': ['Wedge Play', 'Skills'],
  'Bunkers': ['Short Game', 'Wedge Play', 'Bunkers'],
  'Mental/Strategy': ['Mental Game', 'Skills', 'Strategy'],
};

// Map facility types to compatible drill categories and sub-categories
interface CategoryFilter {
  category: string;
  sub_category?: string;
  focus?: string;
}

const facilityDrillMapping: Record<FacilityType, CategoryFilter[]> = {
  'Driving': [{ category: 'Driving' }, { category: 'Tee' }],
  'Irons': [{ category: 'Irons' }], // Only map to Irons
  'Wedges': [{ category: 'Wedges' }, { category: 'Wedge Play' }],
  'Chipping': [{ category: 'Chipping' }, { category: 'Short Game' }],
  'Bunkers': [{ category: 'Bunkers' }, { category: 'Short Game' }],
  'Putting': [{ category: 'Putting' }],
  'Mental/Strategy': [{ category: 'Mental Game' }, { category: 'Strategy' }],
  'On-Course': [{ category: 'On Course' }, { category: 'On-Course' }],
};

// XP Tiering based on Pillar
const pillarXPTiering: Record<string, number> = {
  'Skills': 50,
  'Wedge Play': 75,
  'Putting': 50,
  'Driving': 75,
  'Tee': 75,
  'Irons': 60,
  'Full Swing': 60,
  'Short Game': 60,
  'Chipping': 60,
  'Bunkers': 60,
  'On-Course': 500, // High XP for on-course practice
  'Mental Game': 100, // Higher XP for mental game
  'Strategy': 100,
};

// Facility display info
const facilityInfo: Record<FacilityType, { label: string; icon: any }> = {
  'Driving': { label: 'Driving', icon: Target },
  'Irons': { label: 'Irons', icon: Target },
  'Wedges': { label: 'Wedges', icon: Flag },
  'Chipping': { label: 'Chipping', icon: Flag },
  'Bunkers': { label: 'Bunkers', icon: FlagTriangleRight },
  'Putting': { label: 'Putting', icon: Flag },
  'Mental/Strategy': { label: 'Mental/Strategy', icon: BookOpen },
  'On-Course': { label: 'On-Course', icon: FlagTriangleRight },
};

// All facility types (excluding On-Course, handled separately in UI)
const ALL_FACILITIES: FacilityType[] = ['Driving', 'Irons', 'Wedges', 'Chipping', 'Bunkers', 'Putting', 'Mental/Strategy'];

type PlannerCombineTask = {
  id: string;
  title: string;
  category: string;
  estimatedMinutes: number;
  href: string;
  logType?: string;
};

const COMBINE_CATEGORY_TO_PLANNER_CATEGORY: Record<CombineCategoryId, string> = {
  Putting: "Putting",
  Chipping: "Chipping",
  Wedges: "Wedges",
  Irons: "Irons",
  "Tee Shot": "Driving",
  Bunkers: "Bunkers",
};

const COMBINE_HREF_TO_LOG_TYPE: Record<string, string> = {
  "/practice/strike-and-speed-control-test": "strike_speed_control",
  "/practice/start-line-and-speed-control-test": "start_line_speed_test",
  "/practice/flop-shot-combine": "flop_shot",
  "/practice/standard-chipping-combine": "chipping",
  "/practice/survival-20": "survival_20",
  "/practice/3-strikes-wedge-challenge": "three_strikes",
  "/practice/iron-precision-protocol": "iron_precision_protocol",
  "/practice/iron-face-control-protocol": "iron_face_control",
  "/practice/approach-shot-simulator": "approach_shot_sim",
  "/practice/iron-safe-side": "iron_safe_side",
  "/practice/iron-fade-vs-draw": "iron_fade_draw",
  "/practice/bunker-proximity-protocol": "bunker_protocol",
  "/practice/tee-shot-hazard": "tee_shot_hazard",
  "/practice/driver-flight-test": "driver_flight_control",
  "/practice/bunker-lies": "bunker_lies",
  "/combines/iron-skills": "iron_skills",
};

const COMBINE_HREF_TO_LEADERBOARD_TEST: Partial<Record<string, CombineLeaderboardTestId>> = {
  "/practice/iron-precision-protocol": "ironPrecisionProtocol",
  "/practice/6ft-aimpoint-combine": "aimpoint_6ft_combine",
  "/practice/8-20ft-aimpoint-combine": "slope_mid_20ft",
  "/practice/aimpoint-long-range-2040": "aimpoint_long_40ft",
  "/practice/chipping-combine-9": "chipping_combine_9",
  "/practice/wedge-lateral-9": "wedge_lateral_9",
  "/practice/putting-test": "puttingCombine",
  "/practice/putting-test-9": "puttingTest9Holes",
  "/practice/putting-test-3-6ft": "puttingTest3To6ft",
  "/practice/putting-test-8-20ft": "puttingTest8To20",
  "/practice/putting-test-20-40ft": "puttingTest20To40",
  "/practice/flop-shot-combine": "flop_shot",
  "/practice/standard-chipping-combine": "chipping",
  "/practice/survival-20": "survival_20",
  "/practice/iron-face-control-protocol": "iron_face_control",
  "/practice/approach-shot-simulator": "approach_shot_sim",
  "/practice/iron-safe-side": "iron_safe_side",
  "/practice/iron-fade-vs-draw": "iron_fade_draw",
  "/practice/3-strikes-wedge-challenge": "three_strikes",
  "/practice/bunker-proximity-protocol": "bunker_protocol",
  "/practice/tee-shot-hazard": "tee_shot_hazard",
  "/practice/driver-flight-test": "driver_flight_control",
  "/practice/bunker-lies": "bunker_lies",
};

const COMBINE_HREF_TO_EST_MINUTES: Record<string, number> = {
  "/practice/putting-test": 30,
  "/practice/putting-test-9": 20,
  "/practice/putting-test-3-6ft": 20,
  "/practice/putting-test-8-20ft": 20,
  "/practice/putting-test-20-40ft": 20,
  "/practice/6ft-aimpoint-combine": 15,
  "/practice/8-20ft-aimpoint-combine": 20,
  "/practice/aimpoint-long-range-2040": 20,
  "/practice/strike-and-speed-control-test": 15,
  "/practice/start-line-and-speed-control-test": 15,
  "/practice/chipping-combine-9": 20,
  "/practice/flop-shot-combine": 15,
  "/practice/standard-chipping-combine": 15,
  "/practice/low-chip-combine": 15,
  "/practice/wedge-lateral-9": 20,
  "/practice/survival-20": 20,
  "/practice/3-strikes-wedge-challenge": 15,
  "/practice/iron-precision-protocol": 20,
  "/practice/iron-face-control-protocol": 20,
  "/practice/approach-shot-simulator": 20,
  "/practice/iron-safe-side": 15,
  "/practice/iron-fade-vs-draw": 15,
  "/practice/bunker-proximity-protocol": 15,
  "/combines/iron-skills": 20,
  "/practice/tee-shot-dispersion-combine": 20,
  "/practice/tee-shot-hazard": 20,
  "/practice/driver-flight-test": 5,
  "/practice/bunker-9-hole-challenge": 20,
  "/practice/bunker-lies": 20,
};

const PLANNER_COMBINE_TASKS: PlannerCombineTask[] = COMBINE_TEST_CARDS.map((card) => ({
  id: `combine:${card.id}`,
  title: card.label,
  category: COMBINE_CATEGORY_TO_PLANNER_CATEGORY[card.category],
  estimatedMinutes: COMBINE_HREF_TO_EST_MINUTES[card.href] ?? 20,
  href: card.href,
  logType: COMBINE_HREF_TO_LOG_TYPE[card.href],
}));

function toPlannerCombineDrill(task: PlannerCombineTask): Drill {
  return {
    id: task.id,
    drill_id: task.id,
    title: task.title,
    category: task.category,
    estimatedMinutes: task.estimatedMinutes,
    xpValue: task.estimatedMinutes * 10,
    isCombine: true,
    combineHref: task.href,
    combineLogType: task.logType,
    description: "Complete and submit this combine to auto-complete the planner task.",
  };
}

function plannerCombineFromDrillId(drillId: string | null | undefined): PlannerCombineTask | null {
  if (!drillId) return null;
  return PLANNER_COMBINE_TASKS.find((c) => c.id === drillId) ?? null;
}

import { logActivity } from "@/lib/activity";
import { addProfileXp } from "@/lib/addProfileXp";
import { awardDrawTickets, awardPracticeDrawMinutes } from "@/lib/practiceDrawTickets";

async function updateUserXP(userId: string, points: number): Promise<void> {
  await addProfileXp(userId, points);
}

export default function PracticePage() {
  const { rounds, refreshPracticeSessions, refreshDrills, practiceLogs, practiceSessions, loading: statsLoading } = useStats();
  const { user, refreshUser } = useAuth();
  const { favourites: favouriteDrills } = useDrillCollections();
  useDrillFinderTags(); // load coach finder tags for guided "Find practice"
  const drillWeight = (d: Drill) => (drillInKeys(favouriteDrills, d) ? FAVOURITE_DRILL_WEIGHT : 1);
  const [weeklyPlan, setWeeklyPlan] = useState<WeeklyPlan>({});
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [drills, setDrills] = useState<Drill[]>([]);
  /** Raw Supabase rows (keyed by id + drill_id) so weekly plan can resync goal/levels after CSV edits. */
  const drillCatalogRowsByKeyRef = useRef<Map<string, Record<string, unknown>>>(new Map());
  const [mostNeededCategory, setMostNeededCategory] = useState<string>('Putting');
  /** Areas below target from round stats, weakest first (guided "use my stats" sessions). */
  const [statsAreaRanking, setStatsAreaRanking] = useState<FacilityType[]>(['Putting']);
  const [generatedPlan, setGeneratedPlan] = useState<WeeklyPlan | null>(null);
  const [xpNotification, setXpNotification] = useState<{ show: boolean; amount: number }>({ show: false, amount: 0 });
  const [drawNotification, setDrawNotification] = useState<{
    show: boolean;
    ticketsAwarded: number;
    ticketsTotal: number;
    minutesToNext: number;
    prize: string | null;
  }>({ show: false, ticketsAwarded: 0, ticketsTotal: 0, minutesToNext: 60, prize: null });
  const [expandedDrill, setExpandedDrill] = useState<string | null>(null); // Track which drill is expanded
  const [durationModal, setDurationModal] = useState<{ open: boolean; facility: FacilityType | null }>({ open: false, facility: null });
  const [onCourseConfirm, setOnCourseConfirm] = useState<{
    open: boolean;
    holes: number;
    label: string;
  }>({
    open: false,
    holes: 9,
    label: "",
  });
  const [clearDrillConfirm, setClearDrillConfirm] = useState<{
    open: boolean;
    dayIndex: number | null;
    drillIndex: number | null;
    drillTitle: string;
  }>({
    open: false,
    dayIndex: null,
    drillIndex: null,
    drillTitle: '',
  });
  const [totalPracticeMinutes, setTotalPracticeMinutes] = useState<number>(0);
  const [scheduleExpanded, setScheduleExpanded] = useState<boolean>(true); // Weekly schedule expanded state
  const [openTool, setOpenTool] = useState<"planner" | "insights" | "library" | "combine" | "fuel" | "feel" | "arcade" | "approach" | "analyzer" | "wedge-clock" | "ball-selector" | "shaft-identifier" | "routine" | null>(null);
  useEffect(() => {
    if (openTool) trackScreen(`practice-${openTool}`);
  }, [openTool]);
  /** `?plan=library&drill=KEY` (coach assignment links) opens that drill in the Drill Library. */
  const [libraryDrillKey, setLibraryDrillKey] = useState<string | null>(null);
  const weeklyScheduleRef = useRef<HTMLDivElement>(null);
  const combineTestsRef = useRef<HTMLDivElement>(null);
  const drillLibraryRef = useRef<HTMLDivElement>(null);
  const nutritionPlannerRef = useRef<HTMLDivElement>(null);
  // SINGLE DAY VIEW: Initialize to today's day index
  const getTodayDayIndex = () => {
    const today = new Date();
    const dayOfWeek = today.getDay();
    return dayOfWeek === 0 ? 6 : dayOfWeek - 1; // Convert Sunday=0 to Monday=0
  };
  const [currentDayView, setCurrentDayView] = useState<number>(getTodayDayIndex()); // Current day index for single-day view (0-6, Monday-Sunday)
  const [viewMode, setViewMode] = useState<'day' | 'weekly'>('day'); // Toggle between Day View and Weekly Summary
  const scheduleWeekMonday = useMemo(() => {
    const today = new Date();
    const monday = new Date(today);
    monday.setDate(today.getDate() - getTodayDayIndex());
    monday.setHours(0, 0, 0, 0);
    return monday;
  }, []);
  const scheduleDayStatus = useMemo(
    () =>
      Array.from({ length: 7 }, (_, idx) => {
        const drills = weeklyPlan[idx]?.drills ?? [];
        return { count: drills.length, allDone: drills.length > 0 && drills.every((d) => d?.completed) };
      }),
    [weeklyPlan]
  );
  const scheduleWeekTotals = useMemo(() => {
    let total = 0;
    let done = 0;
    for (let idx = 0; idx < 7; idx++) {
      const drills = weeklyPlan[idx]?.drills ?? [];
      total += drills.length;
      done += drills.filter((d) => d?.completed).length;
    }
    return { total, done };
  }, [weeklyPlan]);
  const [swappingDrill, setSwappingDrill] = useState<{ dayIndex: number; drillIndex: number } | null>(null); // Track which drill is being swapped
  const [swapSuccess, setSwapSuccess] = useState<{ dayIndex: number; drillIndex: number } | null>(null); // Track successful swap for feedback
  const [expandedScheduleDrill, setExpandedScheduleDrill] = useState<{ dayIndex: number; drillIndex: number } | null>(null); // Track expanded drill in schedule
  const [expandedWeeklyDrill, setExpandedWeeklyDrill] = useState<{ dayIndex: number; drillIndex: number } | null>(null); // Track expanded drill in weekly view
  const [youtubeModal, setYoutubeModal] = useState<{ open: boolean; url: string }>({ open: false, url: '' }); // YouTube modal state
  const [combineCategoryTab, setCombineCategoryTab] = useState<CombineCategoryId>("Putting");

  const scoringByDrillKey = useMemo(() => {
    const out = new Map<string, { scoreType: string | null; focus: string | null }>();
    for (const d of drills) {
      const entry = { scoreType: d.score_type ?? null, focus: d.focus || null };
      out.set(d.id, entry);
      if (d.drill_id) out.set(d.drill_id, entry);
    }
    return out;
  }, [drills]);

  const combineBestByPlannerDrillId = useMemo(() => {
    const out = new Map<string, string>();
    if (!user?.id) return out;

    const profileMap = new Map<string, { full_name?: string; preferred_icon_id?: string; xp?: number }>();
    profileMap.set(user.id, { full_name: "You" });

    for (const task of PLANNER_COMBINE_TASKS) {
      const leaderboardTest = COMBINE_HREF_TO_LEADERBOARD_TEST[task.href];
      if (leaderboardTest) {
        const rows = buildAcademyCombinesLeaderboard(
          leaderboardTest,
          practiceSessions,
          practiceLogs,
          profileMap,
          "allTime",
          user.id,
        );
        const mine = rows.find((r) => r.userId === user.id);
        if (mine?.scoreDisplay) out.set(task.id, mine.scoreDisplay);
        continue;
      }

      if (task.logType) {
        const best = (practiceLogs || [])
          .filter(
            (r: any) =>
              r?.user_id === user.id &&
              String(r?.log_type ?? "").trim().toLowerCase() === task.logType?.toLowerCase(),
          )
          .map((r: any) => Number(r?.score ?? r?.total_points))
          .filter((n: number) => Number.isFinite(n))
          .sort((a: number, b: number) => b - a)[0];
        if (Number.isFinite(best)) out.set(task.id, `${Math.round(best)} pts`);
      }
    }

    return out;
  }, [practiceLogs, practiceSessions, user?.id]);

  // Name editing state
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);
  
  // Force full_name: Fetch from profiles.full_name ONLY
  // Use state + useEffect to avoid hydration mismatch (user loads client-side only)
  const [userName, setUserName] = useState('');
  useEffect(() => {
    if (user?.fullName) {
      setUserName(user.fullName);
    } else if (user?.email) {
      setUserName(user.email);
    } else {
      setUserName('');
    }
  }, [user?.fullName, user?.email]);

  /** Home shortcuts: open weekly schedule or combine tests and scroll into view. */
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const plan = params.get("plan");
    if (plan !== "schedule" && plan !== "combine" && plan !== "library" && plan !== "fuel" && plan !== "insights") return;

    let scrollTimer: number | undefined;

    if (plan === "schedule") {
      const dayParam = Number(params.get("day"));
      const hasDay = params.has("day") && Number.isInteger(dayParam) && dayParam >= 0 && dayParam <= 6;
      setScheduleExpanded(true);
      setViewMode("day");
      setCurrentDayView(hasDay ? dayParam : getTodayDayIndex());
      scrollTimer = window.setTimeout(() => {
        weeklyScheduleRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 200);
    }

    if (plan === "combine") {
      setOpenTool("combine");
      scrollTimer = window.setTimeout(() => {
        combineTestsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 200);
    }

    if (plan === "library") {
      setOpenTool("library");
      setLibraryDrillKey(params.get("drill"));
      scrollTimer = window.setTimeout(() => {
        drillLibraryRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 200);
    }

    if (plan === "insights") {
      setOpenTool("insights");
      scrollTimer = window.setTimeout(() => {
        document.getElementById("coach-insights-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 200);
    }

    if (plan === "fuel") {
      setOpenTool("fuel");
      scrollTimer = window.setTimeout(() => {
        nutritionPlannerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 200);
    }

    return () => {
      if (scrollTimer != null) window.clearTimeout(scrollTimer);
    };
  }, []);
  
  // Handle name editing
  const handleEditName = () => {
    setEditedName(userName);
    setIsEditingName(true);
  };
  
  const handleSaveName = async () => {
    if (!user?.id || !editedName.trim()) {
      setIsEditingName(false);
      return;
    }

    const newName = editedName.trim();
    setIsSavingName(true);
    
    try {
      // Update in Supabase using full_name (snake_case) to match database schema
      // Force: ONLY use full_name column
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      
      // Update the specific user's profile using their auth.uid() as the id
      const { data, error } = await supabase
        .from('profiles')
        .update({ full_name: newName })
        .eq('id', user.id)
        .select();

      if (error && (error.code === 'PGRST116' || error.message?.includes('No rows'))) {
        // Create profile if it doesn't exist
        const { error: createError } = await supabase
          .from('profiles')
          .insert({
            id: user.id,
            full_name: newName,
            created_at: new Date().toISOString(),
          })
          .select();
        
        if (createError) {
          console.error('Error creating profile:', createError);
          alert('Failed to create profile. Please try again.');
          setIsSavingName(false);
          return;
        }
      } else if (error) {
        console.error('Error updating full_name:', error);
        alert(`Failed to update name: ${error.message || 'Unknown error'}`);
        setIsSavingName(false);
        return;
      }

      // Refresh user context to sync across app
      if (refreshUser) {
        await refreshUser();
      }
      
      setIsEditingName(false);
      window.location.reload(); // Force refresh to update name everywhere
    } catch (error) {
      console.error('Error saving name:', error);
      alert('Failed to update name. Please try again.');
    } finally {
      setIsSavingName(false);
    }
  };
  
  const handleCancelEdit = () => {
    setIsEditingName(false);
    setEditedName('');
  };
  
  /** Freestyle practice: max logged minutes per calendar day (XP matches academy: 10 XP per 10 min). */
  const FREESTYLE_DAILY_CAP_MINUTES = 10 * 60;

  const freestyleDurationOptions: number[] = [15, 30, 45, 60, 90, 120];

  const freestyleXpForMinutes = (minutes: number) => Math.floor(minutes / 10) * 10;

  /** On-course freestyle rounds: 15 minutes and XP scaled per hole played. */
  const ON_COURSE_MINUTES_PER_HOLE = 15;
  const ON_COURSE_MIN_HOLES = 1;
  const ON_COURSE_MAX_HOLES = 18;
  const ON_COURSE_HOLE_PRESETS = [1, 3, 6, 9, 12, 15, 18] as const;

  const onCourseMinutesForHoles = (holes: number) => holes * ON_COURSE_MINUTES_PER_HOLE;

  const closeOnCourseConfirm = () => {
    setOnCourseConfirm({ open: false, holes: 9, label: "" });
  };

  const clampOnCourseHoles = (holes: number) =>
    Math.min(ON_COURSE_MAX_HOLES, Math.max(ON_COURSE_MIN_HOLES, Math.round(holes)));

  // Initialize weekly plan and load from database (DATA JOIN: practice table + drills table)
  useEffect(() => {
    const loadWeeklySchedule = async () => {
      if (typeof window === 'undefined' || !user?.id) {
        // Initialize to empty - no days selected by default
        setWeeklyPlan({});
        return;
      }

      try {
        // SIMPLIFY THE FETCH: Fetch from practice table first using .select('*')
        const { createClient } = await import("@/lib/supabase/client");
        const supabase = createClient();
        
        // Get current week's date range
        const today = new Date();
        const currentDay = today.getDay();
        const monday = new Date(today);
        monday.setDate(today.getDate() - (currentDay === 0 ? 6 : currentDay - 1));
        monday.setHours(0, 0, 0, 0);
        const sunday = new Date(monday);
        sunday.setDate(monday.getDate() + 6);
        sunday.setHours(23, 59, 59, 999);

        // SIMPLIFY THE FETCH: Fetch practice schedule from practice table (completed drills)
        const { data: practiceData, error } = await supabase
          .from('practice')
          .select('*')
          .eq('user_id', user.id)
          .gte('completed_at', monday.toISOString())
          .lte('completed_at', sunday.toISOString())
          .order('completed_at', { ascending: true });

        // FETCH PLANNED DRILLS from user_drills
        const weekStartLocal = toLocalDateString(monday);
        const weekEndLocal = toLocalDateString(sunday);

        const { data: userDrillsData } = await supabase
          .from('user_drills')
          .select('*')
          .eq('user_id', user.id)
          .gte('selected_date', weekStartLocal)
          .lte('selected_date', weekEndLocal);

        // FIX LINE 338: Handle error gracefully without crashing
        if (error) {
          console.warn('Practice schedule fetch warning:', error.message || 'Unknown error');
          // Continue with empty schedule instead of crashing
        }

        // Initialize plan structure from localStorage
        const loadedPlan: WeeklyPlan = {};
        if (typeof window !== 'undefined') {
          const savedPlans = localStorage.getItem('weeklyPracticePlans');
          if (savedPlans) {
            try {
              const parsedPlans = JSON.parse(savedPlans);
              if (Object.keys(parsedPlans).length > 0) {
                Object.assign(loadedPlan, parsedPlans);
              }
            } catch (e) {
              console.error('Error parsing localStorage plans:', e);
            }
          }
        }

        sanitizeWeeklyPlanToCurrentWeek(loadedPlan, monday);

        // Do NOT pre-populate all days - only load what's in the database or stay empty

        // Always load catalog: localStorage plans need goal/reps even with no practice/user_drills rows
        // this week; map must key by `drill_id` (e.g. PUTT-GATE-001), not just UUID, or lookups fail.
        const allDrillsData = await fetchDrillsCatalogRows();
        const drillDetailsMap: Record<string, any> = buildDrillDetailsMap(
          (allDrillsData as unknown[] | null | undefined) ?? []
        );

        // Add planned drills from user_drills to loadedPlan; merge practice completions
        if ((practiceData && practiceData.length > 0) || (userDrillsData && userDrillsData.length > 0)) {
          // Add planned drills from user_drills to loadedPlan
          if (userDrillsData && userDrillsData.length > 0) {
            userDrillsData.forEach((plannedDrill: any) => {
              const targetDate = new Date(plannedDrill.selected_date + 'T12:00:00');
              const dayOfWeek = targetDate.getDay();
              const dayIndex = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
              
              // Create day only when we have DB data for it (no pre-population)
              if (!loadedPlan[dayIndex]) {
                loadedPlan[dayIndex] = {
                  dayIndex,
                  dayName: DAY_NAMES[dayIndex],
                  selected: false,
                  availableTime: 0,
                  selectedFacilities: [],
                  roundType: null,
                  drills: [],
                  date: plannedDrill.selected_date,
                };
              }
              const dayPlan = loadedPlan[dayIndex];
              if (plannedDrill.selected_date) {
                dayPlan.date = plannedDrill.selected_date;
              }

              const combineTask = plannerCombineFromDrillId(plannedDrill.drill_id);
              if (combineTask) {
                const dayDrills = dayPlan.drills ?? [];
                const existingIndex = dayDrills.findIndex((d: any) => d?.id === combineTask.id);
                if (existingIndex === -1) {
                  dayPlan.selected = true;
                  dayPlan.drills = dayDrills;
                  dayPlan.drills.push({
                    ...toPlannerCombineDrill(combineTask),
                    completed: false,
                  });
                }
                return;
              }

              const drillDetails =
                drillDetailsMap[plannedDrill.drill_id] ??
                findDrillInDetailsMap(drillDetailsMap, {
                  id: String(plannedDrill.drill_id ?? ""),
                  drill_id: plannedDrill.drill_id,
                });

              if (drillDetails) {
                let levels = null;
                if (drillDetails.drill_levels) {
                  try {
                    levels = typeof drillDetails.drill_levels === 'string' 
                      ? JSON.parse(drillDetails.drill_levels)
                      : drillDetails.drill_levels;
                    if (Array.isArray(levels)) {
                      levels = levels.map((level: any, idx: number) => ({
                        id: level.id || `level-${idx}`,
                        name: level.name || level,
                        completed: false
                      }));
                    }
                  } catch (e) {
                    console.warn('Error parsing drill_levels:', e);
                  }
                }

                const dayDrills = dayPlan.drills ?? [];
                const existingIndex = dayDrills.findIndex((d: any) => d?.id === plannedDrill.drill_id);
                if (existingIndex === -1) {
                  dayPlan.selected = true;
                  dayPlan.drills = dayDrills;
                  const desc = (drillDetails.description && String(drillDetails.description).trim()) || DESCRIPTION_BY_DRILL_ID[plannedDrill.drill_id] || undefined;
                  const goalResolved = resolvedGoalForPlanFromCatalog(
                    drillDetails as Record<string, unknown>,
                    undefined
                  );
                  const goalStr = goalResolved ? goalResolved : undefined;
                  dayPlan.drills.push({
                    id: plannedDrill.drill_id,
                    drill_id: plannedDrill.drill_id,
                    title: drillDetails.drill_name ?? drillDetails.title ?? "Untitled",
                    category: drillDetails.category,
                    estimatedMinutes:
                      (drillDetails as any).estimated_minutes ??
                      drillDetails.estimatedMinutes ??
                      30,
                    completed: false,
                    pdf_url: drillDetails.pdf_url,
                    youtube_url: drillDetails.video_url ?? drillDetails.youtube_url,
                    video_url: drillDetails.video_url ?? drillDetails.youtube_url,
                    description: desc,
                    goal: goalStr,
                    levels: levels || undefined,
                  });
                }
              }
            });
          }

          // MAP THE DATA: Map practice data to weekly plan with cross-referenced drill data
          if (practiceData) {
            practiceData.forEach((practice: any) => {
            const practiceDate = new Date(practice.completed_at);
            const dayOfWeek = practiceDate.getDay();
            const dayIndex = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // Convert Sunday=0 to Monday=0
            const completedDateStr = toLocalDateString(practiceDate);
            const logIdEarly =
              practice.id !== undefined && practice.id !== null
                ? String(practice.id)
                : undefined;

            // Freestyle area logs are not roadmap drills — drop any earlier orphan cards.
            if (isFreestyleFacilityPracticeType(practice.type)) {
              const day = loadedPlan[dayIndex];
              if (day?.drills?.length && logIdEarly) {
                day.drills = day.drills.filter((d) => d?.practiceLogId !== logIdEarly);
              }
              return;
            }

            // Create day only when we have DB data for it (no pre-population)
            if (!loadedPlan[dayIndex]) {
              loadedPlan[dayIndex] = {
                dayIndex,
                dayName: DAY_NAMES[dayIndex],
                selected: false,
                availableTime: 0,
                selectedFacilities: [],
                roundType: null,
                drills: [],
                date: completedDateStr,
              };
            } else if (!loadedPlan[dayIndex].date || loadedPlan[dayIndex].date !== completedDateStr) {
              loadedPlan[dayIndex].date = completedDateStr;
            }

            // CROSS-REFERENCE: Prefer drill_id for matching (stable; spelling changes don't break old logs)
            let drillDetails: any = null;
            const matchId = practice.drill_id || practice.type;
            if (matchId) {
              drillDetails = drillDetailsMap[matchId] ?? drillDetailsMap[(matchId as string).toLowerCase().trim()];
            }
            if (!drillDetails) {
              const matchTitle = (practice.type || practice.drill_name || practice.title || '').toString().toLowerCase().trim();
              if (matchTitle) drillDetails = drillDetailsMap[matchTitle];
            }

            // MAP THE DATA: Parse drill_levels if it's a JSON string
            let levels = null;
            if (drillDetails?.drill_levels) {
              try {
                levels = typeof drillDetails.drill_levels === 'string' 
                  ? JSON.parse(drillDetails.drill_levels)
                  : drillDetails.drill_levels;
                if (Array.isArray(levels)) {
                  levels = levels.map((level: any, idx: number) => ({
                    id: level.id || `level-${idx}`,
                    name: level.name || level,
                    completed: level.completed || false
                  }));
                }
              } catch (e) {
                console.warn('Error parsing drill_levels:', e);
              }
            }

            // MAP THE DATA: Attach video_url, pdf_url, and drill_levels to drill object
            const generatedDrillId = drillDetails?.id || practice.drill_id || `practice-${practice.id}`;
            const drillTitle = drillDetails?.drill_name ?? drillDetails?.title ?? practice.drill_name ?? practice.type ?? practice.title ?? 'Practice Session';
            // `practice.completed` was never a real column — presence of completed_at / Completed Drill notes means done.
            const isCompleted = practiceRowMarksScheduleComplete(practice);
            const dayPlanRef = loadedPlan?.[dayIndex];
            const logId = logIdEarly;

            if (!dayPlanRef?.drills) return;

            // One UI row per `practice` row: update by log id, or merge into an unclaimed planned slot, or push.
            let existingDrillIndex = logId
              ? dayPlanRef.drills.findIndex((d) => d?.practiceLogId === logId)
              : -1;

            const applyRowFields = (idx: number) => {
              const row = dayPlanRef.drills[idx];
              // Never un-complete a planned row when a completion log is attached.
              row.completed = Boolean(row.completed) || isCompleted;
              if (logId) row.practiceLogId = logId;
              row.drill_id = generatedDrillId;
              if (levels) row.levels = levels;
              const g = drillDetails
                ? (() => {
                    const gResolved = resolvedGoalForPlanFromCatalog(
                      drillDetails as Record<string, unknown>,
                      undefined
                    );
                    const current = row.goal != null && String(row.goal).trim() ? String(row.goal).trim() : "";
                    return gResolved && String(gResolved).trim() ? String(gResolved).trim() : current;
                  })()
                : undefined;
              if (g) row.goal = g;
              if (drillDetails?.pdf_url || practice.pdf_url) {
                row.pdf_url = drillDetails?.pdf_url || practice.pdf_url;
              }
              if (drillDetails?.video_url || practice.youtube_url || practice.video_url) {
                row.youtube_url = drillDetails?.video_url || practice.youtube_url || practice.video_url;
              }
              if (drillDetails?.description != null) {
                row.description = drillDetails.description;
              }
            };

            if (existingDrillIndex >= 0) {
              applyRowFields(existingDrillIndex);
            } else {
              existingDrillIndex = dayPlanRef.drills.findIndex(
                (d) =>
                  !d?.practiceLogId &&
                  (d?.drill_id === generatedDrillId || d?.id === generatedDrillId)
              );
              if (existingDrillIndex >= 0) {
                applyRowFields(existingDrillIndex);
              } else {
                const pushGoal = drillDetails
                  ? (() => {
                      const gResolved = resolvedGoalForPlanFromCatalog(
                        drillDetails as Record<string, unknown>,
                        undefined
                      );
                      return gResolved && String(gResolved).trim() ? String(gResolved).trim() : undefined;
                    })()
                  : undefined;
                dayPlanRef.drills.push({
                  id: logId ? `p-${logId}` : generatedDrillId,
                  drill_id: generatedDrillId,
                  practiceLogId: logId,
                  title: drillTitle,
                  category: drillDetails?.category || practice.category || 'Practice',
                  estimatedMinutes:
                    (drillDetails as any)?.estimated_minutes ??
                    drillDetails?.estimatedMinutes ??
                    practice.estimatedMinutes ??
                    30,
                  completed: isCompleted,
                  pdf_url: drillDetails?.pdf_url || practice.pdf_url || undefined,
                  youtube_url:
                    drillDetails?.video_url || practice.youtube_url || practice.video_url || undefined,
                  description: drillDetails?.description || practice.description || undefined,
                  goal: pushGoal,
                  levels: levels || undefined,
                });
              }
            }
          });
        }
        }

        enrichWeeklyPlanFromDrillMap(loadedPlan, drillDetailsMap);

        if (typeof window !== 'undefined') {
          localStorage.setItem('weeklyPracticePlans', JSON.stringify(loadedPlan));
        }

        setWeeklyPlan(loadedPlan);
      } catch (error) {
        console.error('Error loading weekly schedule:', error);
        // Fallback to localStorage
        const savedPlans = localStorage.getItem('weeklyPracticePlans');
        if (savedPlans) {
          try {
            const parsedPlans = JSON.parse(savedPlans) as WeeklyPlan;
            const today = new Date();
            const currentDay = today.getDay();
            const mondayFb = new Date(today);
            mondayFb.setDate(today.getDate() - (currentDay === 0 ? 6 : currentDay - 1));
            mondayFb.setHours(0, 0, 0, 0);
            sanitizeWeeklyPlanToCurrentWeek(parsedPlans, mondayFb);
            if (typeof window !== 'undefined') {
              localStorage.setItem('weeklyPracticePlans', JSON.stringify(parsedPlans));
            }
            setWeeklyPlan(parsedPlans);
          } catch (e) {
            console.error('Error loading saved plans:', e);
          }
        }
      }
    };

    loadWeeklySchedule();
    const refresh = () => void loadWeeklySchedule();
    window.addEventListener("practiceActivityUpdated", refresh);
    window.addEventListener("drillsUpdated", refresh);
    return () => {
      window.removeEventListener("practiceActivityUpdated", refresh);
      window.removeEventListener("drillsUpdated", refresh);
    };
  }, [user?.id]);

  // Fetch drills from DB + merge with OFFICIAL_DRILLS (prefers server catalog so RLS cannot hide rows)
  useEffect(() => {
    let cancelled = false;

    const loadDrills = async () => {
      if (typeof window === 'undefined') return;
      try {
        const dbDrills = await fetchDrillsCatalogRows();

        if (cancelled) return;

        const dbById = new Map<string, any>();
        const dbByName = new Map<string, any>();
        if (dbDrills?.length) {
          dbDrills.forEach((d: any) => {
            dbById.set(d.id, d);
            const name = d.drill_name ?? d.title;
            if (name && String(name).trim()) dbByName.set(String(name).trim().toLowerCase(), d);
          });
        }

        const catalogKeyMap = new Map<string, Record<string, unknown>>();
        (dbDrills || []).forEach((row: Record<string, unknown>) => {
          if (row.id != null) catalogKeyMap.set(String(row.id), row);
          const code = row.drill_id;
          if (code != null && String(code).trim()) catalogKeyMap.set(String(code).trim(), row);
        });
        drillCatalogRowsByKeyRef.current = catalogKeyMap;

        const merged: Drill[] = OFFICIAL_DRILLS.map((d: any) => {
          const db = dbById.get(d.id) ?? dbById.get(d.drill_id) ?? ((d.title || d.drill_name) ? dbByName.get((d.drill_name ?? d.title ?? '').trim().toLowerCase()) : undefined);
          const desc = (db?.description && String(db.description).trim()) || (d.description && String(d.description).trim()) || '';
          const displayName = db?.drill_name ?? db?.title ?? d.drill_name ?? d.title;
          const dbXp =
            db != null
              ? parseCatalogXp((db as { xp_value?: unknown }).xp_value ?? (db as { xpValue?: unknown }).xpValue)
              : undefined;
          return {
            id: d.id,
            drill_id: (d as { drill_id?: string }).drill_id ?? (db as { drill_id?: string } | undefined)?.drill_id,
            title: displayName,
            drill_name: displayName,
            category: d.category,
            sub_category: '',
            focus: d.focus,
            estimatedMinutes: db?.estimated_minutes ?? db?.estimatedMinutes ?? d.estimatedMinutes,
            xpValue: dbXp ?? d.xpValue,
            contentType: d.contentType,
            source: db?.video_url || db?.pdf_url || d.video_url || d.youtube_url || d.pdf_url || desc || '',
            description: desc,
            pdf_url: db?.pdf_url ?? d.pdf_url,
            youtube_url: db?.video_url ?? d.youtube_url ?? d.video_url,
            goal: (db as { goal_reps?: string } | undefined)?.goal_reps ?? db?.goal ?? d.goal,
            goal_reps:
              (db as { goal_reps?: string } | undefined)?.goal_reps != null &&
              String((db as { goal_reps?: string }).goal_reps).trim()
                ? String((db as { goal_reps?: string }).goal_reps).trim()
                : undefined,
            score_type: (db as { score_type?: string } | undefined)?.score_type?.trim() || d.score_type || undefined,
          };
        });

        const dbOnly = dbDrills?.filter((d: any) =>
          !OFFICIAL_DRILLS.some((o: any) => {
            const oName = (o.drill_name ?? o.title ?? '').trim().toLowerCase();
            const dName = (d.drill_name ?? d.title ?? '').trim().toLowerCase();
            return o.id === d.id || (o as any).drill_id === d.id || (oName && oName === dName);
          })
        ) ?? [];
        const dbOnlyMapped: Drill[] = dbOnly.map((d: any) => ({
          id: d.id,
          drill_id: d.drill_id != null && String(d.drill_id).trim() ? String(d.drill_id).trim() : undefined,
          title: d.drill_name ?? d.title,
          drill_name: d.drill_name ?? d.title,
          category: d.category,
          sub_category: '',
          focus: d.focus || '',
          estimatedMinutes: d.estimated_minutes ?? d.estimatedMinutes ?? 10,
          xpValue: parseCatalogXp(d.xp_value ?? d.xpValue) ?? 10,
          contentType: 'text' as const,
          source: d.video_url || d.pdf_url || (d.description || ''),
          description: (d.description && String(d.description).trim()) || '',
          pdf_url: d.pdf_url,
          youtube_url: d.video_url,
          goal: (d.goal_reps && String(d.goal_reps).trim()) || d.goal || '',
          goal_reps:
            d.goal_reps != null && String(d.goal_reps).trim() ? String(d.goal_reps).trim() : undefined,
          score_type: d.score_type != null && String(d.score_type).trim() ? String(d.score_type).trim() : undefined,
        }));

        const fetchedDrills = [...merged, ...dbOnlyMapped];
        setDrills(fetchedDrills);
        localStorage.setItem('drillsData', JSON.stringify(fetchedDrills));
      } catch (err) {
        if (cancelled) return;
        console.error('Error loading drills:', err);
        const fallback = OFFICIAL_DRILLS.map((d: any) => ({
          id: d.id,
          title: d.title,
          category: d.category,
          sub_category: '',
          focus: d.focus,
          estimatedMinutes: d.estimatedMinutes,
          xpValue: d.xpValue,
          contentType: d.contentType,
          source: d.video_url || d.youtube_url || d.pdf_url || d.description || '',
          description: d.description || '',
          pdf_url: d.pdf_url,
          youtube_url: d.youtube_url || d.video_url,
          goal: d.goal,
        }));
        setDrills(fallback);
        drillCatalogRowsByKeyRef.current = new Map();
      }
    };

    void loadDrills();
    const onLibraryRefresh = () => void loadDrills();
    window.addEventListener('drillLibraryRefresh', onLibraryRefresh);
    return () => {
      cancelled = true;
      window.removeEventListener('drillLibraryRefresh', onLibraryRefresh);
    };
  }, []);

  // Keep weekly plan goal/reps in sync with the live Supabase catalog (overrides stale localStorage after CSV upserts).
  useEffect(() => {
    if (!drills.length) return;
    const byKey = new Map<string, Drill>();
    for (const d of drills) {
      byKey.set(d.id, d);
      if (d.drill_id) byKey.set(String(d.drill_id).trim(), d);
    }
    const fullMap = drillCatalogRowsByKeyRef.current;

    setWeeklyPlan((prev) => {
      if (!prev) return prev;
      let any = false;
      const out: WeeklyPlan = { ...prev };
      for (let di = 0; di <= 6; di++) {
        const day = out[di];
        if (!day?.drills?.length) continue;
        let dayChanged = false;
        const newRows = day.drills.map((row) => {
          if (row.isCombine) return row;
          const keys = catalogLookupKeysForPlanRow(row);
          let full: Record<string, unknown> | undefined;
          let cat: Drill | undefined;
          for (const k of keys) {
            const hit = fullMap.get(k);
            if (hit) {
              full = hit;
              break;
            }
          }
          for (const k of keys) {
            const hit = byKey.get(k);
            if (hit) {
              cat = hit;
              break;
            }
          }
          if (!full && !cat) return row;

          // Prefer non-empty `goal` from Supabase, then `drill_levels` text, then merged catalog row
          // (a DB row with empty `goal` used to overwrite a good in-memory `cat.goal` here).
          const gResolved = resolvedGoalForPlanFromCatalog(
            full as Record<string, unknown> | undefined,
            cat
          );
          const currentG = row.goal != null && String(row.goal).trim() ? String(row.goal).trim() : "";
          const g =
            gResolved != null && String(gResolved).trim()
              ? String(gResolved).trim()
              : currentG;
          const goalChanged = g !== currentG;

          let nextLevels = row.levels;
          if (full != null && full.drill_levels != null) {
            const parsed = parseDrillLevelsForPlan(full.drill_levels);
            if (parsed && parsed.length > 0) {
              const done = new Map(
                (row.levels || []).filter((l) => l.completed).map((l) => [l.id, true] as const)
              );
              nextLevels = parsed.map((l) => ({
                ...l,
                completed: done.get(l.id) ? true : l.completed,
              }));
            }
          }
          const levelsChanged =
            JSON.stringify(nextLevels ?? null) !== JSON.stringify(row.levels ?? null);

          const grDb =
            full != null && full.goal_reps != null && String(full.goal_reps).trim()
              ? String(full.goal_reps).trim()
              : undefined;
          const catGoalRepsRaw = (cat as { goal_reps?: string } | undefined)?.goal_reps;
          const catGr =
            catGoalRepsRaw != null && String(catGoalRepsRaw).trim()
              ? String(catGoalRepsRaw).trim()
              : undefined;
          const nextGoalReps =
            grDb !== undefined ? grDb : catGr !== undefined ? catGr : row.goal_reps;
          const goalRepsChanged = (row.goal_reps ?? "") !== (nextGoalReps ?? "");

          let nextXpVal = row.xp_value;
          if (full != null && full.xp_value != null) nextXpVal = parseCatalogXp(full.xp_value);
          else if (cat != null)
            nextXpVal =
              parseCatalogXp((cat as { xp_value?: unknown }).xp_value ?? cat.xpValue) ?? nextXpVal;
          const xpChanged = row.xp_value !== nextXpVal;

          if (!goalChanged && !levelsChanged && !goalRepsChanged && !xpChanged) return row;
          dayChanged = true;
          return {
            ...row,
            goal: g,
            levels: nextLevels,
            ...(nextGoalReps !== undefined ? { goal_reps: nextGoalReps } : {}),
            ...(nextXpVal !== undefined ? { xp_value: nextXpVal } : {}),
          };
        });
        if (dayChanged) {
          any = true;
          out[di] = { ...day, drills: newRows };
        }
      }
      if (!any) return prev;
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("weeklyPracticePlans", JSON.stringify(out));
        } catch {
          /* ignore */
        }
      }
      return out;
    });
  }, [drills]);

  // Calculate most needed improvement (similar to Stats page)
  useEffect(() => {
    if (rounds.length === 0) {
      setMostNeededCategory('Putting');
      setStatsAreaRanking(['Putting']);
      return;
    }

    // Calculate averages
    let totalGIR = 0;
    let totalHoles = 0;
    let totalFIR = 0;
    let totalFIRShots = 0;
    let totalUpAndDown = 0;
    let totalUpAndDownOpps = 0;
    let totalPutts = 0;

    roundsTrackingStat(rounds, "fairways").forEach(round => {
      const firShots = fairwaysPossibleFor(round.firHit, round.firLeft, round.firRight, round.fairwaysPossible);
      if (firShots > 0) {
        totalFIR += (round.firHit / firShots) * 100;
        totalFIRShots++;
      }
    });
    roundsTrackingStat(rounds, "gir").forEach(round => {
      totalGIR += round.totalGir;
      totalHoles += round.holes || 18;
    });
    roundsTrackingStat(rounds, "scrambling").forEach(round => {
      totalUpAndDown += round.upAndDownConversions;
      totalUpAndDownOpps += upAndDownAttempts(round.upAndDownConversions, round.missed, round.created_at ?? round.date);
    });
    const puttRounds = roundsTrackingStat(rounds, "putts");
    puttRounds.forEach(round => {
      totalPutts += round.totalPutts;
    });

    // null = the player doesn't track this stat, so it can't be ranked.
    const averages = {
      gir: totalHoles > 0 ? (totalGIR / totalHoles) * 100 : null,
      fir: totalFIRShots > 0 ? totalFIR / totalFIRShots : null,
      upAndDown: totalUpAndDownOpps > 0 ? (totalUpAndDown / totalUpAndDownOpps) * 100 : null,
      putts: puttRounds.length > 0 ? totalPutts / puttRounds.length : null,
    };

    const goals = {
      gir: 50,
      fir: 55,
      upAndDown: 45,
      putts: 32,
    };

    const gaps: { category: FacilityType; gap: number }[] = [
      { category: 'Irons', gap: averages.gir === null ? 0 : goals.gir - averages.gir },
      { category: 'Driving', gap: averages.fir === null ? 0 : goals.fir - averages.fir },
      { category: 'Chipping', gap: averages.upAndDown === null ? 0 : goals.upAndDown - averages.upAndDown },
      { category: 'Putting', gap: averages.putts === null ? 0 : averages.putts - goals.putts },
    ];
    const ranked = [...gaps].sort((a, b) => b.gap - a.gap);

    // Priority: more than 2 missed putts inside 6ft last round puts Putting first
    const lastRound = rounds[rounds.length - 1];
    if (
      lastRound &&
      roundTracksStat(lastRound, "short_putts") &&
      (lastRound.puttsUnder6ftAttempts - lastRound.made6ftAndIn) > 2
    ) {
      const putting = ranked.findIndex((g) => g.category === 'Putting');
      ranked.unshift(...ranked.splice(putting, 1));
      ranked[0] = { ...ranked[0], gap: Math.max(ranked[0].gap, 1) };
    }

    const belowTarget = ranked.filter((g) => g.gap > 0).map((g) => g.category);
    setStatsAreaRanking(belowTarget.length > 0 ? belowTarget : [ranked[0].category]);
    setMostNeededCategory(ranked[0].category);
  }, [rounds]);

  const toggleDay = (dayIndex: number) => {
    setSelectedDay(dayIndex);
    setWeeklyPlan(prev => {
      const existing = prev?.[dayIndex];
      const base = existing && typeof existing.dayIndex === 'number'
        ? existing
        : { dayIndex, dayName: DAY_NAMES[dayIndex], selected: false, availableTime: 0, selectedFacilities: [] as FacilityType[], roundType: null as RoundType, drills: [] };
      // Pure toggle: if selected, turn off; if not, turn on
      return {
        ...prev,
        [dayIndex]: { ...base, selected: !(prev?.[dayIndex]?.selected ?? false) },
      };
    });
  };

  const updateTime = (dayIndex: number, minutes: number) => {
    const cleanMinutes = Math.max(0, parseInt(minutes.toString(), 10) || 0);
    setWeeklyPlan(prev => {
      const existing = prev[dayIndex];
      const base = existing && typeof existing.dayIndex === 'number'
        ? existing
        : { dayIndex, dayName: DAY_NAMES[dayIndex], selected: !!existing?.selected, availableTime: 0, selectedFacilities: (existing?.selectedFacilities ?? []) as FacilityType[], roundType: (existing?.roundType ?? null) as RoundType, drills: existing?.drills ?? [] };
      return { ...prev, [dayIndex]: { ...base, availableTime: cleanMinutes } };
    });
  };

  const updateAlertTime = (dayIndex: number, alertTime: string) => {
    setWeeklyPlan((prev) => {
      const existing = prev[dayIndex];
      if (!existing) return prev;
      return {
        ...prev,
        [dayIndex]: { ...existing, alertTime: alertTime.trim() || null },
      };
    });
  };

  const toggleFacility = (dayIndex: number, facilityType: FacilityType) => {
    setWeeklyPlan(prev => {
      const dayData = prev[dayIndex];
      if (!dayData) return prev;
      const currentFacilities = dayData.selectedFacilities || [];
      const isSelected = currentFacilities.includes(facilityType);
      const newFacilities = isSelected
        ? currentFacilities.filter(f => f !== facilityType)
        : [...currentFacilities, facilityType];
      const currentTime = dayData.availableTime || 0;
      const newTime = !isSelected && currentTime === 0 ? 30 : currentTime;

      return {
        ...prev,
        [dayIndex]: {
          ...dayData,
          selectedFacilities: newFacilities,
          availableTime: newTime,
        },
      };
    });
  };

  // Map drill category to FacilityType for schedule display
  const categoryToFacility = (category: string): FacilityType | undefined => {
    const map: Record<string, FacilityType> = {
      Driving: "Driving",
      Irons: "Irons",
      Wedges: "Wedges",
      Chipping: "Chipping",
      Bunkers: "Bunkers",
      Putting: "Putting",
      "Mental/Strategy": "Mental/Strategy",
      "9-Hole Round": "On-Course",
      "18-Hole Round": "On-Course",
    };
    return map[category];
  };

  const addDrillToDay = async (drill: DrillRecord, dayIndex: number) => {
    const today = new Date();
    const currentDay = today.getDay();
    const monday = new Date(today);
    monday.setDate(today.getDate() - (currentDay === 0 ? 6 : currentDay - 1));
    const dayDate = new Date(monday);
    dayDate.setDate(monday.getDate() + dayIndex);
    const formattedDate = toLocalDateString(dayDate);

    const facility = categoryToFacility(drill.category);

    const desc = (drill.description && String(drill.description).trim()) || DESCRIPTION_BY_DRILL_ID[(drill as any).drill_id ?? drill.id] || undefined;

    let goalStr =
      drill.goal != null && String(drill.goal).trim() ? String(drill.goal).trim() : undefined;
    let goalRepsFromDb: string | undefined = undefined;
    let xpValueFromDb: number | undefined = undefined;
    let levelsFromDb:
      | Array<{ id: string; name: string; completed?: boolean }>
      | undefined = undefined;
    try {
      let full = await fetchDrillRowById(String(drill.id));
      const code = (drill as { drill_id?: string }).drill_id;
      if (
        !full &&
        code != null &&
        String(code).trim() &&
        String(code).trim() !== String(drill.id).trim()
      ) {
        full = await fetchDrillRowById(String(code).trim());
      }
      if (full) {
        const fr = (full as Record<string, unknown>).goal_reps;
        if (fr != null && String(fr).trim()) goalRepsFromDb = String(fr).trim();
        xpValueFromDb = parseCatalogXp((full as Record<string, unknown>).xp_value);
        const fromResolved = resolvedGoalForPlanFromCatalog(
          full as Record<string, unknown>,
          drill as unknown as Drill
        );
        if (fromResolved) goalStr = fromResolved;
        const raw = (full as Record<string, unknown>).drill_levels;
        if (raw) {
          try {
            const parsed = typeof raw === "string" ? JSON.parse(raw as string) : raw;
            if (Array.isArray(parsed)) {
              levelsFromDb = parsed.map((level: { id?: string; name?: string } | string, idx: number) => ({
                id: (typeof level === "object" && level?.id) || `level-${idx}`,
                name:
                  (typeof level === "object" && (level as { name?: string }).name) ||
                  String(level),
                completed: false,
              }));
            }
          } catch {
            /* ignore */
          }
        }
      }
    } catch {
      /* use catalog row only */
    }

    const drillToAdd = {
      id: drill.id,
      drill_id: (drill as any).drill_id ?? drill.id,
      title: drill.drill_name ?? drill.title ?? "Untitled",
      category: drill.category,
      estimatedMinutes: drill.estimatedMinutes,
      completed: false,
      xpEarned: 0,
      isRound: drill.category === "9-Hole Round" || drill.category === "18-Hole Round",
      contentType: drill.contentType,
      description: desc ?? drill.description,
      pdf_url: drill.pdf_url,
      youtube_url: drill.youtube_url || drill.video_url,
      video_url: drill.video_url || drill.youtube_url,
      goal: goalStr,
      levels: levelsFromDb,
      facility,
      ...(goalRepsFromDb !== undefined ? { goal_reps: goalRepsFromDb } : {}),
      ...(xpValueFromDb !== undefined ? { xp_value: xpValueFromDb } : {}),
    };

    setWeeklyPlan(prev => {
      const existing = prev?.[dayIndex] ?? {
        dayIndex,
        dayName: DAY_NAMES[dayIndex],
        selected: false,
        availableTime: 0,
        selectedFacilities: [],
        roundType: null,
        drills: [],
      };
      const updated = {
        ...prev,
        [dayIndex]: {
          ...existing,
          selected: true,
          date: formattedDate,
          drills: [...(existing.drills || []), drillToAdd],
        },
      };
      if (typeof window !== "undefined") {
        localStorage.setItem("weeklyPracticePlans", JSON.stringify(updated));
      }
      return updated;
    });

    if (user?.id) {
      try {
        const { createClient } = await import("@/lib/supabase/client");
        const supabase = createClient();
        const { error } = await supabase.from("user_drills").insert({
          user_id: user.id,
          drill_id: drill.id,
          selected_date: formattedDate,
        });
        if (error) {
          console.error("Error saving drill to day:", error);
          alert("Drill added to schedule, but failed to save to cloud. Check your connection.");
        }
      } catch (err) {
        console.error("Database error:", err);
      }
    }

    setScheduleExpanded(true);
    setCurrentDayView(dayIndex);
  };

  // Log freestyle practice session
  const logFreestylePractice = async (
    facility: FacilityType,
    duration: number,
    options?: { holes?: number },
  ): Promise<number | null> => {
    if (typeof window === 'undefined') return null;

    // Safety Check: Ensure user_id is being pulled from the auth user so it knows it's me logging the session
    if (!user?.id) {
      alert('Please log in to log practice sessions.');
      setDurationModal({ open: false, facility: null });
      closeOnCourseConfirm();
      return null;
    }

    // Daily cap: 10 hours of freestyle practice per calendar day (same XP as leaderboard: 10 XP / 10 min)
    const today = new Date().toISOString().split('T')[0];
    const dailyMinutesKey = `freestyleMinutes_${today}`;
    const currentDailyMinutes = parseInt(localStorage.getItem(dailyMinutesKey) || '0', 10) || 0;
    const remainingDailyMinutes = Math.max(0, FREESTYLE_DAILY_CAP_MINUTES - currentDailyMinutes);

    if (duration > remainingDailyMinutes) {
      if (remainingDailyMinutes <= 0) {
        alert(
          'Daily freestyle practice limit reached (10 hours/day). Complete your Roadmap drills for more XP!',
        );
      } else {
        alert(
          `You can log up to ${remainingDailyMinutes} more minutes of freestyle practice today (10 hours/day limit).`,
        );
      }
      setDurationModal({ open: false, facility: null });
      closeOnCourseConfirm();
      return null;
    }

    const xpEarned = freestyleXpForMinutes(duration);

    // Update the Target Table: Ensure the handleSubmit function is pointing to the practice table
    // Check the Fields: Make sure the data being sent matches the table we just made: user_id, type, duration_minutes, and notes
    try {
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();

      const facilityLabel = facilityInfo[facility].label;
      const timestamp = new Date().toISOString();
      const practiceDate = timestamp.split('T')[0];
      const holesPlayed = options?.holes;
      const notes =
        facility === "On-Course" && holesPlayed != null
          ? `${facilityLabel} — ${holesPlayed} hole${holesPlayed === 1 ? "" : "s"} (${duration} minutes)`
          : `${facilityLabel} Practice - ${duration} minutes`;
      const activityTitle =
        facility === "On-Course" && holesPlayed != null
          ? `${facilityLabel} — ${holesPlayed} hole${holesPlayed === 1 ? "" : "s"}`
          : `${facilityLabel} Practice`;

      // Target Table: In the handleSubmit or savePractice function, change the table name to practice
      // Match Columns: Ensure it is sending exactly these fields: user_id, type, duration_minutes, and notes
      const { data, error } = await supabase
        .from('practice')
        .insert({
          user_id: user.id, // Safety Check: user_id from auth user
          type: facility, // Match Columns: type field (e.g., 'home', 'range-mat', 'putting-green')
          duration_minutes: duration, // Match Columns: duration_minutes field
          notes: notes, // Match Columns: notes field
        })
        .select();

      if (error) {
        console.error('Error saving practice session:', error);
        alert('Failed to save practice session. Please try again.');
        setDurationModal({ open: false, facility: null });
        closeOnCourseConfirm();
        return null;
      }

      // Success Log: Add console.log('Practice saved successfully') so I can see if the button is actually finishing the job
      // Remove the Alert: Delete the alert('Logged!') line - replaced with subtle XP notification toast
      console.log('Practice saved successfully:', data);

      // Log activity to database
      const hours = (duration / 60).toFixed(1).replace('.0', '');
      await logActivity(user.id, 'practice', `Practiced for ${hours} hours`);

      if (xpEarned > 0) {
        await updateUserXP(user.id, xpEarned);
        console.log(`Practice: Added ${xpEarned} XP for ${duration} minutes of practice`);
      }

      const practiceId =
        Array.isArray(data) && data[0] && typeof (data[0] as { id?: unknown }).id === "string"
          ? (data[0] as { id: string }).id
          : null;
      const drawResult = await awardPracticeDrawMinutes(duration, practiceId);
      if (drawResult.ticketsAwarded > 0 || (drawResult.campaignId && duration > 0)) {
        setDrawNotification({
          show: true,
          ticketsAwarded: drawResult.ticketsAwarded,
          ticketsTotal: drawResult.ticketsTotal,
          minutesToNext: drawResult.minutesToNext,
          prize: drawResult.prize,
        });
        setTimeout(() => {
          setDrawNotification((prev) => ({ ...prev, show: false }));
        }, 4000);
      }

      localStorage.setItem(dailyMinutesKey, String(currentDailyMinutes + duration));

      // Update total practice minutes
      const newTotalMinutes = totalPracticeMinutes + duration;
      setTotalPracticeMinutes(newTotalMinutes);
      localStorage.setItem('totalPracticeMinutes', newTotalMinutes.toString());

      // Update userProgress
      const savedProgress = localStorage.getItem('userProgress');
      const userProgress = savedProgress ? JSON.parse(savedProgress) : { 
        completedDrills: [], 
        totalXP: 0, 
        totalMinutes: 0,
        drillCompletions: {}
      };
      
      // Removed: userProgress.totalXP = (userProgress.totalXP || 0) + xpEarned;
      userProgress.totalMinutes = (userProgress.totalMinutes || 0) + duration;
      
      localStorage.setItem('userProgress', JSON.stringify(userProgress));

      // Log to activity history (for backward compatibility)
      const activityHistory = JSON.parse(localStorage.getItem('practiceActivityHistory') || '[]');
      activityHistory.push({
        id: `freestyle-${facility}-${Date.now()}-${Math.random()}`,
        type: 'practice',
        title: activityTitle,
        date: practiceDate,
        timestamp: timestamp,
        xp: xpEarned,
        duration: duration,
        facility: facility,
      });
      const recentHistory = activityHistory.slice(-100);
      localStorage.setItem('practiceActivityHistory', JSON.stringify(recentHistory));

      // Dispatch events
      window.dispatchEvent(new Event('userProgressUpdated'));
      window.dispatchEvent(new Event('practiceActivityUpdated'));

      // Live Sync: Make sure that when I (Blake) log a practice session through the app, it triggers a global refresh so everyone's updated stats appear on the leaderboard immediately
      // Force Refresh: After the supabase.from('practice').insert(...) call, add await loadStats() or await refreshStats() to make the new session appear on the leaderboard immediately
      await refreshPracticeSessions();
      
      // Also dispatch the practiceSessionsUpdated event to trigger refresh in StatsContext
      // Live Sync: This ensures all users see the updated leaderboard immediately
      window.dispatchEvent(new Event('practiceSessionsUpdated'));
      
      console.log('Practice session logged - triggering global refresh for all users');

      // Show XP notification
      setXpNotification({ show: true, amount: xpEarned });
      setTimeout(() => {
        setXpNotification({ show: false, amount: 0 });
      }, 3000);

      // Close modal
      setDurationModal({ open: false, facility: null });
      closeOnCourseConfirm();
      return xpEarned;
    } catch (error) {
      console.error('Error in logFreestylePractice:', error);
      alert('Failed to save practice session. Please try again.');
      setDurationModal({ open: false, facility: null });
      closeOnCourseConfirm();
      return null;
    }
  };

  const buildGuidedSession = (
    blocks: { area: FacilityType; minutes: number }[],
    opts?: {
      focuses?: string[];
      styleKeywords?: string[];
      scoreBandId?: string;
      styleIds?: string[];
    },
  ): GuidedSessionDrill[] => {
    const session: GuidedSessionDrill[] = [];
    const usedIds = new Set<string>();
    const usedTitles = new Set<string>();
    const titleOf = (d: Drill) => d.drill_name ?? d.title ?? 'Drill';
    const focuses = opts?.focuses?.filter(Boolean) ?? [];
    const styleKeywords = opts?.styleKeywords?.filter(Boolean) ?? [];
    const tagMap = getDrillFinderTagsMap();
    const matchesFocus = (d: Drill) => {
      if (focuses.length === 0) return true;
      const f = String(d.focus || '').toLowerCase();
      if (!f) return false;
      return focuses.some((needle) => f.includes(needle.toLowerCase()));
    };
    const styleBoost = (d: Drill) => {
      if (styleKeywords.length === 0) return 1;
      const text = `${titleOf(d)} ${d.description || ''} ${d.goal || ''}`.toLowerCase();
      let hits = 0;
      for (const kw of styleKeywords) {
        if (text.includes(kw.toLowerCase())) hits += 1;
      }
      return 1 + hits * 2;
    };
    const tagBoost = (d: Drill) => {
      const key = stableDrillKey({ id: d.id, drill_id: d.drill_id });
      return finderTagBoost(tagMap.get(key.toLowerCase()), {
        scoreBandId: opts?.scoreBandId,
        styleIds: opts?.styleIds,
      });
    };
    const poolFor = (area: FacilityType) => {
      const categories = new Set(
        [area, ...(facilityDrillMapping[area] || []).map((f) => f.category)].map((c) => c.toLowerCase()),
      );
      const base = drills.filter(
        (d) =>
          !d.isCombine &&
          categories.has(String(d.category || '').toLowerCase()) &&
          !usedIds.has(d.id) &&
          !usedTitles.has(titleOf(d).trim().toLowerCase()),
      );
      const focused = focuses.length > 0 ? base.filter(matchesFocus) : base;
      // Fall back to the full area pool if focus tags are too narrow for this catalog.
      return focused.length > 0 ? focused : base;
    };
    const add = (d: Drill, area: FacilityType) => {
      usedIds.add(d.id);
      usedTitles.add(titleOf(d).trim().toLowerCase());
      const insertAt = session.reduce((last, s, i) => (s.area === area ? i + 1 : last), session.length);
      const catalogRow =
        drillCatalogRowsByKeyRef.current.get(String(d.id)) ??
        (d.drill_id ? drillCatalogRowsByKeyRef.current.get(String(d.drill_id)) : undefined);
      const description =
        (d.description && String(d.description).trim()) ||
        DESCRIPTION_BY_DRILL_ID[d.drill_id ?? d.id] ||
        undefined;
      session.splice(insertAt, 0, {
        id: d.id,
        title: titleOf(d),
        category: d.category,
        area,
        estimatedMinutes: durationMinutesForScheduling(d),
        description,
        goal: resolvedGoalForPlanFromCatalog(catalogRow, d) || undefined,
        videoUrl: d.youtube_url || d.video_url || undefined,
        pdfUrl: d.pdf_url || undefined,
      });
    };
    /** Fills up to `minutes` from one area; returns the minutes it couldn't fill. */
    const fillArea = (area: FacilityType, minutes: number): number => {
      let minutesLeft = minutes;
      while (session.length < GUIDED_SESSION_MAX_DRILLS && minutesLeft >= GUIDED_SESSION_MIN_BLOCK_MINUTES) {
        const hit = pickDrillForRemainingTime(
          poolFor(area),
          usedIds,
          minutesLeft,
          (d) => drillWeight(d) * styleBoost(d) * tagBoost(d),
        );
        if (!hit) break;
        add(hit.drill, area);
        minutesLeft -= hit.est;
      }
      return minutesLeft;
    };

    let carry = 0;
    for (const { area, minutes } of blocks) {
      const before = session.length;
      carry = fillArea(area, minutes + carry);
      if (session.length === before) {
        const shortest = poolFor(area).sort(
          (a, b) => durationMinutesForScheduling(a) - durationMinutesForScheduling(b),
        )[0];
        if (shortest) {
          add(shortest, area);
          carry = Math.max(0, carry - durationMinutesForScheduling(shortest));
        }
      }
    }
    for (const { area } of blocks) {
      if (carry < GUIDED_SESSION_MIN_BLOCK_MINUTES) break;
      carry = fillArea(area, carry);
    }
    return session;
  };

  const addGuidedSessionToSchedule = async (drillIds: string[], dayIndex: number) => {
    for (const id of drillIds) {
      const drill = drills.find((d) => d.id === id);
      if (drill) await addDrillToDay(drill as unknown as DrillRecord, dayIndex);
    }
  };

  const viewScheduleDay = (dayIndex: number) => {
    setViewMode('day');
    setCurrentDayView(dayIndex);
    setScheduleExpanded(true);
    requestAnimationFrame(() => {
      weeklyScheduleRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const setRoundType = (dayIndex: number, roundType: RoundType) => {
    const timeInMinutes = roundType === '9-hole' ? 120 : roundType === '18-hole' ? 240 : 0;
    setWeeklyPlan(prev => {
      const existing = prev?.[dayIndex];
      const base = existing && typeof existing.dayIndex === 'number'
        ? existing
        : { dayIndex, dayName: DAY_NAMES[dayIndex], selected: !!(existing?.selected ?? false), availableTime: 0, selectedFacilities: (existing?.selectedFacilities ?? []) as FacilityType[], roundType: null as RoundType, drills: existing?.drills ?? [] };
      return {
        ...prev,
        [dayIndex]: {
          ...base,
          roundType: (base?.roundType ?? null) === roundType ? null : roundType,
          availableTime: (base?.roundType ?? null) === roundType ? (base?.availableTime ?? 0) : timeInMinutes,
        },
      };
    });
  };

  // Can generate plan: at least one selected day has time > 0 or a round.
  // Safety: use optional chaining to prevent undefined crash (e.g. e[a].selected).
  const canGeneratePlan = useMemo(() => {
    const selectedDays = Object.values(weeklyPlan).filter(day => (day?.selected ?? false));
    const totalTime = selectedDays.reduce((sum, day) => sum + (Number(day?.availableTime) || 0), 0);
    const hasSelectedRound = selectedDays.some(day => day?.roundType != null);
    const hasValidDay = totalTime > 0 || hasSelectedRound;
    const activeDayHasValidContent = selectedDay != null && (
      (weeklyPlan[selectedDay]?.availableTime ?? 0) > 0 ||
      weeklyPlan[selectedDay]?.roundType != null
    );
    return selectedDay != null && (hasValidDay || (selectedDays.length === 0 && activeDayHasValidContent));
  }, [weeklyPlan, selectedDay]);

  // Format minutes to hours and minutes
  const formatTime = (minutes: number): string => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours === 0) {
      return `${mins}m`;
    } else if (mins === 0) {
      return `${hours}h`;
    } else {
      return `${hours}h ${mins}m`;
    }
  };

  const generatePlan = async () => {
    const newPlan: WeeklyPlan = { ...weeklyPlan };
    
    // Get all selected days; if none selected but active day has time/round, include it
    let selectedDays = Object.values(weeklyPlan).filter(day => (day?.selected ?? false));
    if (selectedDays.length === 0 && selectedDay !== null) {
      const activeDay = weeklyPlan[selectedDay];
      if (activeDay && ((activeDay.availableTime || 0) > 0 || activeDay.roundType !== null)) {
        selectedDays = [{
          ...activeDay,
          selected: true,
          dayIndex: activeDay.dayIndex ?? selectedDay,
          dayName: activeDay.dayName ?? DAY_NAMES[selectedDay],
        }];
      }
    }

    if (selectedDays.length === 0) {
      alert('Please select at least one day');
      return;
    }

    // Debug: Log current practice state before validation
    selectedDays.forEach((day) => {
      const total = day.availableTime || 0;
      const hours = Math.floor(total / 60);
      const minutes = total % 60;
      console.log('Current Practice State:', { hours, minutes, total, selectedRound: day.roundType !== null, dayName: day.dayName });
    });

    // Validation: check total time from actual input state (Object.values + Number avoids stale state)
    const practiceData: Record<number, number> = {};
    selectedDays.forEach((d, i) => { practiceData[i] = Number(d?.availableTime ?? 0); });
    const selectedRound = selectedDays.some(day => day?.roundType != null);
    if (Object.values(practiceData).every(v => Number(v) === 0) && !selectedRound) {
      alert('Please set practice time > 0 or select a round for at least one selected day');
      return;
    }
    const validDays = selectedDays.filter(day => (Number(day?.availableTime) || 0) > 0 || day?.roundType != null);
    if (validDays.length === 0) {
      alert('Please set practice time > 0 or select a round for at least one selected day');
      return;
    }

    // Only generate plans for valid days (with time > 0 or round selected)
    const daysToGenerate = validDays;

    const availablePlannerDrills: Drill[] = [
      ...drills,
      ...PLANNER_COMBINE_TASKS.map(toPlannerCombineDrill),
    ];

    // Get relevant drill categories
    const relevantCategories = categoryMapping[mostNeededCategory] || ['Putting'];
    
    // Filter drills by category
    let relevantDrills = availablePlannerDrills.filter(drill => 
      relevantCategories.some(cat => 
        (drill.category && drill.category.toLowerCase().includes(cat.toLowerCase())) ||
        (drill.category && cat.toLowerCase().includes(drill.category.toLowerCase()))
      )
    );

    // Apply XP tiering based on pillar
    relevantDrills = relevantDrills.map(drill => {
      const pillar = Object.keys(pillarXPTiering).find(p => 
        (drill.category && drill.category.toLowerCase().includes(p.toLowerCase())) ||
        (drill.category && p.toLowerCase().includes(drill.category.toLowerCase()))
      );
      const xpValue = pillar ? pillarXPTiering[pillar] : drill.xpValue;
      return { ...drill, xpValue };
    });

    // Try to find on-course challenge drills from the library first
    const libraryOnCourseChallenges: Drill[] = drills.filter(drill => 
      (drill.title && drill.title.toLowerCase().includes('ladies tee')) ||
      (drill.title && drill.title.toLowerCase().includes('alternate club')) ||
      (drill.title && drill.title.toLowerCase().includes('scrambling only')) ||
      (drill.title && drill.title.toLowerCase().includes('challenge')) ||
      (drill.title && drill.title.toLowerCase().includes('target')) ||
      (drill.title && drill.title.toLowerCase().includes('3-club')) ||
      (drill.category && drill.category.toLowerCase().includes('on-course')) ||
      (drill.category && drill.category.toLowerCase().includes('course challenge'))
    );

    // On-Course Challenge options (fallback if not found in library)
    const defaultOnCourseChallenges: Drill[] = [
      {
        id: 'challenge-ladies-tee',
        title: 'Ladies Tee Challenge',
        category: 'On-Course Challenge',
        estimatedMinutes: 0, // Will be set based on round type
        xpValue: 500,
      },
      {
        id: 'challenge-alternate-club',
        title: 'Alternate Club Round',
        category: 'On-Course Challenge',
        estimatedMinutes: 0, // Will be set based on round type
        xpValue: 500,
      },
      {
        id: 'challenge-scrambling-only',
        title: 'Scrambling Only',
        category: 'On-Course Challenge',
        estimatedMinutes: 0, // Will be set based on round type
        xpValue: 500,
      },
      {
        id: 'challenge-50-scrambling',
        title: 'Target: 50% Scrambling',
        category: 'On-Course Challenge',
        estimatedMinutes: 0, // Will be set based on round type
        xpValue: 500,
      },
      {
        id: 'challenge-3-club',
        title: 'The 3-Club Challenge',
        category: 'On-Course Challenge',
        estimatedMinutes: 0, // Will be set based on round type
        xpValue: 500,
      },
    ];

    // Use library challenges if available, otherwise use defaults
    const onCourseChallenges = libraryOnCourseChallenges.length > 0 
      ? libraryOnCourseChallenges.map(d => ({ ...d, xpValue: 500 })) // Ensure 500 XP
      : defaultOnCourseChallenges;

    // Generate plan for each valid day
    daysToGenerate.forEach(day => {
      const availableTime = day.availableTime || 0;
      const selectedFacilities = day?.selectedFacilities ?? [];
      const roundType = day.roundType;
      /** Extra block (mental) after the round — subtract from facility budgets so totals match the slider. */
      let mentalMinutesAllocated = 0;
      const allSelectedDrills: Array<Drill & { isSet?: boolean; setCount?: number; facility?: FacilityType; isRound?: boolean }> = [];

      const roundMinutes = roundType === "9-hole" ? 120 : roundType === "18-hole" ? 240 : 0;

      // If round is selected, add On-Course Challenge FIRST (regardless of availableTime)
      if (roundType) {
        const roundTime = roundMinutes;
        
        // Prefer "Alternate Club Round" for 18-hole
        let selectedChallenge;
        if (roundType === '18-hole') {
          // For 18-hole, prefer "Alternate Club Round"
          const alternateClub = onCourseChallenges.find(c => 
            c.title.toLowerCase().includes('alternate club')
          );
          selectedChallenge = alternateClub || onCourseChallenges[0];
        } else {
          // For 9-hole, prefer "Ladies Tee" or any preferred challenge
          const preferredChallenges = onCourseChallenges.filter(c => 
            c.title.toLowerCase().includes('ladies tee') ||
            c.title.toLowerCase().includes('alternate club')
          );
          selectedChallenge = preferredChallenges.length > 0
            ? preferredChallenges[Math.floor(Math.random() * preferredChallenges.length)]
            : onCourseChallenges[Math.floor(Math.random() * onCourseChallenges.length)];
        }
        
        // Ensure we have a challenge
        if (!selectedChallenge && onCourseChallenges.length > 0) {
          selectedChallenge = onCourseChallenges[0];
        }
        
        // Add the On-Course Challenge as a special drill entry with +500 XP
        if (selectedChallenge) {
          allSelectedDrills.push({
            id: `round-${day.dayIndex}-${roundType}-${selectedChallenge.id}-${Date.now()}`,
            title: `${roundType === '9-hole' ? '9-Hole' : '18-Hole'} ${selectedChallenge.title}`,
            category: 'On-Course',
            estimatedMinutes: roundTime,
            xpValue: pillarXPTiering['On-Course'] || 500, // Use XP tiering
            isRound: true, // Flag to identify this as a round
          });
        }

        // Smart Allocation: Also prioritize Mental Game drills when round is selected
        const mentalGameDrills = availablePlannerDrills.filter(drill => 
          (drill.category && drill.category.toLowerCase().includes('mental game')) ||
          (drill.category && drill.category.toLowerCase().includes('mental'))
        );
        
        if (mentalGameDrills.length > 0 && availableTime > roundTime) {
          const remainingAfterRound = availableTime - roundTime;
          const mentalGameTime = Math.min(remainingAfterRound, 30); // Add up to 30 min of mental game
          if (mentalGameTime >= 15) {
            const selectedMentalDrill = mentalGameDrills[Math.floor(Math.random() * mentalGameDrills.length)];
            if (selectedMentalDrill) {
              const drillCap =
                typeof selectedMentalDrill.estimatedMinutes === "number" &&
                Number.isFinite(selectedMentalDrill.estimatedMinutes)
                  ? selectedMentalDrill.estimatedMinutes
                  : mentalGameTime;
              const allocated = Math.min(mentalGameTime, drillCap);
              mentalMinutesAllocated = allocated;
              allSelectedDrills.push({
                ...selectedMentalDrill,
                id: `mental-${day.dayIndex}-${selectedMentalDrill.id}-${Date.now()}`,
                xpValue: pillarXPTiering['Mental Game'] || selectedMentalDrill.xpValue,
                estimatedMinutes: allocated,
              });
            }
          }
        }
      }

      // Minutes left for facility buckets after round + mental (matches slider total)
      const remainingForFacilities = Math.max(
        0,
        availableTime - roundMinutes - mentalMinutesAllocated,
      );

      // If facilities are selected, divide time equally among them (only if time > 0)
      if (selectedFacilities.length > 0 && availableTime > 0) {
        const nFac = selectedFacilities.length;
        const base = remainingForFacilities > 0 ? Math.floor(remainingForFacilities / nFac) : 0;
        const remainder = remainingForFacilities > 0 ? remainingForFacilities % nFac : 0;

        selectedFacilities.forEach((facility: FacilityType, fi: number) => {
          const timePerFacility = base + (fi < remainder ? 1 : 0);
          const compatibleCategories = facilityDrillMapping[facility] || [];
          
          // Smart Allocation: If Range (Grass) is selected, prioritize Skills and Wedge Play
          let facilityDrills;
          facilityDrills = availablePlannerDrills.filter(drill => 
            compatibleCategories.some(filter => {
              if (!drill.category || !filter.category) return false;
              const matchesCategory = drill.category.toLowerCase() === filter.category.toLowerCase();
              
              if (filter.sub_category && drill.sub_category) {
                const matchesSubCategory = drill.sub_category.toLowerCase() === filter.sub_category.toLowerCase();
                return matchesCategory && matchesSubCategory;
              } else if (filter.sub_category && !drill.sub_category) {
                 return matchesCategory; 
              }
              return matchesCategory;
            })
          );
          
          // Apply XP tiering to facility drills
          facilityDrills = facilityDrills.map(drill => {
            const pillar = Object.keys(pillarXPTiering).find(p => 
              (drill.category && drill.category.toLowerCase().includes(p.toLowerCase())) ||
              (drill.category && p.toLowerCase().includes(drill.category.toLowerCase()))
            );
            const xpValue = pillar ? pillarXPTiering[pillar] : drill.xpValue;
            return { ...drill, xpValue };
          });

          // If no compatible drills, use any drills that could work at this facility
          if (facilityDrills.length === 0) {
            facilityDrills = availablePlannerDrills.filter(drill => {
              return compatibleCategories.some(filter => {
                const categoryMatch = drill.category && filter.category && drill.category.toLowerCase() === filter.category.toLowerCase();
                const titleMatch = drill.title && filter.category && drill.title.toLowerCase().includes(filter.category.toLowerCase());
                const matchesCategory = categoryMatch || titleMatch;
                
                if (filter.sub_category && drill.sub_category) {
                  return matchesCategory && ((drill.sub_category.toLowerCase() === filter.sub_category.toLowerCase()) ||
                                            (drill.title && drill.title.toLowerCase().includes(filter.sub_category.toLowerCase())));
                }
                return matchesCategory;
              });
            });
          }

          // Select drills for this facility
          const shuffled = [...facilityDrills].sort((a, b) => {
            // Prioritize by focus if specified in the mapping
            const aHasFocus = compatibleCategories.some(f => f.focus && a.focus && a.focus.toLowerCase().includes(f.focus.toLowerCase()));
            const bHasFocus = compatibleCategories.some(f => f.focus && b.focus && b.focus.toLowerCase().includes(f.focus.toLowerCase()));
            
            if (aHasFocus && !bHasFocus) return -1;
            if (!aHasFocus && bHasFocus) return 1;
            
            // Random sort for the rest
            return Math.random() - 0.5;
          });
          const usedDrillIds = new Set<string>();
          let facilityTime = timePerFacility;
          const facilitySelectedDrills: Drill[] = [];

          while (
            facilityTime >= MIN_DRILL_SCHEDULE_BLOCK_MINUTES &&
            facilitySelectedDrills.length < MAX_DRILLS_PER_FACILITY_SLOT
          ) {
            const next = pickDrillForRemainingTime(shuffled, usedDrillIds, facilityTime, drillWeight);
            if (!next) break;
            usedDrillIds.add(next.drill.id);
            facilitySelectedDrills.push({
              ...next.drill,
              estimatedMinutes: next.est,
            });
            facilityTime -= next.est;
            if (
              facilitySelectedDrills.length >= 2 &&
              facilityTime < MIN_DRILL_SCHEDULE_BLOCK_MINUTES
            ) {
              break;
            }
          }
          
          // Add drills with facility assignment
          facilitySelectedDrills.forEach(drill => {
            allSelectedDrills.push({
              ...drill,
              facility: facility,
            });
          });
        });
      } else if (!roundType && availableTime > 0) {
        // No facilities selected and no round - use pillar-relevant drills; fill budget like facility path
        const shuffled = [...relevantDrills].sort(() => Math.random() - 0.5);
        const usedDrillIds = new Set<string>();
        let remainingTime = availableTime;

        while (
          remainingTime >= MIN_DRILL_SCHEDULE_BLOCK_MINUTES &&
          allSelectedDrills.length < MAX_DRILLS_PER_FACILITY_SLOT
        ) {
          const next = pickDrillForRemainingTime(shuffled, usedDrillIds, remainingTime, drillWeight);
          if (!next) break;
          usedDrillIds.add(next.drill.id);
          allSelectedDrills.push({
            ...next.drill,
            estimatedMinutes: next.est,
          });
          remainingTime -= next.est;
          if (allSelectedDrills.length >= 2 && remainingTime < MIN_DRILL_SCHEDULE_BLOCK_MINUTES) {
            break;
          }
        }
      }
      
      // Only update the plan if there are drills or if it's a round (rounds are always added)
      if (allSelectedDrills.length > 0 || roundType) {
        // Calculate the actual date for this dayIndex
        const today = new Date();
        const currentDay = today.getDay();
        const monday = new Date(today);
        monday.setDate(today.getDate() - (currentDay === 0 ? 6 : currentDay - 1));
        const targetDate = new Date(monday);
        targetDate.setDate(monday.getDate() + day.dayIndex);
        targetDate.setHours(12, 0, 0, 0); // Avoid timezone boundary issues
        const formattedDate = targetDate.toISOString().split('T')[0];

        // Reset all completion states when generating a new plan (session-based)
        newPlan[day.dayIndex] = {
          ...day,
          date: formattedDate,
          drills: allSelectedDrills.map(d => ({
            id: d.id,
            drill_id: (d as any).drill_id || d.id, // Stable ID for practice references; spelling fixes won't break logs
            title: d.title,
            category: d.category,
            estimatedMinutes: d.isSet ? (d.estimatedMinutes * (d.setCount || 1)) : d.estimatedMinutes,
            isSet: d.isSet,
            setCount: d.setCount,
            facility: d.facility,
            completed: false,
            xpEarned: 0,
            isRound: d.isRound || false,
            contentType: d.contentType,
            source: d.source,
            description: d.description,
            pdf_url: d.pdf_url,
            youtube_url: d.youtube_url,
            video_url: d.video_url,
            levels: d.levels,
            goal: d.goal,
            isCombine: d.isCombine,
            combineHref: d.combineHref,
            combineLogType: d.combineLogType,
          })),
        };
      }
    });

    // Full-week planner nudge: guarantee at least two combine challenge tasks.
    const isFullWeekPlan = daysToGenerate.length === 7;
    if (isFullWeekPlan) {
      let combineCount = 0;
      Object.values(newPlan).forEach((day) => {
        (day?.drills ?? []).forEach((d: DayPlan["drills"][0]) => {
          if (d?.isCombine) combineCount += 1;
        });
      });

      const needed = Math.max(0, 2 - combineCount);
      if (needed > 0) {
        const randomCombinePool = [...PLANNER_COMBINE_TASKS];
        for (let i = randomCombinePool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [randomCombinePool[i], randomCombinePool[j]] = [randomCombinePool[j], randomCombinePool[i]];
        }

        const candidateDays = daysToGenerate
          .map((d) => d.dayIndex)
          .filter((dayIndex) => {
            const rows = newPlan[dayIndex]?.drills ?? [];
            return rows.some((r) => !r.isRound);
          });

        for (let i = 0; i < needed; i++) {
          const dayIndex = candidateDays[i % candidateDays.length];
          if (dayIndex == null) break;
          const task = randomCombinePool[i % randomCombinePool.length];
          const dayRows = newPlan[dayIndex]?.drills ?? [];
          const replaceIdx = dayRows.findIndex((r) => !r.isRound && !r.isCombine);
          if (replaceIdx === -1) continue;
          dayRows[replaceIdx] = {
            ...toPlannerCombineDrill(task),
            completed: false,
            xpEarned: 0,
          };
        }
      }
    }

    // Save to user_drills table in database (non-blocking - show plan even if DB fails)
    if (user?.id) {
      try {
        const { createClient } = await import("@/lib/supabase/client");
        const supabase = createClient();

        const datesToUpdate = Object.values(newPlan)
          .filter(day => (day?.selected ?? false) && day?.date)
          .map(day => day.date!)
          .filter(Boolean);

        if (datesToUpdate.length > 0) {
          await supabase
            .from('user_drills')
            .delete()
            .eq('user_id', user.id)
            .in('selected_date', datesToUpdate);

          const drillsToInsert: any[] = [];
          Object.values(newPlan).forEach(day => {
            if ((day?.selected ?? false) && day?.date && day?.drills?.length) {
              day.drills.forEach((drill: any) => {
                drillsToInsert.push({
                  user_id: user.id,
                  drill_id: (drill as any).drill_id || drill.id,
                  selected_date: day.date,
                });
              });
            }
          });

          if (drillsToInsert.length > 0) {
            const { error } = await supabase.from('user_drills').insert(drillsToInsert);
            if (error) {
              console.error('Error inserting to user_drills:', error);
              alert('Plan generated, but failed to sync to cloud. Your plan is saved locally.');
            }
          }
        }
      } catch (error) {
        console.error('Database connection error:', error);
        alert('Plan generated, but failed to sync to cloud. Your plan is saved locally.');
      }
    }

    if (typeof window !== 'undefined') {
      localStorage.setItem('weeklyPracticePlans', JSON.stringify(newPlan));
    }

    setGeneratedPlan(newPlan);
    setWeeklyPlan(newPlan);

    // Schedule phone alerts for days with a reminder time.
    try {
      const { syncPracticeReminders } = await import("@/lib/practiceReminders");
      const reminderDays = Object.values(newPlan)
        .filter((d) => d?.selected && d.date && d.alertTime && ((d.availableTime || 0) > 0 || d.drills?.length))
        .map((d) => ({
          planDate: d.date as string,
          alertTime: d.alertTime as string,
          dayName: d.dayName,
          minutes: d.availableTime || 0,
        }));
      if (reminderDays.length) void syncPracticeReminders(reminderDays);
    } catch (e) {
      console.warn("practice reminder sync", e);
    }
  };

  const buildWeekFromPlanner = async () => {
    const plannedDays = Object.values(weeklyPlan)
      .filter((d) => d?.selected)
      .map((d) => d.dayIndex)
      .sort((a, b) => a - b);
    await generatePlan();
    setOpenTool(null);
    viewScheduleDay(plannedDays[0] ?? selectedDay ?? 0);
  };

  // Calculate XP for a drill (10 XP per minute + bonuses)
  const calculateDrillXP = (drill: DayPlan['drills'][0], day: DayPlan): number => {
    // Combine tasks are completed by submitting the actual combine page, which already awards XP.
    if (drill.isCombine) return 0;
    // On-course challenges (rounds) always give 500 XP
    if (drill.isRound || drill.category === 'On-Course Challenge') {
      return 500;
    }
    
    // Regular drills: 10 XP per minute
    return drill.estimatedMinutes * 10;
  };

  useEffect(() => {
    if (!user?.id) return;
    if (!practiceLogs || practiceLogs.length === 0) return;

    const todayStr = toLocalDateString(new Date());
    const myTodayLogTypes = new Set(
      practiceLogs
        .filter((row: any) => {
          if (!row?.created_at || row?.user_id !== user.id) return false;
          return toLocalDateString(new Date(row.created_at)) === todayStr;
        })
        .map((row: any) => String(row?.log_type ?? "").trim().toLowerCase())
        .filter(Boolean),
    );
    if (myTodayLogTypes.size === 0) return;

    let changed = false;
    const updatedPlan: WeeklyPlan = { ...weeklyPlan };
    Object.entries(updatedPlan).forEach(([k, day]) => {
      const dayIndex = Number(k);
      if (!day || day.date !== todayStr) return;
      const nextDrills = (day.drills ?? []).map((drill: DayPlan["drills"][0]) => {
        if (!drill?.isCombine || drill.completed) return drill;
        const want = String(drill.combineLogType ?? "").trim().toLowerCase();
        if (!want || !myTodayLogTypes.has(want)) return drill;
        changed = true;
        return { ...drill, completed: true };
      });
      updatedPlan[dayIndex] = { ...day, drills: nextDrills };
    });

    if (!changed) return;
    setWeeklyPlan(updatedPlan);
    setGeneratedPlan(updatedPlan);
    if (typeof window !== "undefined") {
      localStorage.setItem("weeklyPracticePlans", JSON.stringify(updatedPlan));
    }
  }, [practiceLogs, user?.id, weeklyPlan]);

  // Mark drill as complete (session-based, repeatable)
  // Check the Submit Function: Ensure that when a drill is logged, it uses supabase.from('drill_scores').insert(...) instead of just marking it as a practice session
  const markDrillComplete = async (dayIndex: number, drillIndex: number) => {
    const day = weeklyPlan[dayIndex];
    if (!day || !day.drills[drillIndex]) return;

    const drill = day.drills[drillIndex];
    const isCurrentlyCompleted = drill.completed || false;

    // Safety Check: Ensure user_id is being pulled from the auth user
    if (!user?.id) {
      console.error('Practice: Cannot log drill - user not authenticated');
      return;
    }

    // Planner combine cards are tracking-only; XP comes from the combine submission flow itself.
    const isCombineTrackingOnly = !!drill.isCombine;

    // Calculate XP (regular drills only)
    const xpEarned = calculateDrillXP(drill, day);

    // Update plan - PERSISTENT PLANNING: Keep drills visible, just mark as completed
    const updatedPlan = { ...weeklyPlan };
    
    if (!isCurrentlyCompleted) {
      // Mark as completed but keep in the list
      updatedPlan[dayIndex] = {
        ...day,
        drills: day.drills.map((d, idx) => 
          idx === drillIndex
            ? { ...d, completed: true, xpEarned: xpEarned }
            : d
        ),
      };
    } else {
      // If unmarking (toggle off)
      updatedPlan[dayIndex] = {
        ...day,
        drills: day.drills.map((d, idx) => 
          idx === drillIndex
            ? { ...d, completed: false, xpEarned: 0 }
            : d
        ),
      };
    }

    // Check the Submit Function: Save drill completion to database
    // Match the Fields: Ensure it sends drill_name, score, and user_id
    if (!isCurrentlyCompleted && !isCombineTrackingOnly) {
      try {
        const { createClient } = await import("@/lib/supabase/client");
        const supabase = createClient();

        // One insert per completion (multiple same drill / same day allowed). XP stacks via updateUserXP.
        const stableDrillId = (drill as any).drill_id || drill.id;
        const typeForRow = String(stableDrillId ?? drill.id ?? "drill").trim() || "drill";
        const durationMinutes = Math.max(
          0,
          Math.min(24 * 60, Math.round(Number(drill.estimatedMinutes ?? 0)) || 0),
        );
        const completedAt = new Date().toISOString();
        // Omit `.select()`: some setups fail RETURNING (empty-looking PostgrestError) even when the row inserts.
        const practiceRow = {
          user_id: user.id,
          type: typeForRow,
          duration_minutes: durationMinutes,
          notes: `Completed Drill: ${drill.category ?? "General"}`,
        };
        let { error: practiceError } = await supabase
          .from("practice")
          .insert({ ...practiceRow, completed_at: completedAt });
        if (practiceError && /completed_at/.test(practiceError.message ?? "")) {
          // Databases without `practice.completed_at` (migration 20260501120000 not run) still save the drill.
          ({ error: practiceError } = await supabase.from("practice").insert(practiceRow));
        }

        if (practiceError) {
          const pe = practiceError as {
            message?: string;
            code?: string;
            details?: string;
            hint?: string;
          };
          console.error("Practice: Error saving to practice table:", {
            message: pe?.message,
            code: pe?.code,
            details: pe?.details,
            hint: pe?.hint,
          });
        } else {
          console.log("Practice: Drill saved to practice table (user_id + type + completed_at).");

          await updateUserXP(user.id, xpEarned);
          console.log(`Practice: Added ${xpEarned} XP for drill completion`);

          // Community draw: 1 drill = 1 ticket (plus practice minutes banked toward the hour ticket).
          const drillSourceId =
            typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
              ? crypto.randomUUID()
              : null;
          const drillTicketResult = await awardDrawTickets("drill", 1, drillSourceId);

          let minutesResult = {
            ticketsAwarded: 0,
            ticketsTotal: drillTicketResult.ticketsTotal,
            minutesToNext: drillTicketResult.minutesToNext,
            prize: drillTicketResult.prize,
            campaignId: drillTicketResult.campaignId,
          };
          if (durationMinutes > 0) {
            minutesResult = await awardPracticeDrawMinutes(durationMinutes);
          }

          const ticketsAwarded =
            drillTicketResult.ticketsAwarded + (minutesResult.ticketsAwarded || 0);
          const ticketsTotal = Math.max(
            drillTicketResult.ticketsTotal || 0,
            minutesResult.ticketsTotal || 0,
          );
          if (ticketsAwarded > 0 || minutesResult.campaignId || drillTicketResult.campaignId) {
            setDrawNotification({
              show: true,
              ticketsAwarded,
              ticketsTotal,
              minutesToNext: minutesResult.minutesToNext ?? drillTicketResult.minutesToNext,
              prize: minutesResult.prize ?? drillTicketResult.prize,
            });
            setTimeout(() => {
              setDrawNotification((prev) => ({ ...prev, show: false }));
            }, 4000);
          }

          await refreshDrills();
          await refreshPracticeSessions();
          window.dispatchEvent(new Event('drillsUpdated'));
          window.dispatchEvent(new Event('practiceSessionsUpdated'));

          await logActivity(user.id, 'drill', `Completed ${drill.title} (+${xpEarned} XP)`);
        }
      } catch (error) {
        console.error('Practice: Error in markDrillComplete database save:', error);
      }
    }

    // Update activity history (but DO NOT locally add XP to prevent ghosting)
    if (typeof window !== 'undefined' && !isCurrentlyCompleted && !isCombineTrackingOnly) {
      const savedProgress = localStorage.getItem('userProgress');
      const userProgress = savedProgress ? JSON.parse(savedProgress) : { 
        completedDrills: [], 
        totalXP: 0, 
        totalMinutes: 0,
        drillCompletions: {} // Track total completions per drill
      };
      
      // Removed: userProgress.totalXP = (userProgress.totalXP || 0) + xpEarned;
      userProgress.totalMinutes = (userProgress.totalMinutes || 0) + drill.estimatedMinutes;
      
      // Track total completions per drill
      if (!userProgress.drillCompletions) {
        userProgress.drillCompletions = {};
      }
      userProgress.drillCompletions[drill.id] = (userProgress.drillCompletions[drill.id] || 0) + 1;
      
      localStorage.setItem('userProgress', JSON.stringify(userProgress));
      
      // Log to activity history with unique timestamp
      const activityHistory = JSON.parse(localStorage.getItem('practiceActivityHistory') || '[]');
      const timestamp = new Date().toISOString();
      activityHistory.push({
        id: `practice-${drill.id}-${Date.now()}-${Math.random()}`,
        type: 'practice',
        title: drill.title,
        date: timestamp.split('T')[0],
        timestamp: timestamp, // Store full timestamp for uniqueness
        xp: xpEarned,
        drillTitle: drill.title,
        category: drill.category,
        dayName: day.dayName,
      });
      // Keep only last 100 entries
      const recentHistory = activityHistory.slice(-100);
      localStorage.setItem('practiceActivityHistory', JSON.stringify(recentHistory));
      
      // Dispatch events to update other components
      window.dispatchEvent(new Event('userProgressUpdated'));
      window.dispatchEvent(new Event('practiceActivityUpdated'));
      
      // Show XP notification
      setXpNotification({ show: true, amount: xpEarned });
      setTimeout(() => {
        setXpNotification({ show: false, amount: 0 });
      }, 3000);
    } else if (isCurrentlyCompleted) {
      // When unmarking, don't remove XP (session-based completion)
      // Just update the local plan state
    }

    // Save updated plan
    if (typeof window !== 'undefined') {
      localStorage.setItem('weeklyPracticePlans', JSON.stringify(updatedPlan));
    }

    setWeeklyPlan(updatedPlan);
    setGeneratedPlan(updatedPlan);
  };

  // Update level completion and save to database
  const updateLevelCompletion = async (dayIndex: number, drillIndex: number, levelId: string, completed: boolean) => {
    const day = weeklyPlan[dayIndex];
    if (!day || !day.drills[drillIndex]) return;

    const drill = day.drills[drillIndex];
    if (!drill.levels) return;

    // Update level in local state
    const updatedLevels = drill.levels.map(level =>
      level.id === levelId ? { ...level, completed } : level
    );

    const updatedPlan = { ...weeklyPlan };
    updatedPlan[dayIndex] = {
      ...day,
      drills: day.drills.map((d, idx) =>
        idx === drillIndex
          ? { ...d, levels: updatedLevels }
          : d
      ),
    };

    setWeeklyPlan(updatedPlan);
    setGeneratedPlan(updatedPlan);

    // Save to database - TABLE SYNC: Save completed_levels to practice table
    if (user?.id) {
      try {
        const { createClient } = await import("@/lib/supabase/client");
        const supabase = createClient();

        // Get completed level IDs
        const completedLevelIds = updatedLevels
          .filter(level => level.completed)
          .map(level => level.id);

        // Update completed_levels in practice table
        const { error } = await supabase
          .from('practice')
          .update({
            completed_levels: JSON.stringify(completedLevelIds),
          })
          .eq('user_id', user.id)
          .eq('drill_id', drill.id);

        if (error) {
          console.error('Error updating completed levels:', error);
        }
      } catch (error) {
        console.error('Error in updateLevelCompletion:', error);
      }
    }
  };

  // Check if all drills for a day are complete
  const isDayComplete = (day: DayPlan): boolean => {
    if (!(day?.drills?.length ?? 0)) return false;
    return (day.drills ?? []).every(drill => drill?.completed ?? false);
  };

  // Swap a drill with a random drill from the same category
  const swapDrill = async (dayIndex: number, drillIndex: number) => {
    const day = weeklyPlan[dayIndex];
    if (!day || !day.drills[drillIndex]) return;

    const currentDrill = day.drills[drillIndex];
    const currentCategory = currentDrill.category;

    // Set loading state
    setSwappingDrill({ dayIndex, drillIndex });

    // Find drills from the same category
    const categoryDrills = drills.filter(drill => {
      // Match category (case-insensitive, partial match)
      const drillCategory = drill.category.toLowerCase();
      const targetCategory = currentCategory.toLowerCase();
      
      return drillCategory.includes(targetCategory) || 
             targetCategory.includes(drillCategory) ||
             // Also check category mapping for pillar compatibility
             Object.entries(categoryMapping).some(([key, categories]) => 
               categories.some(cat => 
                 cat.toLowerCase().includes(drillCategory) || 
                 drillCategory.includes(cat.toLowerCase())
               ) && categories.some(cat =>
                 cat.toLowerCase().includes(targetCategory) ||
                 targetCategory.includes(cat.toLowerCase())
               )
             );
    });

    // Filter out the current drill to avoid swapping with itself
    const availableDrills = categoryDrills.filter(d => d.id !== currentDrill.id);

    if (availableDrills.length === 0) {
      // If no other drills in category, try to find any drill with similar estimated time
      const similarTimeDrills = drills.filter(d => 
        d.id !== currentDrill.id &&
        Math.abs(d.estimatedMinutes - currentDrill.estimatedMinutes) <= 15
      );
      
      if (similarTimeDrills.length > 0) {
        const randomDrill = similarTimeDrills[Math.floor(Math.random() * similarTimeDrills.length)];
        await replaceDrill(dayIndex, drillIndex, randomDrill);
      } else {
        // No suitable replacement found
        alert('No suitable replacement drill found.');
        setSwappingDrill(null);
      }
      return;
    }

    // Select a random drill from the same category
    const randomDrill = availableDrills[Math.floor(Math.random() * availableDrills.length)];
    
    // Small delay to show loading state
    await new Promise(resolve => setTimeout(resolve, 300));
    
    // DATA SYNC: Replace drill and fetch fresh data from database
    await replaceDrill(dayIndex, drillIndex, randomDrill);
    
    // FORCE EXPAND: Automatically expand the card after swap
    setExpandedScheduleDrill({ dayIndex, drillIndex });
    
    // Show success feedback
    setSwapSuccess({ dayIndex, drillIndex });
    setTimeout(() => {
      setSwapSuccess(null);
    }, 2000);
  };

  const clearDrillFromDay = async (dayIndex: number, drillIndex: number) => {
    const day = weeklyPlan[dayIndex];
    if (!day?.drills || drillIndex < 0 || drillIndex >= day.drills.length) return;

    const drillToRemove = day.drills[drillIndex];

    const updatedPlan: WeeklyPlan = {
      ...weeklyPlan,
      [dayIndex]: {
        ...day,
        drills: day.drills.filter((_, idx) => idx !== drillIndex),
      },
    };

    setWeeklyPlan(updatedPlan);
    setGeneratedPlan(updatedPlan);
    if (typeof window !== 'undefined') {
      localStorage.setItem('weeklyPracticePlans', JSON.stringify(updatedPlan));
    }

    if (!user?.id) return;

    try {
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();

      const today = new Date();
      const currentDay = today.getDay();
      const monday = new Date(today);
      monday.setDate(today.getDate() - (currentDay === 0 ? 6 : currentDay - 1));
      monday.setHours(12, 0, 0, 0);
      const targetDate = new Date(monday);
      targetDate.setDate(monday.getDate() + dayIndex);
      const fallbackDate = targetDate.toISOString().split('T')[0];

      const selectedDate = day.date || fallbackDate;
      const drillIdA = drillToRemove.drill_id || drillToRemove.id;
      const drillIdB = drillToRemove.id;

      let deleteQuery = supabase
        .from('user_drills')
        .delete()
        .eq('user_id', user.id)
        .eq('selected_date', selectedDate);

      if (drillIdA && drillIdB && drillIdA !== drillIdB) {
        deleteQuery = deleteQuery.or(`drill_id.eq.${drillIdA},drill_id.eq.${drillIdB}`);
      } else if (drillIdA) {
        deleteQuery = deleteQuery.eq('drill_id', drillIdA);
      }

      const { error } = await deleteQuery;
      if (error) {
        console.error('Error clearing drill from user_drills:', error);
      }
    } catch (error) {
      console.error('Error clearing drill from database:', error);
    }
  };

  const requestClearDrillFromDay = (dayIndex: number, drillIndex: number) => {
    const drillTitle = weeklyPlan[dayIndex]?.drills?.[drillIndex]?.title || 'this drill';
    setClearDrillConfirm({
      open: true,
      dayIndex,
      drillIndex,
      drillTitle,
    });
  };

  // Replace a drill in the plan
  const replaceDrill = async (dayIndex: number, drillIndex: number, newDrill: Drill) => {
    const day = weeklyPlan[dayIndex];
    if (!day || !day.drills[drillIndex]) return;

    const currentDrill = day.drills[drillIndex];
    
    // DATA SYNC: Fetch fresh drill data from database to get video_url and drill_levels
    let drillData = { ...newDrill };
    try {
      let dbDrill: Record<string, unknown> | null = await fetchDrillRowById(newDrill.id);
      if (!dbDrill) {
        const { createClient } = await import("@/lib/supabase/client");
        const supabase = createClient();
        const { data } = await supabase
          .from("drills")
          .select(
            "drill_id, drill_name, description, video_url, pdf_url, drill_levels, goal, title, category, estimated_minutes"
          )
          .eq("id", newDrill.id)
          .single();
        dbDrill = data ?? null;
      }

      if (dbDrill) {
        const d = dbDrill as Record<string, any>;
        let levels = null;
        if (d.drill_levels) {
          try {
            levels = typeof d.drill_levels === 'string' 
              ? JSON.parse(d.drill_levels)
              : d.drill_levels;
            if (Array.isArray(levels)) {
              levels = levels.map((level: any, idx: number) => ({
                id: level.id || `level-${idx}`,
                name: level.name || level,
                completed: false
              }));
            }
          } catch (e) {
            console.warn('Error parsing drill_levels:', e);
          }
        }

        const desc = (d.description && String(d.description).trim()) || DESCRIPTION_BY_DRILL_ID[newDrill.id] || newDrill.description;
        const mergedGoal =
          d.goal != null && String(d.goal).trim()
            ? String(d.goal).trim()
            : newDrill.goal != null && String(newDrill.goal).trim()
              ? String(newDrill.goal).trim()
              : undefined;
        drillData = {
          ...newDrill,
          drill_id:
            (d as { drill_id?: string }).drill_id != null &&
            String((d as { drill_id?: string }).drill_id).trim()
              ? String((d as { drill_id?: string }).drill_id).trim()
              : (newDrill as { drill_id?: string }).drill_id,
          title: String(d.drill_name ?? d.title ?? newDrill.title),
          pdf_url: d.pdf_url || newDrill.pdf_url,
          youtube_url: d.video_url || newDrill.youtube_url || newDrill.video_url,
          video_url: d.video_url || newDrill.video_url || newDrill.youtube_url,
          description: desc,
          goal: mergedGoal,
          levels: levels || newDrill.levels,
        };
      }
    } catch (error) {
      console.warn('Error fetching drill data after swap:', error);
      // Continue with existing drill data
    }
    
    // Apply XP tiering based on pillar
    const pillar = Object.keys(pillarXPTiering).find(p => 
      drillData.category.toLowerCase().includes(p.toLowerCase()) ||
      p.toLowerCase().includes(drillData.category.toLowerCase())
    );
    const xpValue = pillar ? pillarXPTiering[pillar] : drillData.xpValue;

    const updatedPlan = { ...weeklyPlan };
    updatedPlan[dayIndex] = {
      ...day,
      drills: day.drills.map((d, idx) => 
        idx === drillIndex
          ? {
              ...drillData,
              id: `swapped-${dayIndex}-${drillIndex}-${Date.now()}-${drillData.id}`,
              drill_id:
                (drillData as { drill_id?: string }).drill_id ??
                (newDrill as { drill_id?: string }).drill_id ??
                (typeof newDrill.id === "string" && !String(newDrill.id).startsWith("swapped-")
                  ? newDrill.id
                  : undefined),
              category: drillData.category,
              estimatedMinutes: drillData.estimatedMinutes,
              xpValue: xpValue,
              completed: false, // Reset completion status
              xpEarned: 0,
              facility: currentDrill.facility, // Preserve facility assignment
              isRound: currentDrill.isRound, // Preserve round flag
              contentType: drillData.contentType,
              source: drillData.source,
              description: drillData.description,
            }
          : d
      ),
    };

    // Save to user_drills table in database
    if (user?.id) {
      try {
        const { createClient } = await import("@/lib/supabase/client");
        const supabase = createClient();
        
        // Delete old swapped drill
        await supabase
          .from('user_drills')
          .delete()
          .eq('user_id', user.id)
          .eq('selected_date', day.date)
          .eq('drill_id', currentDrill.id);

        // Insert new swapped drill
        const { error } = await supabase
          .from('user_drills')
          .insert({
            user_id: user.id,
            drill_id: drillData.id,
            selected_date: day.date,
          });
          
        if (error) {
          console.error('Error saving swapped drill to user_drills:', error);
          alert('Failed to save swap to database.');
          setSwappingDrill(null);
          return; // Do not update state on error
        }
      } catch (error) {
        console.error('Database connection error:', error);
        alert('Failed to connect to database.');
        setSwappingDrill(null);
        return; // Do not update state on error
      }
    }

    // Save to localStorage (only after successful DB operation)
    if (typeof window !== 'undefined') {
      localStorage.setItem('weeklyPracticePlans', JSON.stringify(updatedPlan));
    }

    setWeeklyPlan(updatedPlan);
    setGeneratedPlan(updatedPlan);
    setSwappingDrill(null);
  };

  const getDaySummary = (day: DayPlan) => {
    if (!(day?.selected ?? false) || !(day?.drills?.length ?? 0)) return null;
    
    const totalTime = (day.drills ?? []).reduce((sum, d) => sum + (d?.estimatedMinutes ?? 0), 0);
    const categories = [...new Set((day?.drills ?? []).map(d => d?.category).filter(Boolean))];
    
    return {
      dayName: day.dayName,
      totalTime,
      categories: categories.join(' & '),
    };
  };

  // Filter to current user's rounds only — StatsContext fetches all users for leaderboard
  const myRounds = useMemo(() => {
    if (!user?.id || !rounds || rounds.length === 0) return [];
    return rounds.filter((r: any) => r.user_id === user.id);
  }, [rounds, user?.id]);

  const [goals, performanceMetrics] = useMemo(() => {
    const targetGoal = user?.initialHandicap ?? 54;
    const g = getBenchmarkGoals(targetGoal);
    const r1 = (v: number) => Math.round(v * 10) / 10;

    const empty = {
      firPercent: 0, girPercent: 0, gir8ft: 0, gir20ft: 0,
      upAndDownPercent: 0, bunkerSaves: 0, chipInside6ft: 0,
      avgPutts: 0, puttsUnder6ftMake: 0, avgThreePutts: 0,
      teePenalties: 0, approachPenalties: 0, totalPenalties: 0,
      _attempts: { fir: 0, gir: 0, girProximity: 0, upDown: 0, bunker: 0, putts6ft: 0, putts: 0 },
    };

    if (myRounds.length === 0) return [g, empty];

    // Each stat only uses rounds where the player tracked it.
    const tracked = (...keys: RoundStatKey[]) => roundsTrackingStat(myRounds, ...keys);
    const upDownAttempts = (r: (typeof myRounds)[number]) =>
      upAndDownAttempts(r.upAndDownConversions || 0, r.missed || 0, r.created_at ?? r.date);

    // DRIVING: Fairways in Regulation
    const firRounds = tracked("fairways");
    const totalFir = firRounds.reduce(
      (s, r) => s + fairwaysPossibleFor(r.firHit || 0, r.firLeft || 0, r.firRight || 0, r.fairwaysPossible),
      0,
    );
    const firHit = firRounds.reduce((s, r) => s + (r.firHit || 0), 0);
    const firPercent = totalFir > 0 ? (firHit / totalFir) * 100 : 0;

    // APPROACH: GIR + Proximity
    const girRounds = tracked("gir");
    const totalGir = girRounds.reduce((s, r) => s + (r.totalGir || 0), 0);
    const totalHoles = girRounds.reduce((s, r) => s + (r.holes || 18), 0);
    const girPercent = totalHoles > 0 ? (totalGir / totalHoles) * 100 : 0;
    const proximityRounds = tracked("gir_proximity");
    const proximityHoles = proximityRounds.reduce((s, r) => s + (r.holes || 18), 0);
    const totalGir8ft = proximityRounds.reduce((s, r) => s + (r.gir8ft || 0), 0);
    const totalGir20ft = proximityRounds.reduce((s, r) => s + (r.gir20ft || 0), 0);
    const gir8ft = proximityHoles > 0 ? (totalGir8ft / proximityHoles) * 100 : 0;
    const gir20ft = proximityHoles > 0 ? (totalGir20ft / proximityHoles) * 100 : 0;

    // SHORT GAME: Up & Down, Bunker Saves, Chips inside 6ft
    const scrambleRounds = tracked("scrambling");
    const totalUpDownAttempts = scrambleRounds.reduce((s, r) => s + upDownAttempts(r), 0);
    const upDownSuccess = scrambleRounds.reduce((s, r) => s + (r.upAndDownConversions || 0), 0);
    const upAndDownPercent = totalUpDownAttempts > 0 ? (upDownSuccess / totalUpDownAttempts) * 100 : 0;
    const sandRounds = tracked("sand_saves");
    const totalBunkerAttempts = sandRounds.reduce(
      (s, r) => s + sandSaveAttempts(r.bunkerSaves || 0, r.bunkerAttempts || 0),
      0,
    );
    const bunkerSavesCount = sandRounds.reduce((s, r) => s + (r.bunkerSaves || 0), 0);
    const bunkerSaves = totalBunkerAttempts > 0 ? (bunkerSavesCount / totalBunkerAttempts) * 100 : 0;
    const chipRounds = tracked("chipping", "scrambling");
    const chipAttempts = chipRounds.reduce((s, r) => s + upDownAttempts(r), 0);
    const chipInside6ft = chipAttempts > 0 ? (chipRounds.reduce((s, r) => s + (r.chipInside6ft || 0), 0) / chipAttempts) * 100 : 0;

    // PUTTING: Total Putts, < 6ft Make %, 3-Putts
    const puttRounds = tracked("putts");
    const totalPutts = puttRounds.reduce((s, r) => s + (r.totalPutts || 0), 0);
    const avgPutts = puttRounds.length > 0 ? totalPutts / puttRounds.length : 0;
    const shortPuttRounds = tracked("short_putts");
    const totalPuttsUnder6ft = shortPuttRounds.reduce((s, r) => s + (r.puttsUnder6ftAttempts || 0), 0);
    const puttsMadeUnder6ft = shortPuttRounds.reduce((s, r) => s + (r.made6ftAndIn || 0), 0);
    const puttsUnder6ftMake = totalPuttsUnder6ft > 0 ? Math.round((puttsMadeUnder6ft / totalPuttsUnder6ft) * 100) : 0;
    const threePuttRounds = tracked("three_putts");
    const totalThreePutts = threePuttRounds.reduce((s, r) => s + (r.threePutts || 0), 0);
    const avgThreePutts = threePuttRounds.length > 0 ? totalThreePutts / threePuttRounds.length : 0;

    // PENALTIES
    const penaltyRounds = tracked("penalties");
    const pn = penaltyRounds.length;
    const teePenalties = pn > 0 ? penaltyRounds.reduce((s, r) => s + (r.teePenalties || 0), 0) / pn : 0;
    const approachPenalties = pn > 0 ? penaltyRounds.reduce((s, r) => s + (r.approachPenalties || 0), 0) / pn : 0;
    const totalPenalties = pn > 0 ? penaltyRounds.reduce((s, r) => s + (r.totalPenalties || 0), 0) / pn : 0;

    return [g, {
      firPercent: r1(firPercent), girPercent: r1(girPercent), gir8ft: r1(gir8ft), gir20ft: r1(gir20ft),
      upAndDownPercent: r1(upAndDownPercent), bunkerSaves: r1(bunkerSaves), chipInside6ft: r1(chipInside6ft),
      avgPutts: r1(avgPutts), puttsUnder6ftMake: r1(puttsUnder6ftMake), avgThreePutts: r1(avgThreePutts),
      teePenalties: r1(teePenalties), approachPenalties: r1(approachPenalties), totalPenalties: r1(totalPenalties),
      _attempts: {
        fir: totalFir, gir: totalHoles, girProximity: totalGir,
        upDown: totalUpDownAttempts, bunker: totalBunkerAttempts,
        putts6ft: totalPuttsUnder6ft, putts: totalPutts,
      },
    }];
  }, [myRounds, user?.initialHandicap]);

  return (
    <div className="flex-1 w-full flex flex-col bg-background">
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-32">
        <div className="max-w-md mx-auto">
        {/* Header with Name Editing */}
        <div className="pt-6 pb-4">
          <div className="flex items-center justify-between mb-3">
            <h1 className="text-2xl font-bold text-gray-900">Weekly Planner</h1>
            {isEditingName ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={editedName}
                  onChange={(e) => setEditedName(e.target.value)}
                  className="text-sm border-2 border-primary rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary w-32"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleSaveName();
                    } else if (e.key === 'Escape') {
                      handleCancelEdit();
                    }
                  }}
                  disabled={isSavingName}
                />
                <button
                  onClick={handleSaveName}
                  disabled={isSavingName}
                  className="p-1 rounded hover:bg-gray-100 transition-colors disabled:opacity-50"
                >
                  {isSavingName ? (
                    <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Check className="w-4 h-4 text-primary" />
                  )}
                </button>
                <button
                  onClick={handleCancelEdit}
                  disabled={isSavingName}
                  className="p-1 rounded hover:bg-gray-100 transition-colors disabled:opacity-50"
                >
                  <X className="w-4 h-4 text-gray-600" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-gray-700">{userName}</span>
                <button
                  onClick={handleEditName}
                  className="p-1 rounded hover:bg-gray-100 transition-colors"
                  title="Edit name"
                >
                  <Pencil className="w-3 h-3 text-gray-600" />
                </button>
              </div>
            )}
          </div>
          <p className="text-gray-600 text-sm mt-1">Plan your practice for the week</p>
          {totalPracticeMinutes > 0 && (
            <div className="mt-2 text-sm font-medium text-primary">
              Total Time This Week: {Math.floor(totalPracticeMinutes / 60)}h {totalPracticeMinutes % 60}m
            </div>
          )}
        </div>

        <GuidedPracticeSession
          statsAreas={statsAreaRanking}
          roundsCount={rounds.length}
          statsLoading={statsLoading}
          buildSession={buildGuidedSession}
          onAddToSchedule={addGuidedSessionToSchedule}
          onLogPractice={(area, minutes, holes) =>
            holes != null
              ? logFreestylePractice(area, onCourseMinutesForHoles(clampOnCourseHoles(holes)), { holes })
              : logFreestylePractice(area, minutes)
          }
          onViewSchedule={viewScheduleDay}
          onOpenVideo={(url) => setYoutubeModal({ open: true, url })}
        />

        <HomePracticeHandicapCard embedded />

        {/* XP / draw ticket toasts */}
        {xpNotification.show && (
          <div className="fixed bottom-24 left-1/2 transform -translate-x-1/2 z-50 animate-bounce">
            <div className="bg-secondary text-primary px-6 py-3 rounded-full shadow-lg font-bold flex items-center gap-2">
              <Sparkles className="w-5 h-5" />
              <span>+{xpNotification.amount} XP Earned!</span>
            </div>
          </div>
        )}
        {drawNotification.show && (
          <div
            className={`fixed left-1/2 z-50 -translate-x-1/2 ${
              xpNotification.show ? "bottom-40" : "bottom-24"
            }`}
          >
            <div className="flex items-center gap-2 rounded-full bg-[#014421] px-5 py-3 font-semibold text-white shadow-lg">
              <span>
                {drawNotification.ticketsAwarded > 0
                  ? `+${drawNotification.ticketsAwarded} draw ticket${
                      drawNotification.ticketsAwarded === 1 ? "" : "s"
                    }! (${drawNotification.ticketsTotal} total)`
                  : `${drawNotification.minutesToNext} min to your next draw ticket`}
              </span>
            </div>
          </div>
        )}


        {/* Duration Selection Modal */}
        {durationModal.open && durationModal.facility && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-surface rounded-2xl p-6 max-w-sm w-full">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                {facilityInfo[durationModal.facility].label}
              </h3>
              <p className="text-sm text-gray-600 mb-4">Select practice duration</p>
              
              <div className="grid grid-cols-2 gap-3 mb-4">
                {freestyleDurationOptions.map((minutes) => {
                  const xp = freestyleXpForMinutes(minutes);
                  
                  return (
                    <button
                      key={minutes}
                      onClick={() => logFreestylePractice(durationModal.facility!, minutes)}
                      className="p-4 rounded-xl border-2 border-gray-200 hover:border-secondary hover:bg-gray-50 transition-all"
                    >
                      <div className="text-lg font-bold text-gray-900">{minutes}m</div>
                      <div className="text-xs text-gray-600">+{xp} XP</div>
                    </button>
                  );
                })}
              </div>
              
              <button
                onClick={() => setDurationModal({ open: false, facility: null })}
                className="w-full py-2 px-4 rounded-lg bg-gray-100 text-gray-700 font-medium hover:bg-gray-200 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* On-Course Round — adjust holes played (15 min + XP per hole) */}
        {onCourseConfirm.open && (() => {
          const holes = clampOnCourseHoles(onCourseConfirm.holes);
          const minutes = onCourseMinutesForHoles(holes);
          const xp = freestyleXpForMinutes(minutes);

          return (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-surface rounded-2xl p-6 max-w-sm w-full">
              <h3 className="text-lg font-semibold text-gray-900 mb-1">
                How many holes did you play?
              </h3>
              <p className="text-sm text-gray-600 mb-4">
                {onCourseConfirm.label || "On-Course Round"} · {ON_COURSE_MINUTES_PER_HOLE} min per hole
              </p>

              <div className="mb-4 flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={() =>
                    setOnCourseConfirm((prev) => ({
                      ...prev,
                      holes: clampOnCourseHoles(prev.holes - 1),
                    }))
                  }
                  disabled={holes <= ON_COURSE_MIN_HOLES}
                  className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-gray-200 text-gray-700 transition-colors hover:border-secondary hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Fewer holes"
                >
                  <Minus className="h-5 w-5" aria-hidden />
                </button>
                <div className="min-w-[5rem] text-center">
                  <p className="text-4xl font-bold tabular-nums text-gray-900">{holes}</p>
                  <p className="text-xs font-medium text-gray-500">
                    hole{holes === 1 ? "" : "s"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setOnCourseConfirm((prev) => ({
                      ...prev,
                      holes: clampOnCourseHoles(prev.holes + 1),
                    }))
                  }
                  disabled={holes >= ON_COURSE_MAX_HOLES}
                  className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-gray-200 text-gray-700 transition-colors hover:border-secondary hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="More holes"
                >
                  <Plus className="h-5 w-5" aria-hidden />
                </button>
              </div>

              <div className="mb-4 flex flex-wrap justify-center gap-2">
                {ON_COURSE_HOLE_PRESETS.map((preset) => {
                  const active = holes === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        setOnCourseConfirm((prev) => ({ ...prev, holes: preset }))
                      }
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors border-2 ${
                        active
                          ? "border-[#014421] bg-[#014421] text-white"
                          : "border-gray-200 bg-gray-50 text-gray-700 hover:border-secondary hover:bg-gray-100"
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>

              <div className="mb-5 rounded-xl border-2 border-[#FFA500]/30 bg-[#FFF7ED] px-4 py-3 text-center">
                <p className="text-sm font-semibold text-gray-900">
                  {minutes} minutes · +{xp} XP
                </p>
                <p className="mt-0.5 text-xs text-gray-600">
                  {ON_COURSE_MINUTES_PER_HOLE} min × {holes} hole{holes === 1 ? "" : "s"}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={closeOnCourseConfirm}
                  className="py-2 px-4 rounded-lg bg-gray-100 text-gray-700 font-medium hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void logFreestylePractice("On-Course", minutes, { holes });
                  }}
                  className="py-2 px-4 rounded-lg bg-primary text-white font-medium hover:opacity-90 transition-opacity"
                >
                  Log Round
                </button>
              </div>
            </div>
          </div>
          );
        })()}

        {/* Clear Drill Confirmation Modal */}
        {clearDrillConfirm.open && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-surface rounded-2xl p-6 max-w-sm w-full">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Remove Drill
              </h3>
              <p className="text-sm text-gray-600 mb-5">
                Remove "{clearDrillConfirm.drillTitle}" from this day?
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setClearDrillConfirm({ open: false, dayIndex: null, drillIndex: null, drillTitle: '' })}
                  className="py-2 px-4 rounded-lg bg-gray-100 text-gray-700 font-medium hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const { dayIndex, drillIndex } = clearDrillConfirm;
                    setClearDrillConfirm({ open: false, dayIndex: null, drillIndex: null, drillTitle: '' });
                    if (dayIndex != null && drillIndex != null) {
                      clearDrillFromDay(dayIndex, drillIndex);
                    }
                  }}
                  className="py-2 px-4 rounded-lg bg-danger text-white font-medium hover:bg-danger/90 transition-colors"
                >
                  Remove
                </button>
              </div>
            </div>
          </div>
        )}

        {/* XP / draw ticket notifications (schedule view) */}
        {xpNotification.show && (
          <div className="fixed top-20 left-1/2 transform -translate-x-1/2 z-50 animate-bounce">
            <div className="bg-secondary text-white px-6 py-3 rounded-full shadow-lg font-bold text-lg">
              +{xpNotification.amount} XP
            </div>
          </div>
        )}
        {drawNotification.show && (
          <div
            className={`fixed left-1/2 z-50 -translate-x-1/2 ${
              xpNotification.show ? "top-36" : "top-20"
            }`}
          >
            <div className="rounded-full bg-[#014421] px-5 py-2.5 text-sm font-semibold text-white shadow-lg">
              {drawNotification.ticketsAwarded > 0
                ? `+${drawNotification.ticketsAwarded} draw ticket${
                    drawNotification.ticketsAwarded === 1 ? "" : "s"
                  } toward ${drawNotification.prize ?? "50% off a lesson"}`
                : `${drawNotification.minutesToNext} min to next ticket`}
            </div>
          </div>
        )}

        {/* Weekly Training Schedule - Horizontal 7-Day Row (Moved to Bottom) */}
        <div id="weekly-schedule-section" ref={weeklyScheduleRef} className="mb-6 scroll-mt-24">
          <div className="bg-surface rounded-2xl p-4 shadow-sm border border-gray-200 overflow-hidden">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Calendar className="w-5 h-5 shrink-0 text-primary" />
                <h2 className="text-base font-bold text-gray-900 truncate">Weekly Training Schedule</h2>
              </div>
              <div className="flex shrink-0 items-center gap-2">
              {scheduleWeekTotals.total > 0 ? (
                <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-600 tabular-nums">
                  {scheduleWeekTotals.done}/{scheduleWeekTotals.total} done
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => setScheduleExpanded((prev) => !prev)}
                className={PRACTICE_SECTION_TOGGLE_BTN}
                aria-expanded={scheduleExpanded}
                aria-controls="weekly-schedule-content"
                aria-label={scheduleExpanded ? "Collapse weekly training schedule" : "Expand weekly training schedule"}
                title={scheduleExpanded ? "Collapse weekly training schedule" : "Expand weekly training schedule"}
              >
                {scheduleExpanded ? (
                  <ChevronUp className={PRACTICE_SECTION_TOGGLE_ICON} aria-hidden />
                ) : (
                  <ChevronDown className={PRACTICE_SECTION_TOGGLE_ICON} aria-hidden />
                )}
              </button>
              </div>
            </div>

            {/* Schedule Content - Collapsible - Single Day View */}
            {scheduleExpanded && (
              <div id="weekly-schedule-content" className="w-full overflow-hidden" style={{ maxWidth: '100%' }}>
                {/* View Mode Toggle */}
                <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1">
                  {([
                    ['day', 'Day View'],
                    ['weekly', 'Weekly Summary'],
                  ] as const).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setViewMode(mode);
                      }}
                      className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                        viewMode === mode ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* Day View - Single Day Focus */}
                {viewMode === 'day' && (
                  <>
                    <WeekDayStrip
                      weekMonday={scheduleWeekMonday}
                      todayIndex={getTodayDayIndex()}
                      selectedDay={currentDayView}
                      onSelect={setCurrentDayView}
                      days={scheduleDayStatus}
                    />

                {(() => {
                  const day = weeklyPlan[currentDayView];
                  const dayDrills = day?.drills || [];
                  const completedCount = dayDrills.filter(d => d.completed).length;
                  const totalCount = dayDrills.length;
                  const totalMinutes = dayDrills.reduce((sum, d) => sum + (Number(d.estimatedMinutes) || 0), 0);
                  const todayIdx = getTodayDayIndex();
                  const dayLabel =
                    currentDayView === todayIdx
                      ? 'Today'
                      : currentDayView === todayIdx + 1
                        ? 'Tomorrow'
                        : DAY_NAMES[currentDayView];

                  if (dayDrills.length === 0) {
                    const isPast = currentDayView < todayIdx;
                    return (
                      <div className="rounded-xl bg-gray-50 px-4 py-5 text-center w-full">
                        <p className="text-sm font-medium text-gray-700">
                          {isPast
                            ? `Nothing was planned for ${DAY_NAMES[currentDayView]}.`
                            : `Nothing planned for ${dayLabel === 'Today' ? 'today' : dayLabel}.`}
                        </p>
                        {!isPast ? (
                          <button
                            type="button"
                            onClick={() =>
                              document.getElementById('guided-practice')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                            }
                            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#FFA500] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-90"
                          >
                            <Sparkles className="h-4 w-4" aria-hidden />
                            Build a session
                          </button>
                        ) : null}
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-1.5 w-full">
                      <div className="mb-2 flex items-baseline justify-between gap-2">
                        <p className="text-sm font-bold text-gray-900">{dayLabel}</p>
                        <p className="text-xs text-gray-500 tabular-nums">
                          {completedCount}/{totalCount} done
                          {totalMinutes > 0 ? ` · ${totalMinutes} min` : ''}
                        </p>
                      </div>
                      
                      {/* Drill Cards - Full List, Vertical */}
                      {dayDrills.map((drill, drillIdx) => {
                        const actualDrillIndex = dayDrills.findIndex((d: any) => d?.id === drill?.id);
                        const isSwapping = swappingDrill?.dayIndex === currentDayView && swappingDrill?.drillIndex === actualDrillIndex;
                        const justSwapped = swapSuccess?.dayIndex === currentDayView && swapSuccess?.drillIndex === actualDrillIndex;
                        // FORCE EXPAND: Keep expanded after swap or if explicitly set
                        const isExpanded = expandedScheduleDrill?.dayIndex === currentDayView && expandedScheduleDrill?.drillIndex === actualDrillIndex;
                        
                        return (
                          <DrillCard
                            key={`${currentDayView}-${drill.id}-${drillIdx}`}
                            drill={drill}
                            dayIndex={currentDayView}
                            drillIndex={drillIdx}
                            actualDrillIndex={actualDrillIndex}
                            isSwapping={isSwapping}
                            justSwapped={justSwapped}
                            facilityInfo={facilityInfo}
                            onComplete={(dayIdx, drillIdx) => {
                              markDrillComplete(dayIdx, drillIdx);
                              setExpandedScheduleDrill(null);
                            }}
                            onSwap={swapDrill}
                            onClear={requestClearDrillFromDay}
                            onLevelToggle={updateLevelCompletion}
                            onYoutubeOpen={(url) => setYoutubeModal({ open: true, url })}
                            onExpandToggle={(dayIdx, drillIdx) => {
                              if (isExpanded) {
                                setExpandedScheduleDrill(null);
                              } else {
                                setExpandedScheduleDrill({ dayIndex: dayIdx, drillIndex: drillIdx });
                              }
                            }}
                            defaultExpanded={isExpanded}
                            userId={user?.id ?? null}
                            combineBestText={drill.isCombine ? (combineBestByPlannerDrillId.get(drill.id) ?? null) : null}
                            catalogScoring={scoringByDrillKey.get(drill.drill_id ?? drill.id) ?? scoringByDrillKey.get(drill.id)}
                          />
                        );
                      })}
                    </div>
                  );
                })()}
                  </>
                )}

                {/* Weekly Summary View */}
                {viewMode === 'weekly' && (
                  <div className="space-y-2 w-full">
                    {DAY_NAMES.map((dayName, dayIndex) => {
                      const day = weeklyPlan[dayIndex];
                      const dayDrills = day?.drills || [];
                      const completedCount = dayDrills.filter(d => d?.completed).length;
                      const totalCount = dayDrills.length;
                      
                      if (dayDrills.length === 0) return null;
                      
                      return (
                        <div key={dayIndex} className="border border-gray-200 rounded-lg p-2.5">
                          <div className="flex items-center justify-between mb-1.5">
                            <h3 className="text-base font-semibold text-gray-900">{dayName}</h3>
                            {totalCount > 0 && (
                              <span className={`text-sm font-medium ${
                                completedCount === totalCount ? "text-primary" : "text-gray-600"
                              }`}>
                                {completedCount}/{totalCount}
                              </span>
                            )}
                          </div>
                          <div className="space-y-1.5">
                            {dayDrills.map((drill, idx) => {
                              const actualDrillIndex = dayDrills.findIndex((d: any) => d?.id === drill?.id);
                              const isSwapping = swappingDrill?.dayIndex === dayIndex && swappingDrill?.drillIndex === actualDrillIndex;
                              const justSwapped = swapSuccess?.dayIndex === dayIndex && swapSuccess?.drillIndex === actualDrillIndex;
                              const isExpanded = expandedWeeklyDrill?.dayIndex === dayIndex && expandedWeeklyDrill?.drillIndex === idx;
                              return (
                                <DrillCard
                                  key={`weekly-${dayIndex}-${drill.id}-${idx}`}
                                  drill={drill}
                                  dayIndex={dayIndex}
                                  drillIndex={idx}
                                  actualDrillIndex={actualDrillIndex}
                                  isSwapping={isSwapping}
                                  justSwapped={justSwapped}
                                  facilityInfo={facilityInfo}
                                  onComplete={(dayIdx, drillIdx) => {
                                    markDrillComplete(dayIdx, drillIdx);
                                    setExpandedWeeklyDrill(null);
                                  }}
                                  onSwap={swapDrill}
                                  onClear={requestClearDrillFromDay}
                                  onLevelToggle={updateLevelCompletion}
                                  onYoutubeOpen={(url) => setYoutubeModal({ open: true, url })}
                                  onExpandToggle={(dayIdx, drillIdx) => {
                                    if (isExpanded) {
                                      setExpandedWeeklyDrill(null);
                                    } else {
                                      setExpandedWeeklyDrill({ dayIndex: dayIdx, drillIndex: drillIdx });
                                    }
                                  }}
                                  defaultExpanded={isExpanded}
                                  userId={user?.id ?? null}
                                  combineBestText={drill.isCombine ? (combineBestByPlannerDrillId.get(drill.id) ?? null) : null}
                                  catalogScoring={scoringByDrillKey.get(drill.drill_id ?? drill.id) ?? scoringByDrillKey.get(drill.id)}
                                  compact
                                />
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="mb-6 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-base font-bold text-gray-900">More tools</h2>
          <div className="space-y-2">
            <div className="rounded-xl bg-gray-50">
              <button
                type="button"
                onClick={() => setOpenTool((t) => (t === "planner" ? null : "planner"))}
                aria-expanded={openTool === "planner"}
                className="flex w-full items-center gap-3 p-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                  <Calendar className="h-4 w-4 text-[#014421]" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-gray-900">Plan my whole week</span>
                  <span className="block text-xs text-gray-500">Pick days, time and areas. We&apos;ll fill your schedule.</span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${openTool === "planner" ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>

              {openTool === "planner" && (
                <div className="space-y-4 border-t border-gray-200 px-3 pb-3 pt-3">
                  <div>
                    <p className="mb-2 text-xs font-semibold text-gray-700">1. Which days can you practise?</p>
                    <div className="grid grid-cols-7 gap-1.5">
                      {DAY_ABBREVIATIONS.map((abbr, idx) => {
                        const day = weeklyPlan[idx];
                        const isSelected = day?.selected ?? false;
                        const isEditing = selectedDay === idx && isSelected;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => (isSelected && selectedDay !== idx ? setSelectedDay(idx) : toggleDay(idx))}
                            aria-pressed={isSelected}
                            aria-label={DAY_NAMES[idx]}
                            className={`flex flex-col items-center gap-0.5 rounded-xl py-2 transition-colors ${
                              isSelected ? "bg-[#014421] text-white" : "bg-white text-gray-600 ring-1 ring-gray-200"
                            } ${isEditing ? "ring-2 ring-[#FFA500]" : ""}`}
                          >
                            <span className="text-[11px] font-semibold">{abbr.charAt(0)}</span>
                            <span className={`text-[10px] tabular-nums ${isSelected ? "text-white/80" : "text-gray-400"}`}>
                              {(day?.availableTime ?? 0) > 0 ? formatTime(day?.availableTime ?? 0) : "–"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {selectedDay !== null && weeklyPlan[selectedDay]?.selected ? (
                    <>
                      <div>
                        <div className="mb-1 flex items-center justify-between">
                          <p className="text-xs font-semibold text-gray-700">2. How long on {DAY_NAMES[selectedDay]}?</p>
                          <span className="text-sm font-bold text-[#014421] tabular-nums">
                            {formatTime(weeklyPlan[selectedDay]?.availableTime || 0)}
                          </span>
                        </div>
                        <div className="relative py-2">
                          <div className="absolute left-0 right-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-gray-200" />
                          <div
                            className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-[#014421]"
                            style={{ width: `${((weeklyPlan[selectedDay]?.availableTime || 0) / 480) * 100}%` }}
                          />
                          <input
                            type="range"
                            min="0"
                            max="480"
                            step="5"
                            value={weeklyPlan[selectedDay]?.availableTime || 0}
                            onChange={(e) => updateTime(selectedDay, parseInt(e.target.value))}
                            aria-label={`Practice time on ${DAY_NAMES[selectedDay]}`}
                            className="relative z-10 h-4 w-full cursor-pointer appearance-none bg-transparent"
                          />
                        </div>
                        <div className="flex justify-between text-[10px] text-gray-400">
                          <span>0m</span>
                          <span>8h</span>
                        </div>
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-gray-700">Remind me to open the app</p>
                          {(weeklyPlan[selectedDay]?.alertTime) && (
                            <button
                              type="button"
                              onClick={() => updateAlertTime(selectedDay, "")}
                              className="text-[11px] font-semibold text-stone-500"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        <input
                          type="time"
                          value={weeklyPlan[selectedDay]?.alertTime || ""}
                          onChange={(e) => updateAlertTime(selectedDay, e.target.value)}
                          className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm text-stone-900 focus:border-[#014421] focus:outline-none focus:ring-1 focus:ring-[#014421]/30"
                        />
                        <p className="mt-1 text-[10px] text-gray-400">
                          Optional. You’ll get a phone alert at this time on {DAY_NAMES[selectedDay]} (if alerts are enabled).
                        </p>
                      </div>

                      <div>
                        <p className="mb-2 text-xs font-semibold text-gray-700">3. What do you want to work on?</p>
                        <div className="grid grid-cols-3 gap-1.5">
                          {ALL_FACILITIES.map((facilityType) => {
                            const info = facilityInfo[facilityType];
                            const Icon = info.icon;
                            const isOn = weeklyPlan[selectedDay]?.selectedFacilities?.includes(facilityType) || false;
                            return (
                              <button
                                key={facilityType}
                                type="button"
                                onClick={() => toggleFacility(selectedDay, facilityType)}
                                aria-pressed={isOn}
                                className={`flex flex-col items-center gap-1 rounded-xl p-2 text-[11px] font-medium transition-colors ${
                                  isOn ? "bg-[#014421] text-white" : "bg-white text-gray-700 ring-1 ring-gray-200"
                                }`}
                              >
                                <Icon className={`h-4 w-4 ${isOn ? "text-[#FFA500]" : "text-gray-500"}`} aria-hidden />
                                {info.label}
                              </button>
                            );
                          })}
                          {(["9-hole", "18-hole"] as const).map((rt) => {
                            const isOn = weeklyPlan[selectedDay]?.roundType === rt;
                            return (
                              <button
                                key={rt}
                                type="button"
                                onClick={() => setRoundType(selectedDay, rt)}
                                aria-pressed={isOn}
                                className={`flex flex-col items-center gap-1 rounded-xl p-2 text-[11px] font-medium transition-colors ${
                                  isOn ? "bg-[#014421] text-white" : "bg-white text-gray-700 ring-1 ring-gray-200"
                                }`}
                              >
                                <FlagTriangleRight className={`h-4 w-4 ${isOn ? "text-[#FFA500]" : "text-gray-500"}`} aria-hidden />
                                {rt === "9-hole" ? "9-hole round" : "18-hole round"}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <p className="text-[11px] text-gray-500">Tap another green day to set its time and areas.</p>
                    </>
                  ) : (
                    <p className="text-xs text-gray-500">Tap a day to add it, then set your time and areas.</p>
                  )}

                  <button
                    type="button"
                    onClick={() => void buildWeekFromPlanner()}
                    disabled={!canGeneratePlan}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#014421] py-3 text-sm font-semibold text-white transition-colors hover:bg-[#014421]/90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden />
                    Build my week
                  </button>
                </div>
              )}
            </div>

            <div id="coach-insights-section" className="scroll-mt-24 rounded-xl bg-gray-50">
              <button
                type="button"
                onClick={() => setOpenTool((t) => (t === "insights" ? null : "insights"))}
                aria-expanded={openTool === "insights"}
                className="flex w-full items-center gap-3 p-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                  <Sparkles className="h-4 w-4 text-[#014421]" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-gray-900">Coach&apos;s Insights</span>
                  <span className="block text-xs text-gray-500">Your strengths and weaknesses from your rounds</span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${openTool === "insights" ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>
              {openTool === "insights" && (
                <div className="border-t border-gray-200 px-3 pb-3 pt-3">
                  <AIPlayerInsights
                    drills={drills}
                    performanceMetrics={performanceMetrics}
                    goals={goals}
                    roundCount={myRounds.length}
                    showHeader={false}
                  />
                </div>
              )}
            </div>

            <div id="drill-library-section" ref={drillLibraryRef} className="scroll-mt-24 rounded-xl bg-gray-50">
              <button
                type="button"
                onClick={() => setOpenTool((t) => (t === "library" ? null : "library"))}
                aria-expanded={openTool === "library"}
                className="flex w-full items-center gap-3 p-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                  <BookOpen className="h-4 w-4 text-[#014421]" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-gray-900">Drill Library</span>
                  <span className="block text-xs text-gray-500">Browse every drill and add one to your week</span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${openTool === "library" ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>
              {openTool === "library" && (
                <div className="border-t border-gray-200 px-3 pb-3 pt-3">
                  <DrillLibrary onAssignToDay={addDrillToDay} showHeader={false} initialDrillKey={libraryDrillKey} />
                </div>
              )}
            </div>

            <div id="combine-tests-section" ref={combineTestsRef} className="scroll-mt-24 rounded-xl bg-gray-50">
              <button
                type="button"
                onClick={() => setOpenTool((t) => (t === "combine" ? null : "combine"))}
                aria-expanded={openTool === "combine"}
                className="flex w-full items-center gap-3 p-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                  <Target className="h-4 w-4 text-[#014421]" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-gray-900">Combine Tests</span>
                  <span className="block text-xs text-gray-500">Test your skills and climb the leaderboard</span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${openTool === "combine" ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>
              {openTool === "combine" && (
                <div className="border-t border-gray-200 px-3 pb-3 pt-3">
                  <PracticeCombinePicker category={combineCategoryTab} onCategoryChange={setCombineCategoryTab} />
                </div>
              )}
            </div>

            <div id="nutrition-planner-section" ref={nutritionPlannerRef} className="scroll-mt-24 rounded-xl bg-gray-50">
              <button
                type="button"
                onClick={() => setOpenTool((t) => (t === "fuel" ? null : "fuel"))}
                aria-expanded={openTool === "fuel"}
                className="flex w-full items-center gap-3 p-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                  <Apple className="h-4 w-4 text-[#014421]" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-gray-900">Fuel Planner</span>
                  <span className="block text-xs text-gray-500">Water, sodium and carbs for your round</span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${openTool === "fuel" ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>
              {openTool === "fuel" && (
                <div className="border-t border-gray-200 px-3 pb-3 pt-3">
                  <NutritionPlannerPanel userId={user?.id} />
                </div>
              )}
            </div>

            <div id="swing-analyzer-section" className="scroll-mt-24 rounded-xl bg-gray-50">
              <button
                type="button"
                onClick={() => setOpenTool((t) => (t === "analyzer" ? null : "analyzer"))}
                aria-expanded={openTool === "analyzer"}
                className="flex w-full items-center gap-3 p-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                  <PenLine className="h-4 w-4 text-[#014421]" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-gray-900">Swing Analyser</span>
                  <span className="block text-xs text-gray-500">
                    Open a swing video and mark lines or angles
                  </span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${openTool === "analyzer" ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>
              {openTool === "analyzer" && (
                <div className="border-t border-gray-200 px-3 pb-3 pt-3">
                  <LocalSwingAnalyzer compact />
                  <Link
                    href="/practice/swing-analyzer"
                    className="mt-2 flex items-center justify-center gap-1 py-2 text-xs font-semibold text-[#014421] hover:underline"
                  >
                    Open full screen
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </div>
              )}
            </div>

            <div id="wedge-clock-section" className="scroll-mt-24 rounded-xl bg-gray-50">
              <button
                type="button"
                onClick={() => setOpenTool((t) => (t === "wedge-clock" ? null : "wedge-clock"))}
                aria-expanded={openTool === "wedge-clock"}
                className="flex w-full items-center gap-3 p-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                  <Timer className="h-4 w-4 text-[#014421]" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                    Wedge Clock
                    <span className="rounded bg-[#FFA500]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#c77c00]">
                      Beta
                    </span>
                  </span>
                  <span className="block text-xs text-gray-500">
                    Hit to a clock length · log club, goal &amp; carry
                  </span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${openTool === "wedge-clock" ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>
              {openTool === "wedge-clock" && (
                <div className="border-t border-gray-200 px-3 pb-3 pt-3">
                  <WedgeClockTool compact />
                  <Link
                    href="/practice/wedge-clock"
                    className="mt-2 flex items-center justify-center gap-1 py-2 text-xs font-semibold text-[#014421] hover:underline"
                  >
                    Open full screen
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </div>
              )}
            </div>

            <div id="ball-selector-section" className="scroll-mt-24 rounded-xl bg-gray-50">
              <button
                type="button"
                onClick={() => setOpenTool((t) => (t === "ball-selector" ? null : "ball-selector"))}
                aria-expanded={openTool === "ball-selector"}
                className="flex w-full items-center gap-3 p-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                  <CircleDot className="h-4 w-4 text-[#014421]" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                    Ball Selector
                    <span className="rounded bg-[#FFA500]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#c77c00]">
                      Beta
                    </span>
                  </span>
                  <span className="block text-xs text-gray-500">
                    Speed, carry (m/yd) &amp; spin prefs → suggested golf balls
                  </span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${openTool === "ball-selector" ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>
              {openTool === "ball-selector" && (
                <div className="border-t border-gray-200 px-3 pb-3 pt-3">
                  <BallSelector compact />
                  <Link
                    href="/practice/ball-selector"
                    className="mt-2 flex items-center justify-center gap-1 py-2 text-xs font-semibold text-[#014421] hover:underline"
                  >
                    Open full screen
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </div>
              )}
            </div>

            <div id="shaft-identifier-section" className="scroll-mt-24 rounded-xl bg-gray-50">
              <button
                type="button"
                onClick={() => setOpenTool((t) => (t === "shaft-identifier" ? null : "shaft-identifier"))}
                aria-expanded={openTool === "shaft-identifier"}
                className="flex w-full items-center gap-3 p-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                  <Slash className="h-4 w-4 text-[#014421]" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                    Shaft Identifier
                    <span className="rounded bg-[#FFA500]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#c77c00]">
                      Beta
                    </span>
                  </span>
                  <span className="block text-xs text-gray-500">
                    Look up shafts or recommend from head, lie &amp; flight goals
                  </span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${openTool === "shaft-identifier" ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>
              {openTool === "shaft-identifier" && (
                <div className="border-t border-gray-200 px-3 pb-3 pt-3">
                  <ShaftTools compact />
                  <Link
                    href="/practice/shaft-identifier"
                    className="mt-2 flex items-center justify-center gap-1 py-2 text-xs font-semibold text-[#014421] hover:underline"
                  >
                    Open full screen
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </div>
              )}
            </div>

            <div id="feel-log-section" className="scroll-mt-24 rounded-xl bg-gray-50">
              <button
                type="button"
                onClick={() => setOpenTool((t) => (t === "feel" ? null : "feel"))}
                aria-expanded={openTool === "feel"}
                className="flex w-full items-center gap-3 p-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                  <BookHeart className="h-4 w-4 text-[#014421]" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-gray-900">Feel Log</span>
                  <span className="block text-xs text-gray-500">
                    Diary of swing cues · golden anchors &amp; pinned warmup feels
                  </span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${openTool === "feel" ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>
              {openTool === "feel" && (
                <div className="border-t border-gray-200 px-3 pb-3 pt-3">
                  <FeelLog hideHeader />
                  <Link
                    href="/feel-log"
                    className="mt-2 flex items-center justify-center gap-1 py-2 text-xs font-semibold text-[#014421] hover:underline"
                  >
                    Open full screen
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </div>
              )}
            </div>

            <div id="tee-shot-arcade-section" className="scroll-mt-24 rounded-xl bg-gray-50">
              <button
                type="button"
                onClick={() => setOpenTool((t) => (t === "arcade" ? null : "arcade"))}
                aria-expanded={openTool === "arcade"}
                className="flex w-full items-center gap-3 p-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                  <Gamepad2 className="h-4 w-4 text-[#014421]" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-gray-900">Tee Shot Simulator</span>
                  <span className="block text-xs text-gray-500">
                    Fairway % · nine random corridors · score by landing lie
                  </span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${openTool === "arcade" ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>
              {openTool === "arcade" && (
                <div className="border-t border-gray-200 px-2 pb-3 pt-3">
                  <TeeShotSimulator compact />
                  <Link
                    href="/practice/tee-shot-simulator"
                    className="mt-2 flex items-center justify-center gap-1 py-2 text-xs font-semibold text-[#014421] hover:underline"
                  >
                    Open full screen
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </div>
              )}
            </div>

            <div id="approach-shot-section" className="scroll-mt-24 rounded-xl bg-gray-50">
              <button
                type="button"
                onClick={() => setOpenTool((t) => (t === "approach" ? null : "approach"))}
                aria-expanded={openTool === "approach"}
                className="flex w-full items-center gap-3 p-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                  <Crosshair className="h-4 w-4 text-[#014421]" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-gray-900">Approach Shot Simulator</span>
                  <span className="block text-xs text-gray-500">
                    Random greens &amp; hazards · radar or finger dispersion · score /100
                  </span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${openTool === "approach" ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>
              {openTool === "approach" && (
                <div className="border-t border-gray-200 px-2 pb-3 pt-3">
                  <ApproachShotSimulator compact />
                  <Link
                    href="/practice/approach-shot-simulator"
                    className="mt-2 flex items-center justify-center gap-1 py-2 text-xs font-semibold text-[#014421] hover:underline"
                  >
                    Open full screen
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </div>
              )}
            </div>

            <div id="routine-builder-section" className="scroll-mt-24 rounded-xl bg-gray-50">
              <button
                type="button"
                onClick={() => setOpenTool((t) => (t === "routine" ? null : "routine"))}
                aria-expanded={openTool === "routine"}
                className="flex w-full items-center gap-3 p-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                  <ListOrdered className="h-4 w-4 text-[#014421]" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                    Routine builder
                    <span className="rounded bg-[#FFA500]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#c77c00]">
                      Beta
                    </span>
                  </span>
                  <span className="block text-xs text-gray-500">
                    Time your routine · plan stages when you want
                  </span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${openTool === "routine" ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>
              {openTool === "routine" && (
                <div className="border-t border-gray-200 px-3 pb-3 pt-3">
                  <RoutineBuilder compact />
                  <Link
                    href="/practice/routine-builder"
                    className="mt-2 flex items-center justify-center gap-1 py-2 text-xs font-semibold text-[#014421] hover:underline"
                  >
                    Open full screen
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </div>
              )}
            </div>

            <Link href="/practice/year-calendar" className="flex items-center gap-3 rounded-xl bg-gray-50 p-3 text-left">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                <Calendar className="h-4 w-4 text-[#014421]" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-gray-900">Year Calendar</span>
                <span className="block text-xs text-gray-500">Vardon, JOM, JNJG — pick the events you want to play</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
            </Link>

            <Link href="/practice/mobility-screen" className="flex items-center gap-3 rounded-xl bg-gray-50 p-3 text-left">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#014421]/10">
                <PersonStanding className="h-4 w-4 text-[#014421]" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-gray-900">Mobility Screen</span>
                <span className="block text-xs text-gray-500">12 body tests that show what&apos;s holding your swing back</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
            </Link>
          </div>
        </div>

        {/* YouTube Modal */}
        {youtubeModal.open && (
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
            onClick={() => setYoutubeModal({ open: false, url: '' })}
          >
            <div 
              className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-surface p-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex shrink-0 items-center justify-between">
                <h3 className="text-lg font-semibold text-gray-900">Video</h3>
                <button
                  onClick={() => setYoutubeModal({ open: false, url: '' })}
                  className="rounded-lg p-2 transition-colors hover:bg-gray-100"
                  aria-label="Close"
                >
                  <X className="h-5 w-5 text-gray-600" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {bunnyVideoIdFromLink(youtubeModal.url) ? (
                  <DrillBunnyVideo
                    videoId={bunnyVideoIdFromLink(youtubeModal.url)!}
                    autoplay
                    constrained
                  />
                ) : (
                <div className="aspect-video max-h-[min(50vh,420px)] w-full">
                  {(() => {
                    // Convert YouTube URL to embed format
                    const embedUrl = youtubeModal.url.includes('youtube.com/watch?v=')
                      ? youtubeModal.url.replace('youtube.com/watch?v=', 'youtube.com/embed/')
                      : youtubeModal.url.includes('youtu.be/')
                      ? youtubeModal.url.replace('youtu.be/', 'youtube.com/embed/')
                      : youtubeModal.url;
                    
                    const cleanUrl = embedUrl.split('&')[0]; // Remove extra parameters
                    
                    return (
                      <iframe
                        src={cleanUrl}
                        className="h-full w-full rounded-lg"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        title="YouTube video player"
                      />
                    );
                  })()}
                </div>
                )}
              </div>
              <div className="mt-3 shrink-0 border-t border-gray-100 pt-3">
                <button
                  type="button"
                  onClick={() => setYoutubeModal({ open: false, url: "" })}
                  className="w-full rounded-xl bg-[#014421] py-3 text-sm font-bold text-white"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}

