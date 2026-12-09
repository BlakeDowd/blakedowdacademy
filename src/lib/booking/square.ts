import { createHmac, timingSafeEqual } from "crypto";
import { BookingError } from "@/lib/booking/errors";

const SQUARE_VERSION = "2025-10-16";

export function squareConfigured() {
  return Boolean(process.env.SQUARE_ACCESS_TOKEN?.trim() && process.env.SQUARE_LOCATION_ID?.trim());
}

/** Card linking needs the public application id as well as the access token. */
export function squareCardConfigured() {
  return squareConfigured() && Boolean(process.env.SQUARE_APPLICATION_ID?.trim());
}

export function squarePublicConfig() {
  if (!squareCardConfigured()) return { enabled: false as const };
  return {
    enabled: true as const,
    applicationId: process.env.SQUARE_APPLICATION_ID?.trim() || "",
    locationId: process.env.SQUARE_LOCATION_ID?.trim() || "",
    sandbox: process.env.SQUARE_ENV?.trim().toLowerCase() === "sandbox",
  };
}

function squareBase() {
  return process.env.SQUARE_ENV?.trim().toLowerCase() === "sandbox"
    ? "https://connect.squareupsandbox.com"
    : "https://connect.squareup.com";
}

function squareHeaders() {
  return {
    Authorization: `Bearer ${process.env.SQUARE_ACCESS_TOKEN?.trim()}`,
    "Square-Version": SQUARE_VERSION,
    "Content-Type": "application/json",
  };
}

