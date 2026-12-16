/** Blake Dowd Golf — details from the current tax invoice template. */
export const INVOICE_ISSUER = {
  name: "Blake Dowd Golf",
  addressLines: ["73 Guardian Crescent", "Bligh Park, NSW 2756"],
  phone: "0421409662",
  email: "bdowd@pgamember.org.au",
  abn: "39303805906",
  bsb: "082-112",
  accountNumber: "51-047-9832",
} as const;

export const INVOICE_DEFAULTS = {
  billTo: "Stonecutters Golf Club",
  unitPrice: 100,
  /** Next number after sample invoice 194. */
  nextNumber: 195,
  currency: "AUD",
} as const;

export const INVOICE_STORAGE = {
  draft: "coach-invoice-draft",
  nextNumber: "coach-invoice-next-number",
  history: "coach-invoice-history",
  juniors: "coach-invoice-juniors",
  adults: "coach-invoice-adults",
  customs: "coach-invoice-customs",
} as const;

/** Preset line descriptions that are not junior names. */
export const INVOICE_PRESET_DESCRIPTIONS = [
  "Junior Thursday Training Per Hour",
  "Cadet Training",
  "Charity Golf Day",
] as const;

/** Seed list from Blake's recent club invoices (editable / deletable on device). */
export const INVOICE_DEFAULT_JUNIORS = [
  "Sean Sammons",
  "Kale Dobson",
  "Nicholas Ni",
  "Jack Gillet",
  "Sam Kruger",
  "Milan Kruger",
  "Savanah Webb",
] as const;
