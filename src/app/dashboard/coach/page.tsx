"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Calendar, ChevronRight, FileText, GraduationCap, Loader2, Plus, Search, Sparkles, UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { initials } from "@/components/coach/CoachReportParts";
import { createPlayerGroup, groupsForPlayer, membersOfGroup, usePlayerGroups } from "@/lib/playerGroups";
import { GroupMembersSheet } from "@/components/coaching/GroupMembersSheet";

interface PlayerProfile {
  id: string;
  full_name: string;
  email?: string;
  total_xp: number;
  current_level: number;
  currentStreak: number;
  last_login_date: string;
  handicap: number;
  starting_handicap: number;
}

function nameKey(name: string | null | undefined): string {
  return (name || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function playerMeta(player: PlayerProfile): string {
  const parts: string[] = [];
  const hcp = Number(player.handicap);
  if (player.handicap != null && Number.isFinite(hcp)) parts.push(`Hcp ${hcp >= 0 ? hcp : `+${Math.abs(hcp)}`}`);
  parts.push(`${(Number(player.total_xp) || 0).toLocaleString()} XP`);
  if (player.last_login_date) {
    const d = new Date(player.last_login_date);
    if (!Number.isNaN(d.getTime())) {
      parts.push(`Active ${d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`);
    }
  }
  return parts.join(" · ");
}

export default function CoachesDashboard() {
  const router = useRouter();
  const { user, loading, profileLoading } = useAuth();
  const [players, setPlayers] = useState<PlayerProfile[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const groupsState = usePlayerGroups();
  const [groupFilter, setGroupFilter] = useState<string | null>(null);
  const activeGroup = groupsState.groups.find((g) => g.id === groupFilter) ?? null;
  const activeMemberIds = activeGroup
    ? new Set(membersOfGroup(groupsState, activeGroup.id).map((m) => m.player_id))
    : null;
  const [managingGroup, setManagingGroup] = useState(false);
  const closeManaging = useCallback(() => setManagingGroup(false), []);
  const [addingGroup, setAddingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [groupError, setGroupError] = useState<string | null>(null);

  const addGroup = async () => {
    setGroupError(null);
    const res = await createPlayerGroup(newGroupName);
    if ("error" in res) {
      setGroupError(res.error);
      return;
    }
    setAddingGroup(false);
    setNewGroupName("");
    setGroupFilter(res.group.id);
  };

  useEffect(() => {
    if (loading || profileLoading) return;

    if (!user) {
      router.push("/login");
      return;
    }

    fetchPlayers();
  }, [user, loading, profileLoading, router]);

  const fetchPlayers = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const supabase = createClient();
      const { data, error } = await supabase
        .from("profiles")
        .select(`
          id,
          full_name,
          total_xp,
          current_level,
          "currentStreak",
          last_login_date,
          handicap,
          starting_handicap
        `)
        .order("full_name", { ascending: true });

      if (error) throw error;
      setPlayers(data || []);
    } catch (err) {
      console.error("Error fetching players:", err);
      setError(err instanceof Error ? err.message : "Failed to load players");
    } finally {
      setIsLoading(false);
    }
  };

  const filteredPlayers = players.filter((player) => {
    if (!player.id) return false;
    if (activeMemberIds && !activeMemberIds.has(player.id)) return false;
    if (!searchQuery) return true;
    const term = searchQuery.toLowerCase();
    return (
      (player.full_name && player.full_name.toLowerCase().includes(term)) ||
      (player.email && player.email.toLowerCase().includes(term))
    );
  });

  const nameCounts = new Map<string, number>();
  for (const p of players) {
    const key = nameKey(p.full_name);
    if (key) nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1);
  }
  const duplicateNames = new Set([...nameCounts].filter(([, n]) => n > 1).map(([k]) => k));
  const busy = loading || profileLoading || isLoading;

  return (
    <div className="coach-report-page mx-auto flex w-full min-w-0 max-w-md flex-col overflow-x-hidden">
      <header className="shrink-0 border-b border-[#014421]/10 bg-[#014421] px-4 pb-5 pt-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 py-1.5 pr-2 text-sm font-semibold text-white hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Home
        </Link>
        <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.12em] text-[#FFC966]">
          Session start
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-white">
          Player reports
        </h1>
        <p className="mt-1 text-sm font-medium text-white">
          {busy
            ? "Loading players…"
            : `${players.length} ${players.length === 1 ? "player" : "players"} · tap one to see what they’ve entered`}
        </p>
      </header>

      <div className="w-full flex-1 px-4 pb-32 pt-4">
        <div className="space-y-2">
          <Link
            href="/dashboard/coach/bookings"
            className="coach-report-panel flex w-full items-center gap-3 rounded-2xl px-4 py-3 transition-colors hover:bg-white"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#014421]/10">
              <Calendar className="h-5 w-5 text-[#014421]" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-stone-900">Diary</span>
              <span className="block truncate text-xs text-stone-500">Day, week, and month calendar</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-stone-300" aria-hidden />
          </Link>
          <Link
            href="/dashboard/coach/clinic"
            className="coach-report-panel flex w-full items-center gap-3 rounded-2xl px-4 py-3 transition-colors hover:bg-white"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#014421]/10">
              <GraduationCap className="h-5 w-5 text-[#014421]" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-stone-900">Junior clinic</span>
              <span className="block truncate text-xs text-stone-500">Thursday roll and the club email</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-stone-300" aria-hidden />
          </Link>
          <Link
            href="/dashboard/coach/invoice"
            className="coach-report-panel flex w-full items-center gap-3 rounded-2xl px-4 py-3 transition-colors hover:bg-white"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#014421]/10">
              <FileText className="h-5 w-5 text-[#014421]" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-stone-900">Invoice</span>
              <span className="block truncate text-xs text-stone-500">Build and email the club tax invoice</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-stone-300" aria-hidden />
          </Link>
          <Link
            href="/dashboard/coach/cadet"
            className="coach-report-panel flex w-full items-center gap-3 rounded-2xl px-4 py-3 transition-colors hover:bg-white"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#014421]/10">
              <GraduationCap className="h-5 w-5 text-[#014421]" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-stone-900">Cadet Program</span>
              <span className="block truncate text-xs text-stone-500">Skill board · draft · coach only</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-stone-300" aria-hidden />
          </Link>
        </div>

        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" aria-hidden />
          <input
            type="search"
            placeholder="Search players"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border border-[#014421]/15 bg-white/95 py-2.5 pl-9 pr-3 text-sm text-stone-900 shadow-sm outline-none focus:border-[#014421]"
          />
        </div>

        {groupsState.loaded && !groupsState.available && (
          <p className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            Player groups and talent reports are off. Run supabase/migrations/20261013120000_player_groups.sql in
            Supabase, then reload this page.
          </p>
        )}

        {groupsState.groups.length > 0 && (
          <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1" role="radiogroup" aria-label="Filter by group">
            {[{ id: null as string | null, name: "All players" }, ...groupsState.groups].map((g) => {
              const on = groupFilter === g.id;
              const count = g.id ? membersOfGroup(groupsState, g.id).length : null;
              return (
                <button
                  key={g.id ?? "all"}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setGroupFilter(g.id)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    on ? "bg-[#014421] text-white shadow-sm" : "border border-stone-200 bg-white text-stone-700"
                  }`}
                >
                  {g.name}
                  {count != null && <span className={on ? "ml-1 text-white/70" : "ml-1 text-stone-400"}>{count}</span>}
                </button>
              );
            })}
            {!addingGroup && (
              <button
                type="button"
                onClick={() => setAddingGroup(true)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-dashed border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-500 hover:text-stone-800"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                New group
              </button>
            )}
          </div>
        )}

        {addingGroup && (
          <div className="mt-2 flex gap-2">
            <input
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void addGroup();
              }}
              placeholder="e.g. Development squad"
              maxLength={40}
              autoFocus
              className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#014421]"
            />
            <button
              type="button"
              onClick={() => void addGroup()}
              className="rounded-xl bg-[#014421] px-3 py-2 text-xs font-semibold text-white"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => {
                setAddingGroup(false);
                setNewGroupName("");
                setGroupError(null);
              }}
              className="px-2 text-xs font-semibold text-stone-500"
            >
              Cancel
            </button>
          </div>
        )}
        {groupError && <p className="mt-2 text-xs font-medium text-red-600">{groupError}</p>}

        {activeGroup && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setManagingGroup(true)}
              className="flex items-center justify-center gap-2 rounded-2xl bg-[#014421] px-3 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#01331a]"
            >
              <UserPlus className="h-4 w-4" aria-hidden />
              Add players
            </button>
            <Link
              href={`/dashboard/coach/groups/${activeGroup.id}`}
              className="flex items-center justify-center gap-2 rounded-2xl border border-[#014421]/20 bg-white px-3 py-3 text-sm font-semibold text-[#014421] shadow-sm hover:bg-[#014421]/5"
            >
              <Sparkles className="h-4 w-4" aria-hidden />
              Talent reports
            </Link>
          </div>
        )}

        {activeGroup && managingGroup && (
          <GroupMembersSheet group={activeGroup} players={players} onClose={closeManaging} />
        )}

        {error && (
          <p className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{error}</p>
        )}

        <div className="coach-report-panel mt-3 overflow-hidden rounded-2xl">
          {busy ? (
            <p className="flex items-center justify-center gap-2 py-10 text-sm text-stone-500">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              Loading roster…
            </p>
          ) : filteredPlayers.length === 0 ? (
            <p className="py-10 text-center text-sm text-stone-500">
              {searchQuery
                ? "No players match that search."
                : activeGroup
                  ? `No one in ${activeGroup.name} yet. Tap Add players to pick them.`
                  : "No players yet."}
            </p>
          ) : (
            <ul className="divide-y divide-[#014421]/8">
              {filteredPlayers.map((player) => {
                const name = player.full_name || "Unknown player";
                return (
                  <li key={player.id}>
                    <Link
                      href={`/dashboard/coach/player/${player.id}`}
                      className="coach-hub-player-row flex min-w-0 items-center gap-3 px-4 py-3.5 hover:bg-[rgba(1,68,33,0.04)]"
                    >
                      <span
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#014421] text-sm font-bold text-white"
                        aria-hidden
                      >
                        {initials(name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold text-stone-900">
                          {name}
                        </span>
                        {player.email && <span className="block truncate text-xs text-stone-500">{player.email}</span>}
                        <span className="block truncate text-xs text-stone-500">
                          {playerMeta(player)}
                        </span>
                        {groupsForPlayer(groupsState, player.id).length > 0 && (
                          <span className="mt-1 flex flex-wrap gap-1">
                            {groupsForPlayer(groupsState, player.id).map((g) => (
                              <span
                                key={g.id}
                                className="rounded-full bg-[#014421]/10 px-2 py-0.5 text-[11px] font-semibold text-[#014421]"
                              >
                                {g.name}
                              </span>
                            ))}
                          </span>
                        )}
                        {duplicateNames.has(nameKey(player.full_name)) && (
                          <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            Same name as another account
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-[11px] font-semibold text-[#014421]/60">
                        Brief
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#014421]/35" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
