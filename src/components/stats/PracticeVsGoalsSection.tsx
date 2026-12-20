"use client";

import { useEffect, useMemo, useState } from "react";
import {
  buildGoalPracticePlan,
  buildPracticeAllocationByRange,
  formatGoalHours,
  formatPracticeDuration,
  type PracticeVsGoalsRow,
} from "@/lib/practiceVsGoalsModel";
import type { GoalFocusArea, PlayerGoalRow } from "@/types/playerGoals";
import { normalizeFocusArea } from "@/lib/goalAccountability";
import { ReportEmpty, ReportSection } from "@/components/coach/CoachReportParts";
import { ReportGate } from "@/components/coach/CoachReportVisibility";

type Variant = "self" | "coach";

const AREAS: readonly {
  label: string;
  field: "driving" | "irons" | "wedges" | "chipping" | "bunkers" | "putting" | "onCourse" | "mentalStrategy";
  focus: GoalFocusArea;
}[] = [
  { label: "Driving", field: "driving", focus: "Driving" },
  { label: "Irons", field: "irons", focus: "Irons" },
  { label: "Wedges", field: "wedges", focus: "Wedges" },
  { label: "Chipping", field: "chipping", focus: "Chipping" },
  { label: "Bunkers", field: "bunkers", focus: "Bunkers" },
  { label: "Putting", field: "putting", focus: "Putting" },
  { label: "On-course", field: "onCourse", focus: "On-Course" },
  { label: "Mental", field: "mentalStrategy", focus: "Mental/Strategy" },
];

function ProgressTrack({
  label,
  actualMin,
  goalMin,
}: {
  label: string;
  actualMin: number;
  goalMin: number;
}) {
  const pct = goalMin > 0 ? Math.min(100, (actualMin / goalMin) * 100) : actualMin > 0 ? 100 : 0;
  const bar =
    pct >= 100 ? "bg-[#014421]" : pct >= 50 ? "bg-amber-400" : actualMin > 0 ? "bg-rose-500" : "bg-stone-200";

  return (
    <div className="rounded-2xl border border-stone-200 bg-stone-50/80 px-3 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">{label}</p>
        <p className="text-xs font-semibold tabular-nums text-stone-600">{Math.round(pct)}%</p>
      </div>
      <p className="mt-1 text-2xl font-bold tabular-nums text-stone-900">
        {formatPracticeDuration(actualMin)}
        {goalMin > 0 && (
          <span className="ml-1 text-sm font-semibold text-stone-400">
            / {formatGoalHours(goalMin / 60)}
          </span>
        )}
      </p>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white ring-1 ring-stone-200">
        <div className={`h-full rounded-full ${bar}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function PracticeVsGoalsSection({
  practiceRows,
  playerGoalRow,
  playerGoalsLoaded,
  variant = "self",
  typeMatch = "strict",
}: {
  practiceRows: PracticeVsGoalsRow[];
  playerGoalRow: PlayerGoalRow | null;
  playerGoalsLoaded: boolean;
  variant?: Variant;
  /** `coach` uses the same type aliases as the legacy coach allocation block. */
  typeMatch?: "strict" | "coach";
}) {
  const [rangeNow, setRangeNow] = useState(() => new Date());
  useEffect(() => {
    setRangeNow(new Date());
  }, [practiceRows]);
  const byRange = useMemo(
    () => buildPracticeAllocationByRange(practiceRows, typeMatch, rangeNow),
    [practiceRows, typeMatch, rangeNow],
  );
  const plan = useMemo(() => buildGoalPracticePlan(playerGoalRow), [playerGoalRow]);

  const { week, month, all, monthCommitmentWeeks } = byRange;
  const total = (b: typeof week) => AREAS.reduce((s, a) => s + b[a.field], 0);
  const weekTotal = total(week);
  const monthTotal = total(month);
  const hasAnyPractice = weekTotal > 0 || monthTotal > 0 || total(all) > 0;
  const weeklyGoalH = plan?.weeklyHours ?? 0;
  const weekGoalMin = weeklyGoalH * 60;
  const monthGoalMin = weeklyGoalH * monthCommitmentWeeks * 60;
  const who = variant === "self" ? "your" : "their";
  const focus = playerGoalRow ? normalizeFocusArea(playerGoalRow.focus_area) : null;
  const maxAreaMin = Math.max(1, ...AREAS.map((a) => Math.max(week[a.field], month[a.field])));

  const empty = playerGoalsLoaded && !hasAnyPractice;

  return (
    <ReportGate empty={empty}>
      <ReportSection
        title="Practice vs goals"
        subtitle={`Practice logged against ${who} weekly plan. Month covers the last ${Math.round(byRange.monthWindowDays)} days.`}
      >
        {!playerGoalsLoaded ? (
          <p className="text-sm text-stone-500">Loading goals…</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <ProgressTrack label="This week" actualMin={weekTotal} goalMin={weekGoalMin} />
              <ProgressTrack label="This month" actualMin={monthTotal} goalMin={monthGoalMin} />
            </div>
            {!plan && (
              <p className="mt-2 text-[11px] text-stone-400">
                No weekly plan saved yet, so there&apos;s nothing to compare against.
              </p>
            )}

            {hasAnyPractice ? (
              <div className="mt-4 space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#014421]">
                  By area
                </p>
                {AREAS.map((a) => {
                  const weekMin = week[a.field];
                  const monthMin = month[a.field];
                  const allMin = all[a.field];
                  if (weekMin <= 0 && monthMin <= 0 && allMin <= 0) return null;
                  const goalWeek = plan ? (plan.hours[a.focus] ?? 0) : 0;
                  const isFocus = focus != null && a.focus === focus;
                  const width = Math.max(8, (Math.max(weekMin, monthMin) / maxAreaMin) * 100);
                  return (
                    <div key={a.field}>
                      <div className="mb-0.5 flex items-center justify-between gap-2 text-xs">
                        <span className={`font-medium ${isFocus ? "text-[#014421]" : "text-stone-800"}`}>
                          {a.label}
                          {isFocus ? (
                            <span className="ml-1.5 rounded-full bg-[#014421]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#014421]">
                              focus
                            </span>
                          ) : null}
                        </span>
                        <span className="tabular-nums text-stone-600">
                          <span className="font-semibold text-stone-900">{formatPracticeDuration(weekMin)}</span>
                          <span className="text-stone-400"> wk</span>
                          {goalWeek > 0 && (
                            <span className="text-stone-400"> · goal {formatGoalHours(goalWeek)}</span>
                          )}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-stone-100">
                        <div
                          className={`h-full rounded-full ${isFocus ? "bg-[#014421]" : "bg-[#014421]/40"}`}
                          style={{ width: `${width}%` }}
                        />
                      </div>
                      <p className="mt-0.5 text-[10px] tabular-nums text-stone-400">
                        Month {formatPracticeDuration(monthMin)} · All time {formatPracticeDuration(allMin)}
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-3">
                <ReportEmpty>No practice logged yet.</ReportEmpty>
              </div>
            )}
          </>
        )}
      </ReportSection>
    </ReportGate>
  );
}