export async function createPaymentLink(input: {
  idempotencyKey: string;
  name: string;
  amountCents: number;
  currency: string;
  redirectUrl: string;
  buyerEmail: string;
  note: string;
}): Promise<{ url: string; linkId: string; orderId: string }> {
  if (!squareConfigured()) {
    throw new BookingError("Card payments are not connected yet.", 503);
  }
  const res = await fetch(`${squareBase()}/v2/online-checkout/payment-links`, {
    method: "POST",
    headers: squareHeaders(),
    body: JSON.stringify({
      idempotency_key: input.idempotencyKey,
      description: input.note.slice(0, 255),
      quick_pay: {
        name: input.name.slice(0, 255),
        price_money: { amount: input.amountCents, currency: input.currency },
        location_id: process.env.SQUARE_LOCATION_ID?.trim(),
      },
      checkout_options: {
        allow_tipping: false,
        redirect_url: input.redirectUrl,
        ask_for_shipping_address: false,
        merchant_support_email: process.env.BOOKING_EMAIL_TO?.trim() || "bdowd@pgamember.org.au",
      },
      pre_populated_data: { buyer_email: input.buyerEmail },
      payment_note: input.note.slice(0, 500),
    }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    payment_link?: { id?: string; url?: string; order_id?: string };
    errors?: { detail?: string; code?: string }[];
  };
  if (!res.ok) {
    const detail = json.errors?.[0]?.detail || json.errors?.[0]?.code || `Square returned ${res.status}`;
    throw new BookingError(`Square couldn't start the payment. ${detail}`, 502);
  }
  const link = json.payment_link;
  if (!link?.url || !link.order_id || !link.id) {
    throw new BookingError("Square didn't return a checkout link.", 502);
  }
  return { url: link.url, linkId: link.id, orderId: link.order_id };
}

export async function fetchSquareOrder(orderId: string): Promise<{ state?: string; paymentId?: string } | null> {
  if (!process.env.SQUARE_ACCESS_TOKEN?.trim()) return null;
  const res = await fetch(`${squareBase()}/v2/orders/${orderId}`, { headers: squareHeaders() });
  if (!res.ok) return null;
  const json = (await res.json().catch(() => ({}))) as {
    order?: { state?: string; tenders?: { payment_id?: string }[] };
  };
  const paymentId = json.order?.tenders?.find((tender) => tender.payment_id)?.payment_id;
  return { state: json.order?.state, paymentId };
}

type SquareCard = { id: string; customerId: string; last4: string };

async function squareJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${squareBase()}${path}`, {
    ...init,
    headers: { ...squareHeaders(), ...(init?.headers || {}) },
  });
  const json = (await res.json().catch(() => ({}))) as T & { errors?: { detail?: string; code?: string }[] };
  if (!res.ok) {
    const detail = json.errors?.[0]?.detail || json.errors?.[0]?.code || `Square returned ${res.status}`;
    throw new BookingError(detail, 502);
  }
  return json;
}

export async function customerCard(email: string): Promise<SquareCard | null> {
  if (!squareCardConfigured()) return null;
  const address = email.trim().toLowerCase();
  if (!address.includes("@")) return null;
  const found = await squareJson<{ customers?: { id?: string }[] }>("/v2/customers/search", {
    method: "POST",
    body: JSON.stringify({ query: { filter: { email_address: { exact: address } } } }),
  });
  const customerId = found.customers?.find((customer) => customer.id)?.id;
  if (!customerId) return null;
  const listed = await squareJson<{ cards?: { id?: string; last_4?: string; customer_id?: string; enabled?: boolean }[] }>(
    `/v2/cards?customer_id=${encodeURIComponent(customerId)}`,
  );
  const card = (listed.cards ?? []).find((item) => item.id && item.enabled !== false);
  if (!card?.id) return null;
  return { id: card.id, customerId: card.customer_id || customerId, last4: card.last_4 || "" };
}

export async function saveCustomerCard(input: { name: string; email: string; phone: string; sourceId: string }) {
  if (!squareCardConfigured()) throw new BookingError("Card linking is not connected yet.", 503);
  const email = input.email.trim().toLowerCase();
  if (!email.includes("@") || input.name.trim().length < 2) throw new BookingError("Add your name and email before the card.");
  if (!input.sourceId.trim()) throw new BookingError("The card didn't come through. Try it again.");
  const existing = await squareJson<{ customers?: { id?: string }[] }>("/v2/customers/search", {
    method: "POST",
    body: JSON.stringify({ query: { filter: { email_address: { exact: email } } } }),
  });
  let customerId = existing.customers?.find((customer) => customer.id)?.id || "";
  if (!customerId) {
    const created = await squareJson<{ customer?: { id?: string } }>("/v2/customers", {
      method: "POST",
      body: JSON.stringify({
        idempotency_key: crypto.randomUUID(),
        given_name: input.name.trim().slice(0, 80),
        email_address: email,
        ...(input.phone.trim() ? { phone_number: input.phone.trim().slice(0, 20) } : {}),
      }),
    });
    customerId = created.customer?.id || "";
  }
  if (!customerId) throw new BookingError("Square didn't save the customer.", 502);
  const saved = await squareJson<{ card?: { id?: string; last_4?: string } }>("/v2/cards", {
    method: "POST",
    body: JSON.stringify({
      idempotency_key: crypto.randomUUID(),
      source_id: input.sourceId.trim(),
      card: { customer_id: customerId },
    }),
  });
  if (!saved.card?.id) throw new BookingError("Square didn't link the card.", 502);
  return { last4: saved.card.last_4 || "" };
}

export async function chargeSavedCard(input: { customerId: string; cardId: string; amountCents: number; currency: string; idempotencyKey: string; note: string }) {
  const paid = await squareJson<{ payment?: { id?: string; status?: string; card_details?: { card?: { last_4?: string } } } }>("/v2/payments", {
    method: "POST",
    body: JSON.stringify({
      source_id: input.cardId,
      idempotency_key: input.idempotencyKey,
      amount_money: { amount: input.amountCents, currency: input.currency },
      customer_id: input.customerId,
      location_id: process.env.SQUARE_LOCATION_ID?.trim(),
      autocomplete: true,
      note: input.note.slice(0, 500),
    }),
  });
  if (paid.payment?.status !== "COMPLETED" || !paid.payment.id) {
    throw new BookingError("The saved card didn't take the fee.", 502);
  }
  return { paymentId: paid.payment.id, last4: paid.payment.card_details?.card?.last_4 || "" };
}

export function squareSignatureValid(rawBody: string, signature: string | null) {
  const key = process.env.SQUARE_WEBHOOK_SIGNATURE_KEY?.trim();
  const url = process.env.SQUARE_WEBHOOK_URL?.trim();
  if (!key || !url || !signature) return false;
  const hmac = createHmac("sha256", key).update(url + rawBody).digest("base64");
  const left = Buffer.from(hmac);
  const right = Buffer.from(signature);
  return left.length === right.length && timingSafeEqual(left, right);
}
