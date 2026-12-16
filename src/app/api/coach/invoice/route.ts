import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { createElement } from "react";
import { requireCoach } from "@/lib/booking/admin";
import { sendInvoiceEmail } from "@/lib/booking/email";
import { LessonInvoicePDF } from "@/lib/invoice/LessonInvoicePDF";
import { INVOICE_DEFAULTS } from "@/lib/invoice/constants";
import { invoiceSubtotal, money, parseLocalYmd } from "@/lib/invoice/math";
import type { InvoiceDraft, InvoiceLineItem } from "@/lib/invoice/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function cleanEmails(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const emails: string[] = [];
  for (const item of value) {
    const email = String(item ?? "")
      .trim()
      .toLowerCase();
    if (!email.includes("@") || seen.has(email)) continue;
    seen.add(email);
    emails.push(email);
  }
  return emails;
}

function cleanLines(value: unknown): InvoiceLineItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((row, index) => {
      const item = row as Partial<InvoiceLineItem>;
      const dates = Array.isArray(item.dates)
        ? item.dates.map((d) => String(d)).filter((d) => !!parseLocalYmd(d))
        : [];
      const quantity = Number(item.quantity);
      const unitPrice = Number(item.unitPrice);
      const kind =
        item.kind === "junior" || item.kind === "adult" || item.kind === "custom" ? item.kind : undefined;
      return {
        id: String(item.id ?? `line-${index}`),
        description: String(item.description ?? "").trim(),
        dates,
        quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : dates.length || 1,
        unitPrice: Number.isFinite(unitPrice) && unitPrice >= 0 ? unitPrice : INVOICE_DEFAULTS.unitPrice,
        ...(kind ? { kind } : {}),
      };
    })
    .filter((line) => line.description.length > 0);
}

function cleanDraft(body: Record<string, unknown> | null): InvoiceDraft | { error: string } {
  if (!body) return { error: "Missing invoice body." };
  const invoiceNumber = Number(body.invoiceNumber);
  if (!Number.isFinite(invoiceNumber) || invoiceNumber <= 0) return { error: "Enter a valid invoice number." };
  const invoiceDate = String(body.invoiceDate ?? "");
  if (!parseLocalYmd(invoiceDate)) return { error: "Pick an invoice date." };
  const termsDate = String(body.termsDate ?? "");
  if (termsDate && !parseLocalYmd(termsDate)) return { error: "Terms date is not valid." };
  const billTo = String(body.billTo ?? "").trim() || INVOICE_DEFAULTS.billTo;
  const emails = cleanEmails(body.emails);
  if (emails.length === 0) return { error: "Add at least one club email." };
  const lines = cleanLines(body.lines);
  if (lines.length === 0) return { error: "Add at least one line item." };
  return {
    invoiceNumber: Math.round(invoiceNumber),
    invoiceDate,
    termsDate,
    orderNo: String(body.orderNo ?? "").trim(),
    billTo,
    emails,
    lines,
  };
}

export async function POST(request: Request) {
  const user = await requireCoach(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in as the coach to send an invoice." }, { status: 401 });
  }

  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const draft = cleanDraft(body);
    if ("error" in draft) {
      return NextResponse.json({ error: draft.error }, { status: 400 });
    }

    const note = String(body?.emailNote ?? "").trim();
    const doc = createElement(LessonInvoicePDF, { draft }) as Parameters<typeof renderToBuffer>[0];
    const rendered = await renderToBuffer(doc);
    const buffer = Buffer.isBuffer(rendered) ? rendered : Buffer.from(rendered);
    const filename = `Lesson_invoice_${draft.invoiceNumber}.pdf`;
    const total = invoiceSubtotal(draft.lines);

    const sent = await sendInvoiceEmail({
      to: draft.emails,
      invoiceNumber: draft.invoiceNumber,
      billTo: draft.billTo,
      totalLabel: money(total),
      note: note || undefined,
      pdfBase64: buffer.toString("base64"),
      filename,
    });

    if (!sent.ok) {
      return NextResponse.json({ error: sent.error || "The invoice email failed." }, { status: 502 });
    }

    return NextResponse.json({
      ok: true,
      invoiceNumber: draft.invoiceNumber,
      total,
      filename,
    });
  } catch (error) {
    console.error("[coach invoice]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not build or send the invoice." },
      { status: 500 },
    );
  }
}
