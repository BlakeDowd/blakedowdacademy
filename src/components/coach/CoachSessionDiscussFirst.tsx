"use client";

import Link from "next/link";
import { usePracticeHandicap } from "@/hooks/usePracticeHandicap";
import { formatHandicap, weakestArea } from "@/lib/practiceHandicap";
import { TestPlayerButton } from "@/components/coaching/TestPlayerButton";
import {
  SCORING_MILESTONE_LABELS,
  formatWeeklyHoursLabel,
  milestoneToPreset,
  weeklyHoursToPreset,
} from "@/lib/goalPresetConstants";
import { DEFAULT_PLAYER_GOAL, normalizeFocusArea, type FocusHoursSlice } from "@/lib/goalAccountability";
import type { PlayerGoalRow } from "@/types/playerGoals";
import { PracticeHoursShowcase } from "@/components/coach/PracticeHoursShowcase";

export type DiscussStrokeSaver = {
  name: string;
  estimatedGain: number;
  current: string | number;
  goal: string | number;
  unit: string;
};

export type DiscussWeek = {
  actualHours: number;
  commitmentHours: number;
  focusMismatch: boolean;
  focusLabel: string;
  topCategory: string | null;
  avgHours?: number | null;
  avgWeeks?: number;
} | null;

type BriefLine = {
  id: string;
  label: string;
  body: string;
};

/**
 * Session-start briefing — what this player has entered in the app.
 */
export function CoachSessionDiscussFirst({
  playerId,
  playerName,
  playerGoal,
  strokeSaver,
  week,
  focusSlices = [],
  practiceSessionsInRange,
  combineCount,
  roundsInRange,
}: {
  playerId: string;
  playerName: string;
  playerGoal: PlayerGoalRow | null;
  strokeSaver: DiscussStrokeSaver | null;
  week: DiscussWeek;
  focusSlices?: FocusHoursSlice[];
  practiceSessionsInRange: number;
  combineCount: number;
  roundsInRange: number;
}) {
  const hcp = usePracticeHandicap(playerId);
  const practice = hcp.status === "ready" ? hcp.practice : null;
  const playing = hcp.status === "ready" ? hcp.playing : null;
  const weak = practice ? weakestArea(practice) : null;
  const furthest =
    playing != null && practice
      ? practice.areas
          .filter((a) => a.handicap != null)
          .map((a) => ({ area: a, gap: a.handicap! - playing }))
          .sort((a, b) => b.gap - a.gap)[0]
      : null;

  const firstName = playerName.trim().split(/\s+/)[0] || "Player";
  const focus = normalizeFocusArea(playerGoal?.focus_area ?? "Putting");
  const hoursPreset = weeklyHoursToPreset(
    Number(playerGoal?.weekly_hour_commitment ?? DEFAULT_PLAYER_GOAL.weekly_hour_commitment),
  );
  const eliteHoursShortfall =
    !!week &&
    hoursPreset === "15+" &&
    week.commitmentHours > 0 &&
    week.actualHours < week.commitmentHours * 0.5;

  const lines: BriefLine[] = [];

  if (playerGoal) {
    const milestone =
      SCORING_MILESTONE_LABELS[milestoneToPreset(playerGoal.scoring_milestone ?? null)] ??
      playerGoal.scoring_milestone;
    lines.push({
      id: "goals",
      label: `${firstName} set`,
      body: `${milestone} · ${formatWeeklyHoursLabel(hoursPreset)}/wk · focus ${focus}`,
    });
  } else {
    lines.push({
      id: "goals",
      label: "Goals",
      body: `${firstName} hasn’t saved goals on Home yet`,
    });
  }

  lines.push({
    id: "activity",
    label: "In this window",
    body: `${roundsInRange} ${roundsInRange === 1 ? "round" : "rounds"} · ${combineCount} combine ${combineCount === 1 ? "PB" : "PBs"} · ${practiceSessionsInRange} practice ${practiceSessionsInRange === 1 ? "entry" : "entries"}`,
  });

  if (furthest && furthest.gap > 0.4) {
    lines.push({
      id: "gap",
      label: "From their tests",
      body: `${furthest.area.label} ${formatHandicap(furthest.area.handicap!)} vs playing ${formatHandicap(playing!)}`,
    });
  } else if (weak) {
    lines.push({
      id: "weak",
      label: "From their tests",
      body: `${weak.label} ${formatHandicap(weak.handicap!)} (weakest combine area)`,
    });
  }

  if (strokeSaver) {
    lines.push({
      id: "saver",
      label: "From their rounds",
      body: `${strokeSaver.name}: ${strokeSaver.current} → ${strokeSaver.goal} (~${strokeSaver.estimatedGain.toFixed(1)}/rd)`,
    });
  }

  const top = lines.slice(0, 4);

  return (
    <section className="overflow-hidden rounded-2xl border border-[#014421]/15 bg-white px-4 py-4 shadow-sm print:break-inside-avoid">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#014421]">
            What they entered
          </p>
          <h2 className="mt-1 text-2xl font-bold leading-tight text-stone-900">
            Session brief · {firstName}
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Goals, practice hours, rounds and tests from their account.
          </p>
        </div>
        <Link
          href="#coach-report-body"
          className="shrink-0 text-[11px] font-semibold text-[#014421] underline-offset-2 hover:underline"
        >
          Full report ↓
        </Link>
      </div>

      {week ? (
        <div className="mt-4 rounded-2xl border border-[#014421]/12 bg-[#f7faf7] p-3">
          <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.08em] text-[#014421]">
            Practice hours
          </p>
          <PracticeHoursShowcase
            compact
            actualHours={week.actualHours}
            goalHours={week.commitmentHours}
            focusArea={focus}
            focusMismatch={week.focusMismatch}
            topCategory={week.topCategory}
            focusSlices={focusSlices}
            weeklyAvgHours={week.avgHours ?? null}
            weeklyAvgWeeks={week.avgWeeks ?? 4}
            goalsNotSaved={!playerGoal}
            playerFirstName={firstName}
            eliteHoursShortfall={eliteHoursShortfall}
          />
        </div>
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-stone-200 bg-stone-50 px-3 py-3 text-sm text-stone-500">
          No practice hours loaded for last week yet.
        </p>
      )}

      <ul className="mt-4 divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white">
        {top.map((line) => (
          <li key={line.id} className="px-3 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-500">{line.label}</p>
            <p className="mt-0.5 text-[15px] font-medium leading-snug text-stone-900">{line.body}</p>
          </li>
        ))}
      </ul>

      <div className="mt-3">
        <TestPlayerButton playerId={playerId} playerName={playerName} className="w-full" />
      </div>
    </section>
  );
}
