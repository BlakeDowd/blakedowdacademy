"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ChevronDown, Flame, Plus, Trash2, Bell, X } from "lucide-react";
import {
  createHabit,
  dayLabel,
  deleteHabit,
  fetchHabitHistory,
  fetchHabits,
  formatRemindTime,
  toggleHabitToday,
  type Habit,
  type HabitHistory,
} from "@/lib/habits";
import { usePushOptIn } from "@/hooks/usePushOptIn";

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0]; // Mon–Sun display order
const WEEKDAY_HEADERS = ["M", "T", "W", "T", "F", "S", "S"];

function formatHistoryDate(ymd: string): string {
  const d = new Date(`${ymd}T12:00:00.000Z`);
  return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

function padHistoryGrid(days: HabitHistory["days"]): (HabitHistory["days"][number] | null)[] {
  if (days.length === 0) return [];
  // Align to Monday-start weeks: UTC getUTCDay 0=Sun → pad so first cell is Monday.
  const first = new Date(`${days[0].date}T12:00:00.000Z`);
  const jsDow = first.getUTCDay();
  const mondayIndex = jsDow === 0 ? 6 : jsDow - 1;
  const padded: (HabitHistory["days"][number] | null)[] = Array.from({ length: mondayIndex }, () => null);
  return padded.concat(days);
}

function HabitHistoryPanel({
  habit,
  onChanged,
}: {
  habit: Habit;
  onChanged: () => void;
}) {
  const [history, setHistory] = useState<HabitHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyDate, setBusyDate] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const data = await fetchHabitHistory(habit.id, 84);
    setHistory(data);
    setLoading(false);
  }, [habit.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const onToggleDay = async (date: string, completed: boolean) => {
    setBusyDate(date);
    const res = await toggleHabitToday(habit.id, !completed, date);
    setBusyDate(null);
    if (res.ok) {
      await load();
      onChanged();
    }
  };

  if (loading) {
    return <div className="h-28 animate-pulse rounded-xl bg-stone-100" />;
  }
  if (!history) {
    return <p className="text-xs text-stone-500">Couldn’t load history.</p>;
  }

  const grid = padHistoryGrid(history.days);
  const recent = history.completions.slice(0, 12);

  return (
    <div className="space-y-3 border-t border-stone-100 px-3.5 pb-3.5 pt-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-stone-400">Last 12 weeks</p>
          <p className="mt-0.5 text-sm font-bold tabular-nums text-stone-900">
            {history.stats.completedDays}
            <span className="font-semibold text-stone-400"> / {history.stats.dueDays} due</span>
          </p>
        </div>
        <p className="text-sm font-bold tabular-nums text-[#014421]">{history.stats.rate}%</p>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {WEEKDAY_HEADERS.map((label, i) => (
          <span key={`${label}-${i}`} className="text-center text-[10px] font-semibold text-stone-400">
            {label}
          </span>
        ))}
        {grid.map((day, i) => {
          if (!day) {
            return <span key={`pad-${i}`} className="aspect-square" />;
          }
          const isToday = day.date === history.today;
          const title = `${formatHistoryDate(day.date)}${day.completed ? " · done" : day.due ? " · missed" : " · off"}`;
          return (
            <button
              key={day.date}
              type="button"
              title={title}
              disabled={busyDate === day.date}
              onClick={() => void onToggleDay(day.date, day.completed)}
              className={`aspect-square rounded-md transition-colors disabled:opacity-50 ${
                day.completed
                  ? "bg-[#014421] text-white"
                  : day.due
                    ? "bg-stone-200 text-stone-500"
                    : "bg-stone-50 text-stone-300"
              } ${isToday ? "ring-2 ring-[#FFA500] ring-offset-1" : ""}`}
            >
              <span className="sr-only">{title}</span>
              {day.completed ? <Check className="mx-auto h-3 w-3" strokeWidth={3} aria-hidden /> : null}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3 text-[10px] text-stone-500">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#014421]" /> Done
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-stone-200" /> Missed
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-stone-50 ring-1 ring-stone-200" /> Off day
        </span>
        <span className="text-stone-400">Tap a day to toggle</span>
      </div>

      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-stone-400">Recent completions</p>
        {recent.length === 0 ? (
          <p className="mt-1.5 text-xs text-stone-500">No completions in this window yet.</p>
        ) : (
          <ul className="mt-1.5 divide-y divide-stone-100">
            {recent.map((c) => (
              <li key={c.date} className="flex items-center justify-between py-1.5 text-xs text-stone-700">
                <span className="font-semibold">{formatHistoryDate(c.date)}</span>
                <span className="tabular-nums text-stone-400">
                  {new Date(c.at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function HabitTracker() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [loading, setLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [remindTime, setRemindTime] = useState("07:30");
  const [remindOn, setRemindOn] = useState(true);
  const [days, setDays] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openHistoryId, setOpenHistoryId] = useState<string | null>(null);
  const { state: pushState, busy: pushBusy, enable } = usePushOptIn();

  const refresh = useCallback(async () => {
    const list = await fetchHabits();
    setHabits(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh().catch(() => setLoading(false));
  }, [refresh]);

  const toggleDay = (d: number) => {
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b)));
  };

  const onAdd = async () => {
    const t = title.trim();
    if (!t) return;
    setSaving(true);
    setError(null);
    const res = await createHabit({
      title: t,
      daysOfWeek: days,
      remindTime: remindOn ? remindTime : null,
    });
    setSaving(false);
    if (!res.ok) {
      setError(res.error || "Couldn’t save.");
      if (res.error?.includes("migrations")) setSetupRequired(true);
      return;
    }
    setTitle("");
    setDays([]);
    setRemindOn(true);
    setRemindTime("07:30");
    setAdding(false);
    await refresh();
  };

  const onToggle = async (h: Habit) => {
    const next = !h.completedToday;
    setHabits((prev) =>
      prev.map((x) =>
        x.id === h.id
          ? {
              ...x,
              completedToday: next,
              streak: next ? Math.max(1, x.streak) : Math.max(0, x.streak - (x.completedToday ? 1 : 0)),
            }
          : x,
      ),
    );
    const res = await toggleHabitToday(h.id, next);
    if (!res.ok) await refresh();
    else await refresh();
  };

  const onDelete = async (id: string) => {
    setHabits((prev) => prev.filter((h) => h.id !== id));
    if (openHistoryId === id) setOpenHistoryId(null);
    await deleteHabit(id);
  };

  const doneCount = habits.filter((h) => h.completedToday).length;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-stone-400">Today</p>
        <p className="mt-1 text-2xl font-bold tabular-nums text-stone-900">
          {doneCount}
          <span className="text-base font-semibold text-stone-400"> / {habits.length}</span>
        </p>
        <p className="mt-0.5 text-xs text-stone-500">
          {habits.length === 0
            ? "Add a habit to start building consistency."
            : doneCount === habits.length
              ? "All done — nice work."
              : "Tick each habit when it’s done. Open a habit for history."}
        </p>
      </div>

      {(pushState === "ready" || pushState === "denied" || pushState === "error") && (
        <div className="rounded-2xl border border-stone-200 bg-white px-4 py-3 shadow-sm">
          <p className="text-xs leading-snug text-stone-600">
            {pushState === "denied"
              ? "Phone alerts are blocked. Allow notifications for this site to get habit check-ins."
              : "Enable phone alerts so we can ask if you’ve completed your habits."}
          </p>
          <button
            type="button"
            disabled={pushBusy}
            onClick={() => void enable()}
            className="mt-2 rounded-lg bg-[#014421] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
          >
            {pushBusy ? "Enabling…" : "Enable phone alerts"}
          </button>
        </div>
      )}

      {setupRequired && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Database migration needed: run <code className="font-mono">20261202150000_habits.sql</code> in Supabase.
        </p>
      )}

      {loading ? (
        <div className="h-24 animate-pulse rounded-2xl border border-stone-200 bg-white" />
      ) : (
        <ul className="space-y-2">
          {habits.map((h) => {
            const historyOpen = openHistoryId === h.id;
            return (
              <li
                key={h.id}
                className={`overflow-hidden rounded-2xl border shadow-sm ${
                  h.completedToday ? "border-[#014421]/30 bg-[#014421]/[0.04]" : "border-stone-200 bg-white"
                }`}
              >
                <div className="flex items-stretch">
                  <button
                    type="button"
                    onClick={() => void onToggle(h)}
                    className="flex shrink-0 items-center px-3.5 py-3"
                    aria-label={h.completedToday ? `Mark ${h.title} incomplete` : `Mark ${h.title} complete`}
                  >
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-full border-2 transition-colors ${
                        h.completedToday
                          ? "border-[#014421] bg-[#014421] text-white"
                          : "border-stone-300 bg-white text-transparent"
                      }`}
                    >
                      <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setOpenHistoryId(historyOpen ? null : h.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 py-3 pr-2 text-left"
                    aria-expanded={historyOpen}
                  >
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block text-sm font-bold leading-snug ${
                          h.completedToday ? "text-stone-500 line-through" : "text-stone-900"
                        }`}
                      >
                        {h.title}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500">
                        {h.streak > 0 && (
                          <span className="inline-flex items-center gap-0.5 font-semibold text-orange-600">
                            <Flame className="h-3 w-3" aria-hidden />
                            {h.streak} day{h.streak === 1 ? "" : "s"}
                          </span>
                        )}
                        {h.remindTime && (
                          <span className="inline-flex items-center gap-0.5">
                            <Bell className="h-3 w-3" aria-hidden />
                            {formatRemindTime(h.remindTime)}
                          </span>
                        )}
                        <span>
                          {h.daysOfWeek.length === 0 ? "Every day" : h.daysOfWeek.map(dayLabel).join(" · ")}
                        </span>
                        <span className="font-semibold text-[#014421]">History</span>
                      </span>
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-stone-400 transition-transform ${historyOpen ? "rotate-180" : ""}`}
                      aria-hidden
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => void onDelete(h.id)}
                    className="shrink-0 border-l border-stone-100 px-3 text-stone-400 hover:bg-stone-50 hover:text-red-600"
                    aria-label={`Delete ${h.title}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </div>

                {historyOpen && <HabitHistoryPanel habit={h} onChanged={() => void refresh()} />}
              </li>
            );
          })}
        </ul>
      )}

      {adding ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-stone-900">New habit</p>
            <button type="button" onClick={() => setAdding(false)} className="rounded-full p-1 text-stone-400 hover:bg-stone-100">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <label className="mt-3 block">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-stone-400">Name</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Mobility, journal, putt 20 mins"
              className="mt-1 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-[#014421]"
              maxLength={80}
              autoFocus
            />
          </label>

          <div className="mt-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-stone-400">Days</p>
            <p className="mt-0.5 text-[11px] text-stone-500">Leave all off for every day</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ALL_DAYS.map((d) => {
                const on = days.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => toggleDay(d)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                      on ? "bg-[#014421] text-white" : "bg-stone-100 text-stone-600"
                    }`}
                  >
                    {dayLabel(d)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-stone-800">
              <input
                type="checkbox"
                checked={remindOn}
                onChange={(e) => setRemindOn(e.target.checked)}
                className="h-4 w-4 rounded border-stone-300 text-[#014421]"
              />
              Alert me
            </label>
            <input
              type="time"
              value={remindTime}
              disabled={!remindOn}
              onChange={(e) => setRemindTime(e.target.value)}
              className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm disabled:opacity-40"
            />
          </div>
          <p className="mt-1.5 text-[11px] text-stone-500">We’ll ping you around this time if it isn’t ticked yet.</p>

          {error && <p className="mt-2 text-xs text-red-600">{error}</p>}

          <button
            type="button"
            disabled={saving || !title.trim()}
            onClick={() => void onAdd()}
            className="mt-4 w-full rounded-xl bg-[#014421] py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {saving ? "Saving…" : "Add habit"}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-stone-300 bg-white py-3.5 text-sm font-bold text-stone-700 hover:border-[#014421] hover:text-[#014421]"
        >
          <Plus className="h-4 w-4" aria-hidden />
          Add habit
        </button>
      )}
    </div>
  );
}
