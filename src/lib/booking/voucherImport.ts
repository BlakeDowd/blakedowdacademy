export type LessonChoice = { slug: string; name: string; durationMinutes: number };

export type ImportedVoucher = {
  code: string;
  product: string;
  remaining: number | null;
  minutes: number | null;
  name: string;
  email: string;
  expires: string;
  note: string;
};

export type VoucherImport = {
  rows: ImportedVoucher[];
  error: string | null;
};

const ORDER_EXPORT =
  "That file is the Acuity sales list. It records the purchase, not the code someone types in. Copy the unused codes, or paste the certificate list from Acuity, with a code on each line.";

export function parseVoucherImport(text: string): VoucherImport {
  const raw = text.replace(/^\uFEFF/, "").trim();
  if (!raw) return { rows: [], error: "Paste the codes, or choose the file." };
  if (raw.startsWith("[") || raw.startsWith("{")) return parseJson(raw);
  return parseCsv(raw);
}

export function suggestLesson(product: string, lessons: LessonChoice[]): string {
  const text = product.toLowerCase();
  const pick = (slug: string) => (lessons.some((lesson) => lesson.slug === slug) ? slug : "");
  if (/on[- ]?course|playing/.test(text)) return pick("on-course");
  if (/junior/.test(text)) return pick("junior");
  if (/beginner|clinic|rusty/.test(text)) return pick("beginner");
  if (/2[\s-]?hour|two[\s-]?hour|2hr|\b120\b/.test(text)) return pick("two-hour");
  if (/hour|private|\b60\b|pack|lesson/.test(text)) return pick("hour");
  return "";
}

export function lessonsLeft(row: ImportedVoucher, durationMinutes: number): number | null {
  if (row.remaining != null) return row.remaining;
  if (row.minutes == null || durationMinutes < 1) return null;
  return Math.floor(row.minutes / durationMinutes);
}

function parseJson(raw: string): VoucherImport {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { rows: [], error: "That is not a usable certificate list." };
  }
  const list = Array.isArray(data)
    ? data
    : data && typeof data === "object" && Array.isArray((data as { certificates?: unknown }).certificates)
      ? (data as { certificates: unknown[] }).certificates
      : null;
  if (!list) return { rows: [], error: "That is not a usable certificate list." };
  if (list.length > 500) return { rows: [], error: "Import 500 codes at a time." };

  const rows: ImportedVoucher[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const code = cleanCode(record.certificate ?? record.code);
    if (!code) continue;
    const counts = record.remainingCounts;
    let remaining: number | null = null;
    if (counts && typeof counts === "object") {
      remaining = Object.values(counts as Record<string, unknown>).reduce<number>((sum, value) => sum + (Number(value) || 0), 0);
    } else if (record.remaining != null && record.remaining !== "") {
      remaining = Number(record.remaining);
    }
    const minutes = record.remainingMinutes == null || record.remainingMinutes === "" ? null : Number(record.remainingMinutes);
    rows.push({
      code,
      product: String(record.name ?? record.product ?? "").trim(),
      remaining: Number.isFinite(remaining) ? remaining : null,
      minutes: minutes != null && Number.isFinite(minutes) ? minutes : null,
      name: "",
      email: String(record.email ?? "").trim(),
      expires: dateOnly(record.expiration ?? record.expires),
      note: "",
    });
  }
  if (rows.length === 0) return { rows: [], error: "No codes were in that list." };
  return { rows, error: null };
}

function parseCsv(raw: string): VoucherImport {
  const table = splitCsv(raw);
  if (table.length < 2) return { rows: [], error: "The file needs a header row and at least one code." };
  const headers = table[0].map(headerKey);
  if (headers.includes("product") && headers.includes("email") && !headers.includes("code") && headers.some((key) => key === "note" || key === "first")) {
    return { rows: [], error: ORDER_EXPORT };
  }
  if (!headers.includes("code")) {
    return { rows: [], error: "Add a code column. Each unused voucher needs the code the player already has." };
  }
  if (table.length - 1 > 500) return { rows: [], error: "Import 500 codes at a time." };

  const rows: ImportedVoucher[] = [];
  for (const cells of table.slice(1)) {
    const bag: Record<string, string> = {};
    headers.forEach((key, index) => {
      if (key) bag[key] = (cells[index] ?? "").trim();
    });
    const code = cleanCode(bag.code);
    if (!code) continue;
    const remaining = bag.remaining ? Number(bag.remaining) : null;
    const minutes = bag.minutes ? Number(bag.minutes) : null;
    const name = [bag.first, bag.last].filter(Boolean).join(" ") || bag.name || "";
    rows.push({
      code,
      product: bag.product || "",
      remaining: remaining != null && Number.isFinite(remaining) ? remaining : null,
      minutes: minutes != null && Number.isFinite(minutes) ? minutes : null,
      name: bag.product ? name : "",
      email: bag.email || "",
      expires: dateOnly(bag.expires),
      note: bag.note || "",
    });
    if (!bag.product && name) rows[rows.length - 1].product = name;
  }
  if (rows.length === 0) return { rows: [], error: "No codes were in that file." };
  return { rows, error: null };
}

function headerKey(value: string) {
  const header = value.toLowerCase().replace(/[_/]+/g, " ").replace(/\s+/g, " ").trim();
  if (["code", "certificate", "voucher code", "gift code", "gift certificate", "certificate code"].includes(header)) return "code";
  if (["lesson", "product", "products", "certificate name", "package", "gift"].includes(header)) return "product";
  if (["remaining", "left", "remaining count", "appointments", "appointments left", "balance", "quantity"].includes(header)) return "remaining";
  if (["minutes", "remaining minutes"].includes(header)) return "minutes";
  if (["email", "recipient email", "client email", "their email"].includes(header)) return "email";
  if (["name", "recipient", "their name", "recipient name", "client", "client name"].includes(header)) return "name";
  if (["first name", "firstname"].includes(header)) return "first";
  if (["last name", "lastname"].includes(header)) return "last";
  if (["expires", "expiration", "expiry", "expiry date"].includes(header)) return "expires";
  if (["note", "notes", "message"].includes(header)) return "note";
  if (["total", "order total", "payment status"].includes(header)) return "sale";
  return "";
}

function cleanCode(value: unknown) {
  return String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function dateOnly(value: unknown) {
  const text = String(value ?? "").trim();
  if (!text || text === "null") return "";
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const au = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (au) return `${au[3]}-${au[2].padStart(2, "0")}-${au[1].padStart(2, "0")}`;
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
