import { BOOKING_TZ, zonedToUtc } from "@/lib/booking/time";

export type ImportedLesson = {
  name: string;
  email: string;
  phone: string;
  type: string;
  start: string;
  end: string;
  note: string;
  paid: boolean;
  acuityId: string;
};

export type LessonImportResult = {
  rows: ImportedLesson[];
  skippedPast: number;
  error: string | null;
};

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

export function parseLessonImport(text: string, now = new Date()): LessonImportResult {
  const raw = text.replace(/^\uFEFF/, "").trim();
  if (!raw) return { rows: [], skippedPast: 0, error: "Choose the appointment export, or paste it here." };
  const table = splitCsv(raw);
  if (table.length < 2) return { rows: [], skippedPast: 0, error: "The file needs a header row and at least one lesson." };
  const headers = table[0].map(headerKey);
  if (headers.includes("code") && !headers.includes("start") && !headers.includes("date")) {
    return { rows: [], skippedPast: 0, error: "That looks like the voucher list. Gift voucher is where codes go. This is for the appointment export." };
  }
  if (!headers.includes("start") && !headers.includes("date")) {
    return { rows: [], skippedPast: 0, error: "That file has no lesson time. Export the appointments, with a start time on each row." };
  }
  if (table.length - 1 > 400) return { rows: [], skippedPast: 0, error: "Bring across 400 lessons at a time." };

  const rows: ImportedLesson[] = [];
  let skippedPast = 0;
  for (const cells of table.slice(1)) {
    const bag: Record<string, string> = {};
    headers.forEach((key, index) => {
      if (key && !bag[key]) bag[key] = (cells[index] ?? "").trim();
    });
    const field = (key: string) => bag[key] ?? "";
    if (isCancelled({ canceled: field("canceled"), status: field("status") })) continue;
    const zone = zoneName(field("zone"));
    const start = parseWhen(field("start") || joinDateTime(field("date"), field("time")), zone);
    if (!start) continue;
    if (start.getTime() <= now.getTime()) {
      skippedPast += 1;
      continue;
    }
    const end = parseWhen(field("end"), zone);
    const name = [field("first"), field("last")].filter(Boolean).join(" ") || field("name");
    if (!name) continue;
    rows.push({
      name,
      email: field("email").toLowerCase(),
      phone: field("phone"),
      type: field("type") || field("kind") || "Lesson",
      start: start.toISOString(),
      end: end && end.getTime() > start.getTime() ? end.toISOString() : "",
      note: field("note"),
      paid: isPaid({ paid: field("paid"), amount: field("amount") }),
      acuityId: field("id").replace(/[^A-Za-z0-9-]/g, "").slice(0, 40),
    });
  }
  if (rows.length === 0 && skippedPast > 0) {
    return { rows: [], skippedPast, error: "Those lessons have already started. This brings across lessons that are still ahead." };
  }
  if (rows.length === 0) return { rows: [], skippedPast, error: "No upcoming lessons were in that file." };
  return { rows, skippedPast, error: null };
}

export function suggestAppointment(typeName: string, lessons: { slug: string; name: string }[]): string {
  const text = typeName.toLowerCase().trim();
  const named = lessons.find((lesson) => lesson.name.toLowerCase() === text);
  if (named) return named.slug;
  const pick = (slug: string) => (lessons.some((lesson) => lesson.slug === slug) ? slug : "");
  if (/scholarship/.test(text)) return pick("scholarship");
  if (/junior/.test(text) && /clinic/.test(text)) return pick("junior-clinic");
  if (/on[- ]?course|playing/.test(text)) return pick("on-course");
  if (/beginner|rusty/.test(text)) return pick("beginner");
  if (/2[\s-]?hour|two[\s-]?hour|2hr|\b120\b/.test(text)) return pick("two-hour");
  if (/junior/.test(text)) return pick("junior");
  if (/hour|private|\b60\b|\b30\b|\b45\b|\b90\b/.test(text)) return pick("hour");
  const fuzzy = lessons.find((lesson) => {
    const name = lesson.name.toLowerCase();
    return name.length > 3 && (text.includes(name) || name.includes(text));
  });
  return fuzzy?.slug ?? "";
}

function joinDateTime(date: string, time: string) {
  if (!date) return "";
  return time ? `${date} ${time}` : date;
}

