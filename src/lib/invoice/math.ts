import type { InvoiceLineItem } from "@/lib/invoice/types";

/** Parse YYYY-MM-DD as a local calendar day. */
export function parseLocalYmd(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

/** Invoice header dates: d/m/yyyy */
export function formatInvoiceDate(ymd: string): string {
  const date = parseLocalYmd(ymd);
  if (!date) return ymd;
  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
}

/** Lesson dates on the description line: d/m (matches current invoices). */
export function formatLessonDate(ymd: string): string {
  const date = parseLocalYmd(ymd);
  if (!date) return ymd;
  return `${date.getDate()}/${date.getMonth() + 1}`;
}

export function todayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Default terms: 30 days after invoice date. */
export function defaultTermsYmd(invoiceDate: string): string {
  const date = parseLocalYmd(invoiceDate) ?? new Date();
  date.setDate(date.getDate() + 30);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function lineTotal(line: InvoiceLineItem): number {
  const qty = Number(line.quantity) || 0;
  const price = Number(line.unitPrice) || 0;
  return Math.round(qty * price * 100) / 100;
}

export function invoiceSubtotal(lines: InvoiceLineItem[]): number {
  return Math.round(lines.reduce((sum, line) => sum + lineTotal(line), 0) * 100) / 100;
}

/** GST included in the total (1/11 of GST-inclusive amount). */
export function gstFromInclusive(total: number): number {
  return Math.round((total / 11) * 100) / 100;
}

/** Quantity shown on the PDF — halves as "1 1/2" like the paper invoice. */
export function formatQuantity(qty: number): string {
  if (!Number.isFinite(qty)) return "0";
  const whole = Math.trunc(qty);
  const frac = Math.round((qty - whole) * 100) / 100;
  if (Math.abs(frac - 0.5) < 0.001) {
    return whole === 0 ? "1/2" : `${whole} 1/2`;
  }
  if (Number.isInteger(qty)) return String(qty);
  return String(qty);
}

export function lineDescriptionWithDates(line: InvoiceLineItem): string {
  const name = line.description.trim();
  const dates = [...line.dates]
    .filter(Boolean)
    .sort()
    .map(formatLessonDate);
  if (dates.length === 0) return name;
  return `${name} ${dates.join(" ")}`.trim();
}

export function money(amount: number): string {
  return `$${amount.toLocaleString("en-AU", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}
