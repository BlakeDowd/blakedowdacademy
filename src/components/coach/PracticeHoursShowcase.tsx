"use client";

import {
  commitmentHealthBarClass,
  commitmentHealthScore,
  type FocusHoursSlice,
} from "@/lib/goalAccountability";
import type { GoalFocusArea } from "@/types/playerGoals";

function fmtHours(h: number): string {
  if (!Number.isFinite(h) || h <= 0) return "0";
  return h < 10 ? h.toFixed(1) : String(Math.round(h * 10) / 10);
}

function statusLabel(pct: number, quiet: boolean): { text: string; className: string } {
  if (quiet) return { text: "No practice logged", className: "bg-stone-100 text-stone-600" };
  if (pct >= 100) return { text: "Goal hit", className: "bg-[#014421]/10 text-[#014421]" };
  if (pct >= 80) return { text: "On track", className: "bg-emerald-50 text-emerald-800" };
  if (pct >= 50) return { text: "Building", className: "bg-amber-50 text-amber-900" };
  return { text: "Below goal", className: "bg-rose-50 text-rose-800" };
}

/**
 * Showcase practice hours: big logged vs goal, track with avg marker, focus split.
 */
export function PracticeHoursShowcase({
  actualHours,
  goalHours,
  focusArea,
  focusMismatch,
  topCategory,
  focusSlices,
  weeklyAvgHours = null,
  weeklyAvgWeeks = 4,
  goalsNotSaved = false,
  playerFirstName = "They",
  eliteHoursShortfall = false,
  compact = false,
}: {
  actualHours: number;
  goalHours: number;
  focusArea: GoalFocusArea;
  focusMismatch: boolean;
  topCategory: string | null;
  focusSlices: FocusHoursSlice[];
  weeklyAvgHours?: number | null;
  weeklyAvgWeeks?: number;
  goalsNotSaved?: boolean;
  playerFirstName?: string;
  eliteHoursShortfall?: boolean;
  /** Tighter layout for the session brief. */
  compact?: boolean;
}) {
  const goal = Math.max(0.25, goalHours);
  const pct = Math.min(100, (actualHours / goal) * 100);
  const avgPct =
    weeklyAvgHours != null && goal > 0 ? Math.min(100, (weeklyAvgHours / goal) * 100) : null;
  const health = commitmentHealthScore(actualHours, goal, focusMismatch);
  const quiet = actualHours < 0.05;
  const status = statusLabel(pct, quiet);
  const maxSlice = Math.max(goal / Math.max(1, focusSlices.length), ...focusSlices.map((s) => s.hours), 0.25);
  const totalSliceHours = focusSlices.reduce((s, x) => s + x.hours, 0);

  return (
    <div className={compact ? "space-y-3" : "space-y-4"}>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-[#014421]/12 bg-[#f3f8f4] px-3 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">Logged</p>
          <p className={`mt-1 font-bold tabular-nums leading-none text-[#014421] ${compact ? "text-3xl" : "text-4xl"}`}>
            {fmtHours(actualHours)}
            <span className="ml-0.5 text-base font-semibold text-[#014421]/55">h</span>
          </p>
          <p className="mt-1.5 text-[11px] text-stone-500">last complete week</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-stone-50 px-3 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">Their goal</p>
          <p className={`mt-1 font-bold tabular-nums leading-none text-stone-800 ${compact ? "text-3xl" : "text-4xl"}`}>
            {fmtHours(goal)}
            <span className="ml-0.5 text-base font-semibold text-stone-400">h</span>
          </p>
          <p className="mt-1.5 text-[11px] text-stone-500">per week</p>
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${status.className}`}>
            {status.text}
          </span>
          <span className="text-xs font-semibold tabular-nums text-stone-600">
            {Math.round(pct)}% of goal
          </span>
        </div>
        <div className="relative h-3.5 w-full overflow-hidden rounded-full bg-stone-100 ring-1 ring-stone-200/80">
          <div
            className={`h-full rounded-full transition-[width] duration-500 ease-out ${commitmentHealthBarClass(health, {
              eliteHoursShortfall,
            })}`}
            style={{ width: `${pct}%` }}
          />
          {avgPct != null && (
            <span
              className="absolute top-1/2 z-[1] h-5 w-0.5 -translate-y-1/2 bg-stone-800"
              style={{ left: `calc(${avgPct}% - 1px)` }}
              title={`${fmtHours(weeklyAvgHours!)}h avg`}
              aria-hidden
            />
          )}
        </div>
        {weeklyAvgHours != null && (
          <p className="mt-1.5 text-[11px] text-stone-500">
            <span className="font-semibold text-stone-700">{fmtHours(weeklyAvgHours)}h</span> avg over last{" "}
            {weeklyAvgWeeks} weeks
            <span className="text-stone-400"> · black mark on the bar</span>
          </p>
        )}
        {goalsNotSaved && (
          <p className="mt-1 text-[11px] text-stone-400">
            Using the default goal until {playerFirstName} saves one on Home.
          </p>
        )}
      </div>

      {focusSlices.length > 0 ? (
        <div>
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#014421]">Where hours went</p>
            <p className="text-[11px] text-stone-500">
              Focus: <span className="font-semibold text-stone-800">{focusArea}</span>
            </p>
          </div>
          <div className="space-y-2">
            {focusSlices
              .slice()
              .sort((a, b) => b.hours - a.hours)
              .map((slice) => {
                const isFocus = slice.area === focusArea;
                const width = Math.max(6, (slice.hours / maxSlice) * 100);
                const share = totalSliceHours > 0 ? Math.round((slice.hours / totalSliceHours) * 100) : 0;
                return (
                  <div key={slice.area}>
                    <div className="mb-0.5 flex items-center justify-between gap-2 text-xs">
                      <span className={`font-medium ${isFocus ? "text-[#014421]" : "text-stone-700"}`}>
                        {slice.area}
                        {isFocus ? (
                          <span className="ml-1.5 rounded-full bg-[#014421]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#014421]">
                            their focus
                          </span>
                        ) : null}
                      </span>
                      <span className="tabular-nums font-semibold text-stone-800">
                        {fmtHours(slice.hours)}h
                        <span className="ml-1 font-medium text-stone-400">{share}%</span>
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-stone-100">
                      <div
                        className={`h-full rounded-full ${isFocus ? "bg-[#014421]" : "bg-[#014421]/35"}`}
                        style={{ width: `${width}%` }}
                      />
                    </div>
                  </div>
                );
              })}
          </div>
          {focusMismatch && topCategory ? (
            <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950">
              Most time went to {topCategory}, but {playerFirstName.toLowerCase()} chose {focusArea} as focus.
            </p>
          ) : !quiet ? (
            <p className="mt-2 text-xs text-stone-500">
              Time logged lines up with their focus on {focusArea}.
            </p>
          ) : null}
        </div>
      ) : (
        !quiet && (
          <p className="text-xs text-stone-500">
            Hours are logged, but not broken down by area yet.
          </p>
        )
      )}
    </div>
  );
}