function isCancelled(bag: { canceled: string; status: string }) {
  if (/^(y|yes|true|1)$/i.test(bag.canceled.trim())) return true;
  return /\b(cancel(?:led|ed)?)\b/i.test(bag.status) && !/\bnot cancel/i.test(bag.status);
}

function isPaid(bag: { paid: string; amount: string }) {
  const flag = bag.paid.toLowerCase();
  if (/^(y|yes|true|paid|1)$/.test(flag)) return true;
  if (/^(n|no|false|unpaid|0)$/.test(flag)) return false;
  const amount = Number(bag.amount.replace(/[^0-9.]/g, ""));
  return Number.isFinite(amount) && amount > 0;
}

function zoneName(value: string) {
  const text = value.trim();
  if (!text || /sydney|aest|aedt/i.test(text)) return BOOKING_TZ;
  try {
    Intl.DateTimeFormat("en-US", { timeZone: text });
    return text;
  } catch {
    return BOOKING_TZ;
  }
}

function parseWhen(value: string, timeZone: string): Date | null {
  let text = value.trim().replace(/\s+/g, " ");
  if (!text) return null;
  text = text.replace(/^(monday|tuesday|wednesday|thursday|friday|saturday|sunday),?\s+/i, "");
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(text)) {
    const parsed = new Date(text);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  let match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})/.exec(text);
  if (match) return zonedToUtc(+match[1], +match[2], +match[3], +match[4], +match[5], timeZone);
  match = /^(\d{1,2}) ([A-Za-z]+) (\d{4}) (\d{1,2}):(\d{2})\s*([ap]m)?/i.exec(text);
  if (match && MONTHS[match[2].toLowerCase()]) return clock(timeZone, +match[3], MONTHS[match[2].toLowerCase()], +match[1], +match[4], +match[5], match[6]);
  match = /^([A-Za-z]+) (\d{1,2}),? (\d{4}) (\d{1,2}):(\d{2})\s*([ap]m)?/i.exec(text);
  if (match && MONTHS[match[1].toLowerCase()]) return clock(timeZone, +match[3], MONTHS[match[1].toLowerCase()], +match[2], +match[4], +match[5], match[6]);
  match = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})(?:[ T](\d{1,2}):(\d{2})\s*([ap]m)?)?/.exec(text);
  if (match) {
    let day = +match[1];
    let month = +match[2];
    if (month > 12 && day <= 12) {
      const swap = day;
      day = month;
      month = swap;
    }
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return clock(timeZone, +match[3], month, day, match[4] ? +match[4] : 0, match[5] ? +match[5] : 0, match[6]);
  }
  return null;
}

function clock(timeZone: string, year: number, month: number, day: number, hour: number, minute: number, ap?: string) {
  let nextHour = hour;
  const meridiem = (ap || "").toLowerCase();
  if (meridiem === "pm" && nextHour < 12) nextHour += 12;
  if (meridiem === "am" && nextHour === 12) nextHour = 0;
  if (nextHour > 23 || minute > 59) return null;
  return zonedToUtc(year, month, day, nextHour, minute, timeZone);
}

function headerKey(value: string) {
  const header = value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (["start", "start time", "starts", "starts at", "appointment start", "datetime", "date time"].includes(header)) return "start";
  if (["end", "end time", "ends", "ends at", "appointment end"].includes(header)) return "end";
  if (["date", "appointment date"].includes(header)) return "date";
  if (["time", "appointment time"].includes(header)) return "time";
  if (["timezone", "time zone"].includes(header)) return "zone";
  if (["first", "first name", "firstname"].includes(header)) return "first";
  if (["last", "last name", "lastname"].includes(header)) return "last";
  if (["name", "client", "client name", "customer"].includes(header)) return "name";
  if (["email", "client email", "e mail"].includes(header)) return "email";
  if (["phone", "mobile", "phone number", "client phone"].includes(header)) return "phone";
  if (["appointment type", "service", "lesson", "lesson type"].includes(header)) return "type";
  if (header === "type") return "kind";
  if (["notes", "note", "client notes"].includes(header)) return "note";
  if (["paid", "payment status"].includes(header)) return "paid";
  if (["amount paid", "paid amount"].includes(header)) return "amount";
  if (["appointment id", "id", "acuity id"].includes(header)) return "id";
  if (["canceled", "cancelled"].includes(header)) return "canceled";
  if (["status"].includes(header)) return "status";
  if (["code", "certificate", "gift code", "voucher", "voucher code"].includes(header)) return "code";
  return "";
}

function splitCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((line) => line.some((value) => value.trim()));
}
