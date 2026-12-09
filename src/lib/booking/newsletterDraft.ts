import { buildAcademyCombinesLeaderboard, COMBINE_LEADERBOARD_OPTIONS } from "@/lib/academyCombinesLeaderboard";
import { BookingError, cleanBookingError } from "@/lib/booking/errors";
import { bookingDb } from "@/lib/booking/service";

export type NewsletterUpdate = {
  id: string;
  title: string;
  detail: string;
};

export type NewsletterWin = {
  id: string;
  name: string;
  line: string;
};

const WINDOW_MS = 21 * 24 * 60 * 60 * 1000;
const SCORE_KINDS = ["round", "combine_pb", "challenge_result"];

type Row = Record<string, unknown>;

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim();
}

function missingTable(error: { message?: string; code?: string } | null) {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /does not exist|schema cache/i.test(error.message || "");
}

function scoreLine(kind: string, meta: Row) {
  const course = text(meta.course);
  if (kind === "round") return `Shot ${text(meta.score) || "a round"}${course ? ` at ${course}` : ""}`;
  if (kind === "combine_pb") return `New personal best${text(meta.display) ? ` · ${text(meta.display)}` : ""}`;
  if (kind === "trophy") return "Unlocked a trophy";
  if (kind === "weekly_goals") return "Hit every weekly goal";
  if (kind === "level_up") return `Reached level ${text(meta.level) || ""}`.trim();
  if (kind === "challenge_result") return text(meta.title) ? `${text(meta.title)} winner` : "Challenge winner";
  return "";
}

export async function loadNewsletterSources() {
  const db = bookingDb();
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const updates: NewsletterUpdate[] = [];
  const wins: NewsletterWin[] = [];

  const drills = await db
    .from("drills")
    .select("id, drill_name, title, description, category, created_at")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(12);
  if (!drills.error) {
    for (const row of (drills.data ?? []) as Row[]) {
      const title = text(row.drill_name) || text(row.title);
      if (!title) continue;
      updates.push({
        id: `drill:${text(row.id)}`,
        title,
        detail: text(row.category) || text(row.description).slice(0, 120),
      });
    }
  } else if (!missingTable(drills.error) && !/column|created_at/i.test(drills.error.message)) {
    throw new BookingError(cleanBookingError(drills.error.message), 503);
  }

  const challenges = await db
    .from("community_challenges")
    .select("id, title, description, created_at")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(8);
  if (!challenges.error) {
    for (const row of (challenges.data ?? []) as Row[]) {
      const title = text(row.title);
      if (!title) continue;
      updates.push({
        id: `challenge:${text(row.id)}`,
        title,
        detail: text(row.description).slice(0, 160),
      });
    }
  } else if (!missingTable(challenges.error)) {
    throw new BookingError(cleanBookingError(challenges.error.message), 503);
  }

  const posts = await db
    .from("community_posts")
    .select("id, author_id, kind, meta, created_at")
    .eq("status", "approved")
    .in("kind", SCORE_KINDS)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(40);
  if (!posts.error) {
    const rows = (posts.data ?? []) as Row[];
    const ids = [...new Set(rows.flatMap((row) => [text(row.author_id), text((row.meta as Row | null)?.winner)]))];
    const people = new Map<string, string>();
    if (ids.filter(Boolean).length > 0) {
      const profiles = await db.from("profiles").select("id, full_name").in("id", ids.filter(Boolean));
      if (!profiles.error) {
        for (const person of (profiles.data ?? []) as Row[]) people.set(text(person.id), text(person.full_name) || "Golfer");
      }
    }
    for (const row of rows) {
      const meta = row.meta && typeof row.meta === "object" ? (row.meta as Row) : {};
      const line = scoreLine(text(row.kind), meta);
      if (!line) continue;
      const winnerName = text(meta.winner_name) || people.get(text(meta.winner)) || "";
      const name = text(row.kind) === "challenge_result" ? winnerName || "Golfer" : people.get(text(row.author_id)) || "Golfer";
      wins.push({ id: `post:${text(row.id)}`, name, line });
    }
  } else if (!missingTable(posts.error)) {
    throw new BookingError(cleanBookingError(posts.error.message), 503);
  }

  const weekly = await weeklyLeaders(db);
  return { updates, wins: [...weekly, ...wins] };
}

