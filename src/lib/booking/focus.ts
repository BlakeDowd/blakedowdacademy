export const LESSON_FOCUSES = [
  ["full-swing", "Full swing"],
  ["driver", "Driver"],
  ["irons", "Irons"],
  ["wedges", "Wedges"],
  ["short-game", "Short game"],
  ["bunkers", "Bunkers"],
  ["putting", "Putting"],
  ["course", "Course management"],
] as const;

const LEGACY_FOCUSES = [
  ["contact", "Contact"],
  ["direction", "Direction"],
] as const;

const LABELS = new Map<string, string>([...LESSON_FOCUSES, ...LEGACY_FOCUSES]);

export function isLessonFocus(value: string) {
  return LABELS.has(value);
}

export function focusLabel(id: string) {
  return LABELS.get(id) ?? "";
}

const MARKER = /^\[\[([^\]]+)\]\]$/;

export function cleanHandle(raw: string) {
  const value = raw.trim();
  if (!value) return "";
  const url = value.match(/^(?:https?:\/\/)?(?:www\.)?(?:instagram\.com|instagr\.am)\/([A-Za-z0-9._]{1,30})\/?(?:[?#].*)?$/i);
  if (url) return `@${url[1]}`;
  const handle = value.replace(/^@+/, "");
  if (!/^[A-Za-z0-9._]{1,30}$/.test(handle)) return "";
  return `@${handle}`;
}

export function instagramUrl(handle: string) {
  const tagged = cleanHandle(handle);
  if (!tagged) return "";
  return `https://instagram.com/${tagged.slice(1)}`;
}

export type RepeatCadence = "weekly" | "fortnight";

export function isRepeat(value: string): value is RepeatCadence {
  return value === "weekly" || value === "fortnight";
}

export function repeatLabel(value: string) {
  if (value === "weekly") return "Every week";
  if (value === "fortnight") return "Every fortnight";
  return "";
}

export function packNote(focus: string, note: string, handle = "", repeat = "") {
  const lines: string[] = [];
  if (focus && isLessonFocus(focus)) lines.push(`[[${focus}]]`);
  const tagged = cleanHandle(handle);
  if (tagged) lines.push(`[[ig:${tagged}]]`);
  if (isRepeat(repeat)) lines.push(`[[repeat:${repeat}]]`);
  const extra = stripMarkers(note);
  if (extra) lines.push(extra);
  return lines.join("\n");
}

function stripMarkers(note: string) {
  return note
    .split("\n")
    .filter((line) => !MARKER.test(line.trim()))
    .join("\n")
    .trim();
}

function markerValue(note: string, kind: "focus" | "ig" | "repeat") {
  for (const line of note.split("\n")) {
    const match = line.trim().match(MARKER);
    if (!match) continue;
    if (kind === "ig" && match[1].startsWith("ig:")) return match[1].slice(3);
    if (kind === "repeat" && match[1].startsWith("repeat:")) return match[1].slice(7);
    if (kind === "focus" && isLessonFocus(match[1])) return match[1];
  }
  return "";
}

export function unpackBooking(
  focus: string | null | undefined,
  socialHandle: string | null | undefined,
  note: string | null | undefined,
) {
  const text = note ?? "";
  const focusId = focus && isLessonFocus(focus) ? focus : markerValue(text, "focus");
  const handle = cleanHandle(socialHandle || "") || cleanHandle(markerValue(text, "ig"));
  const repeat = markerValue(text, "repeat");
  return {
    focus: focusId,
    handle,
    note: stripMarkers(text),
    repeat: isRepeat(repeat) ? repeat : "",
    payAtLesson: text.includes("[[pay:lesson]]"),
  };
}

export function unpackFocus(focus: string | null | undefined, note: string | null | undefined) {
  const parsed = unpackBooking(focus, null, note);
  return { focus: parsed.focus, note: parsed.note };
}

export function tallyFocus(ids: string[]) {
  const counts = new Map<string, number>();
  for (const id of ids) {
    if (!isLessonFocus(id)) continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([id, count]) => ({ id, label: focusLabel(id), count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function leaderText(votes: { label: string; count: number }[]) {
  if (votes.length === 0) return "No votes yet.";
  const top = votes[0].count;
  const leaders = votes.filter((vote) => vote.count === top).map((vote) => vote.label);
  if (leaders.length === 1) return `${leaders[0]} is ahead.`;
  if (leaders.length === 2) return `${leaders[0]} and ${leaders[1]} are level.`;
  return `${leaders.slice(0, -1).join(", ")} and ${leaders[leaders.length - 1]} are level.`;
}
