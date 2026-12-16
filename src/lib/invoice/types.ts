export type InvoiceLineItem = {
  id: string;
  /** Student name or item label, e.g. "Sean Sammons" or "Junior Thursday Training Per Hour". */
  description: string;
  /** Lesson / session dates as YYYY-MM-DD (local). Quantity defaults to this count. */
  dates: string[];
  /** Billed units (lessons or hours). Editable when it differs from date count. */
  quantity: number;
  /** Unit price including GST. */
  unitPrice: number;
};

export type InvoiceDraft = {
  invoiceNumber: number;
  /** Invoice date YYYY-MM-DD. */
  invoiceDate: string;
  /** Shown under Terms on the PDF (often the due date). */
  termsDate: string;
  orderNo: string;
  billTo: string;
  /** Club recipients. */
  emails: string[];
  lines: InvoiceLineItem[];
};

export type InvoicePayload = InvoiceDraft & {
  /** Optional note in the email body only. */
  emailNote?: string;
};

/** Sent invoice kept on-device for coach history. */
export type InvoiceHistoryEntry = {
  id: string;
  sentAt: string;
  total: number;
  emailNote?: string;
  draft: InvoiceDraft;
};