function sydneyWeek() {
  const end = new Date();
  const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
  return { start: start.toISOString(), end: end.toISOString() };
}

function hoursLabel(minutes: number) {
  const hours = Math.round((minutes / 60) * 10) / 10;
  return Number.isInteger(hours) ? `${hours} hours` : `${hours.toFixed(1)} hours`;
}

async function weeklyLeaders(db: ReturnType<typeof bookingDb>): Promise<NewsletterWin[]> {
  const week = sydneyWeek();
  const [practice, logs, coaches] = await Promise.all([
    db
      .from("practice")
      .select("id, user_id, test_type, type, notes, created_at, completed_at, total_points, total_weighted_score, gauntlet_score, duration_minutes")
      .gte("created_at", week.start)
      .lt("created_at", week.end)
      .limit(2000),
    db
      .from("practice_logs")
      .select("id, user_id, log_type, sub_type, score, total_points, matrix_score_average, strike_data, notes, created_at, duration_minutes")
      .gte("created_at", week.start)
      .lt("created_at", week.end)
      .limit(2000),
    db.from("profiles").select("id").eq("role", "coach"),
  ]);
  if (practice.error && missingTable(practice.error)) return [];
  if (logs.error && missingTable(logs.error) && practice.error) return [];

  const coachIds = new Set(((coaches.data ?? []) as Row[]).map((row) => text(row.id)));
  const practiceMinutes = new Map<string, number>();
  const logMinutes = new Map<string, number>();
  for (const row of (practice.error ? [] : practice.data ?? []) as Row[]) {
    const id = text(row.user_id);
    const minutes = Number(row.duration_minutes);
    if (!id || coachIds.has(id) || !Number.isFinite(minutes) || minutes <= 0) continue;
    practiceMinutes.set(id, (practiceMinutes.get(id) ?? 0) + minutes);
  }
  for (const row of (logs.error ? [] : logs.data ?? []) as Row[]) {
    const id = text(row.user_id);
    const minutes = Number(row.duration_minutes);
    if (!id || coachIds.has(id) || !Number.isFinite(minutes) || minutes <= 0) continue;
    logMinutes.set(id, (logMinutes.get(id) ?? 0) + minutes);
  }

  const hourLeaders = [...new Set([...practiceMinutes.keys(), ...logMinutes.keys()])]
    .map((id) => ({ id, minutes: Math.max(practiceMinutes.get(id) ?? 0, logMinutes.get(id) ?? 0) }))
    .filter((row) => row.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 3);

  const combineLeaders: { id: string; userId: string; line: string }[] = [];
  if (!practice.error || !logs.error) {
    for (const option of COMBINE_LEADERBOARD_OPTIONS) {
      const board = buildAcademyCombinesLeaderboard(
        option.id,
        practice.error ? [] : (practice.data ?? []),
        logs.error ? [] : (logs.data ?? []),
        new Map(),
        "allTime",
        undefined,
      );
      const best = board.find((row) => row.userId && !coachIds.has(row.userId));
      if (!best) continue;
      combineLeaders.push({
        id: `combine:${option.id}:${best.userId}`,
        userId: best.userId,
        line: `High score · ${option.label} · ${best.scoreDisplay}`,
      });
    }
  }

  const ids = [...new Set([...hourLeaders.map((row) => row.id), ...combineLeaders.map((row) => row.userId)])];
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const profiles = await db.from("profiles").select("id, full_name").in("id", ids);
    if (!profiles.error) {
      for (const person of (profiles.data ?? []) as Row[]) names.set(text(person.id), text(person.full_name) || "Golfer");
    }
  }

  return [
    ...hourLeaders.map((row, index) => ({
      id: `hours:${row.id}`,
      name: names.get(row.id) || "Golfer",
      line: index === 0 ? `Most practice · ${hoursLabel(row.minutes)}` : `${hoursLabel(row.minutes)} of practice`,
    })),
    ...combineLeaders.map((row) => ({
      id: row.id,
      name: names.get(row.userId) || "Golfer",
      line: row.line,
    })),
  ];
}
