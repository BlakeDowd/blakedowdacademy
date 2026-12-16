import { instagramUrl } from "@/lib/booking/focus";
import { formatMoney, formatWhen } from "@/lib/booking/time";

const COACH_EMAIL = "bdowd@pgamember.org.au";
const COACH_PHONE = "0421 409 662";

export type BookingMail = {
  kind?: string;
  summary?: string | null;
  offer_name?: string | null;
  starts_at?: string | null;
  customer_name?: string | null;
  customer_email?: string | null;
  customer_phone?: string | null;
  recipient_name?: string | null;
  recipient_email?: string | null;
  recipient_note?: string | null;
  credit_code?: string | null;
  cancel_token?: string | null;
  location?: string | null;
  amount_cents?: number | null;
  list_price_cents?: number | null;
  currency?: string | null;
  purpose?: string | null;
  newsletter?: boolean;
  noshow_fee_cents?: number | null;
  needs_followup?: boolean;
  redeem_slug?: string | null;
  credits?: number | null;
  paid_by_card?: boolean;
  focus_label?: string | null;
  social_handle?: string | null;
  repeat_label?: string | null;
  repeat_dates?: string[] | null;
  group?: boolean;
};

function coachInbox() {
  return process.env.BOOKING_EMAIL_TO?.trim() || process.env.FEEDBACK_EMAIL_TO?.trim() || COACH_EMAIL;
}

function fromAddress() {
  return (
    process.env.BOOKING_EMAIL_FROM?.trim() ||
    process.env.FEEDBACK_EMAIL_FROM?.trim() ||
    "Blake Dowd Golf <onboarding@resend.dev>"
  );
}

function whenLabel(mail: BookingMail) {
  if (!mail.starts_at) return mail.summary || mail.offer_name || "Lesson";
  const date = new Date(mail.starts_at);
  if (Number.isNaN(date.getTime())) return mail.summary || "Lesson";
  return `${mail.offer_name || "Lesson"} · ${formatWhen(date)}`;
}

async function send(params: {
  to: string[];
  bcc?: string[];
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  attachments?: { filename: string; content: string }[];
}): Promise<{ ok: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const recipients = params.to.map((item) => item.trim()).filter(Boolean);
  const hidden = (params.bcc ?? []).map((item) => item.trim()).filter(Boolean);
  if (!apiKey) return { ok: false, error: "RESEND_API_KEY is not set on the server." };
  if (recipients.length === 0) return { ok: false, error: "No email recipient." };
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: fromAddress(),
      to: recipients,
      ...(hidden.length > 0 ? { bcc: hidden } : {}),
      ...(params.replyTo ? { reply_to: params.replyTo } : {}),
      subject: params.subject,
      text: params.text,
      ...(params.html ? { html: params.html } : {}),
      ...(params.attachments?.length ? { attachments: params.attachments } : {}),
    }),
  });
  if (res.ok) return { ok: true };
  const body = (await res.json().catch(() => ({}))) as { message?: string };
  console.warn("[booking email]", res.status, body.message || res.statusText);
  return { ok: false, error: body.message || `Email failed (${res.status}).` };
}

export async function sendInvoiceEmail(args: {
  to: string[];
  invoiceNumber: number;
  billTo: string;
  totalLabel: string;
  note?: string;
  pdfBase64: string;
  filename: string;
}): Promise<{ ok: boolean; error?: string }> {
  const clubs = args.to
    .map((item) => item.trim().toLowerCase())
    .filter((item, index, list) => item.includes("@") && list.indexOf(item) === index);
  const coach = coachInbox().trim().toLowerCase();
  const text = [
    `Hi,`,
    "",
    `Please find attached Tax Invoice ${args.invoiceNumber} for ${args.billTo}.`,
    `Balance due: ${args.totalLabel}.`,
    args.note?.trim() || "",
    "",
    `Blake · ${COACH_PHONE}`,
    COACH_EMAIL,
  ]
    .filter(Boolean)
    .join("\n");
  return send({
    to: clubs,
    bcc: coach && !clubs.includes(coach) ? [coach] : undefined,
    replyTo: coachInbox(),
    subject: `Tax Invoice ${args.invoiceNumber} · Blake Dowd Golf`,
    text,
    attachments: [{ filename: args.filename, content: args.pdfBase64 }],
  });
}

export async function sendBookingEmails(mail: BookingMail, origin: string) {
  const when = whenLabel(mail);
  const location = mail.location || "Stonecutters Ridge Golf Club";
  const tasks: Promise<{ ok: boolean; error?: string }>[] = [];

  if (mail.needs_followup) {
    tasks.push(
      send({
        to: [mail.customer_email || ""],
        replyTo: coachInbox(),
        subject: `Payment received · ${mail.offer_name || "lesson"}`,
        text: [
          `Hi ${mail.customer_name || ""},`,
          "",
          "Square has the payment. The time you picked was taken while the payment was finishing, so Blake will contact you to lock another one in.",
          "",
          `${mail.offer_name || "Lesson"}`,
          location,
          "",
          `Blake · ${COACH_PHONE}`,
        ].join("\n"),
      }),
    );
    tasks.push(
      send({
        to: [coachInbox()],
        replyTo: mail.customer_email || undefined,
        subject: `Paid, time needs a new slot · ${mail.customer_name || "student"}`,
        text: [
          `${mail.customer_name} paid for ${mail.offer_name}, but the held time was no longer free.`,
          mail.customer_email || "",
          mail.customer_phone || "",
          "Pick another time with them and keep the payment in Square.",
        ].join("\n"),
      }),
    );
  } else if (mail.purpose === "noshow") {
    tasks.push(
      send({
        to: [mail.customer_email || ""],
        replyTo: coachInbox(),
        subject: `No-show fee paid · ${mail.offer_name || "lesson"}`,
        text: [`Hi ${mail.customer_name || ""},`, "", "The no-show fee is paid.", "", `Blake · ${COACH_PHONE}`].join("\n"),
      }),
    );
  } else if (mail.kind === "appointment") {
    const cancel = mail.cancel_token ? `${origin}/book/cancel/${mail.cancel_token}` : "";
    tasks.push(
      send({
        to: [mail.customer_email || ""],
        replyTo: coachInbox(),
        subject: `Booked · ${when}`,
        text: [
          `Hi ${mail.customer_name || ""},`,
          "",
          "You're booked.",
          when,
          location,
          mail.focus_label ? (mail.group ? `Your vote for the session focus: ${mail.focus_label}.` : `Focus of the lesson: ${mail.focus_label}.`) : "",
          mail.repeat_label
            ? `Regular appointment: ${mail.repeat_label.toLowerCase()}. ${mail.paid_by_card === false ? "The first lesson is paid at the lesson." : "This payment is for the first lesson."}`
            : "",
          mail.repeat_dates?.length ? `The same time is held for ${mail.repeat_dates.join(", ")}.` : "",
          mail.social_handle ? `Lesson video can go on social media, tagged ${mail.social_handle}.` : "",
          mail.paid_by_card === false
            ? `Pay ${formatMoney(mail.amount_cents || mail.list_price_cents || 0, mail.currency || "AUD")} at the lesson. Cash is fine. No card is taken or stored.`
            : mail.list_price_cents && mail.amount_cents != null && mail.amount_cents < mail.list_price_cents
              ? `This time is tomorrow's rate, ${formatMoney(mail.amount_cents, mail.currency || "AUD")}.`
              : "",
          "",
          cancel ? `Change of plan: cancel from this link until 24 hours before.\n${cancel}` : "",
          mail.noshow_fee_cents
            ? `You accepted this: cancelling inside 24 hours, or missing the lesson, is a ${formatMoney(mail.noshow_fee_cents, mail.currency || "AUD")} fee.`
            : "",
          cancel && mail.paid_by_card !== false && (mail.amount_cents ?? 0) > 0
            ? "Cancelling frees the time. Blake refunds the card from Square."
            : "",
          "",
          `Blake · ${COACH_PHONE}`,
        ]
          .filter(Boolean)
          .join("\n"),
      }),
    );
    tasks.push(
      send({
        to: [coachInbox()],
        replyTo: mail.customer_email || undefined,
        subject: `New booking · ${mail.customer_name || "student"} · ${when}`,
        text: [
          when,
          location,
          mail.customer_name || "",
          mail.customer_email || "",
          mail.customer_phone || "",
          mail.focus_label ? (mail.group ? `Session focus vote: ${mail.focus_label}.` : `Focus of the lesson: ${mail.focus_label}.`) : "",
          mail.repeat_label ? `Regular appointment: ${mail.repeat_label.toLowerCase()}.` : "",
          mail.repeat_dates?.length ? `Held: ${mail.repeat_dates.join(", ")}.` : "",
          mail.social_handle
            ? `Social video: ${mail.social_handle}${instagramUrl(mail.social_handle) ? ` · ${instagramUrl(mail.social_handle)}` : ""}`
            : "",
          mail.newsletter ? "Asked to join the newsletter." : "",
          mail.paid_by_card === false ? "Pay at the lesson. No card taken." : "",
          mail.list_price_cents && mail.amount_cents != null && mail.amount_cents < mail.list_price_cents
            ? `Tomorrow's rate ${formatMoney(mail.amount_cents, mail.currency || "AUD")}.`
            : "",
        ]
          .filter(Boolean)
          .join("\n"),
      }),
    );
  } else if (mail.credit_code) {
    const book = `${origin}/book/${mail.redeem_slug || "hour"}?code=${encodeURIComponent(mail.credit_code)}`;
    const count = mail.credits || 1;
    const lessonWord = count === 1 ? "lesson" : "lessons";
    const buyer = mail.customer_email || "";
    const recipient = mail.recipient_email || buyer;
    tasks.push(
      send({
        to: [buyer],
        replyTo: coachInbox(),
        subject: `Paid · ${mail.offer_name || "lesson"}`,
        text: [
          `Hi ${mail.customer_name || ""},`,
          "",
          `The code is ${mail.credit_code}.`,
          `It covers ${count} ${lessonWord}.`,
          mail.recipient_name ? `It is for ${mail.recipient_name}.` : "",
          mail.recipient_note || "",
          `Book a time here: ${book}`,
          "",
          `Blake · ${COACH_PHONE}`,
        ].join("\n"),
      }),
    );
    if (recipient && recipient !== buyer) {
      tasks.push(
        send({
          to: [recipient],
          replyTo: buyer,
          subject: `${mail.customer_name || "Someone"} sent you a golf lesson`,
          text: [
            `Hi ${mail.recipient_name || ""},`,
            "",
            `${mail.customer_name || "Someone"} bought you ${mail.offer_name || "a lesson"} at ${location}.`,
            mail.recipient_note || "",
            `The code is ${mail.credit_code}.`,
            `Pick a time here: ${book}`,
            "",
            `Blake · ${COACH_PHONE}`,
          ].join("\n"),
        }),
      );
    }
    tasks.push(
      send({
        to: [coachInbox()],
        replyTo: buyer || undefined,
        subject: `New ${mail.kind === "voucher" ? "voucher" : "pack"} · ${mail.customer_name || "buyer"}`,
        text: [
          mail.offer_name || "",
          `Code ${mail.credit_code}`,
          mail.customer_name || "",
          buyer,
          recipient !== buyer ? `For ${mail.recipient_name || ""} <${recipient}>` : "",
        ]
          .filter(Boolean)
          .join("\n"),
      }),
    );
  }

  await Promise.all(tasks);
}

export async function sendCancellationEmail(mail: BookingMail) {
  const when = whenLabel(mail);
  await send({
    to: [mail.customer_email || ""],
    replyTo: coachInbox(),
    subject: `Cancelled · ${when}`,
    text: [
      `Hi ${mail.customer_name || ""},`,
      "",
      `${when} is cancelled. The time is free again.`,
      mail.paid_by_card ? "Blake will refund the card from Square." : "",
      "",
      `Blake · ${COACH_PHONE}`,
    ]
      .filter(Boolean)
      .join("\n"),
  });
  await send({
    to: [coachInbox()],
    replyTo: mail.customer_email || undefined,
    subject: `Cancelled · ${mail.customer_name || "student"} · ${when}`,
    text: [when, mail.customer_name || "", mail.customer_email || "", mail.paid_by_card ? "Refund the card in Square." : ""]
      .filter(Boolean)
      .join("\n"),
  });
}

export async function sendWaitlistJoined(input: {
  name: string;
  email: string;
  phone: string;
  when: string;
  focus: string;
  issue: string;
}) {
  await send({
    to: [input.email],
    replyTo: coachInbox(),
    subject: `Waiting list · ${input.when}`,
    text: [
      `Hi ${input.name},`,
      "",
      `You're on the waiting list for ${input.when}.`,
      "It is not held. If the time opens, you'll get an email.",
      "",
      `Blake · ${COACH_PHONE}`,
    ].join("\n"),
  });
  await send({
    to: [coachInbox()],
    replyTo: input.email,
    subject: `Waiting list · ${input.name} · ${input.when}`,
    text: [input.when, input.name, input.email, input.phone, input.focus ? `Focus of the lesson: ${input.focus}` : "", input.issue ? `Issue: ${input.issue}` : ""]
      .filter(Boolean)
      .join("\n"),
  });
}

export async function sendWaitlistOpened(input: { name: string; email: string; when: string; bookUrl: string }) {
  await send({
    to: [input.email],
    replyTo: coachInbox(),
    subject: `A place opened · ${input.when}`,
    text: [
      `Hi ${input.name},`,
      "",
      `A place opened for ${input.when}.`,
      "It is free for anyone to book, so take it if you still want it.",
      input.bookUrl,
      "",
      `Blake · ${COACH_PHONE}`,
    ].join("\n"),
  });
  await send({
    to: [coachInbox()],
    replyTo: input.email,
    subject: `Waiting list emailed · ${input.name} · ${input.when}`,
    text: [`Emailed ${input.name} that ${input.when} opened.`, input.email, input.bookUrl].join("\n"),
  });
}

export async function sendClinicReport(to: string | string[], whenLabel: string, text: string) {
  const clubs = (Array.isArray(to) ? to : [to])
    .map((item) => item.trim().toLowerCase())
    .filter((item, index, list) => item.includes("@") && list.indexOf(item) === index);
  const coach = coachInbox().trim().toLowerCase();
  return send({
    to: clubs,
    bcc: coach && !clubs.includes(coach) ? [coach] : undefined,
    replyTo: coachInbox(),
    subject: `Junior clinic · ${whenLabel}`,
    text,
  });
}

export type EmailSendResult = { ok: boolean; error?: string };

export async function sendClinicBooked(args: { to: string; parent: string; child: string; when: string; cancelUrl: string }) {
  const text = [
    `Hi ${args.parent},`,
    "",
    `${args.child} is booked for the junior clinic.`,
    args.when,
    "Stonecutters Ridge Golf Club · 4–5 pm",
    "",
    "This clinic is for junior members of the club.",
    args.cancelUrl ? `Change of plan: cancel from this link until 24 hours before.\n${args.cancelUrl}` : "",
    "",
    `Blake · ${COACH_PHONE}`,
  ]
    .filter(Boolean)
    .join("\n");
  await send({ to: [args.to], replyTo: coachInbox(), subject: `Junior clinic · ${args.when}`, text });
  await send({
    to: [coachInbox()],
    replyTo: args.to,
    subject: `Junior clinic · ${args.child}`,
    text: [args.when, args.child, args.parent, args.to, "Confirmed as a Stonecutters Ridge member."].join("\n"),
  });
}

export async function sendNewsletterEmail(args: { subject: string; text: string; html: string; bcc: string[] }) {
  const coach = coachInbox();
  const hidden = [...new Set(args.bcc.map((item) => item.trim().toLowerCase()).filter((item) => item.includes("@") && item !== coach.toLowerCase()))];
  if (hidden.length === 0) return (await send({ to: [coach], subject: args.subject, text: args.text, html: args.html })).ok;
  let sent = false;
  for (let index = 0; index < hidden.length; index += 40) {
    const result = await send({ to: [coach], bcc: hidden.slice(index, index + 40), subject: args.subject, text: args.text, html: args.html });
    sent = sent || result.ok;
  }
  return sent;
}

export async function sendEveningDealEmail(args: { dateLabel: string; lines: string[]; bcc: string[] }) {
  const coach = coachInbox();
  const hidden = [...new Set(args.bcc.map((item) => item.trim().toLowerCase()).filter((item) => item.includes("@") && item !== coach.toLowerCase()))];
  const text = [
    `Open individual lessons for ${args.dateLabel} are 20% off.`,
    "",
    ...args.lines,
    "",
    "These times are not held. The first person to book takes the time.",
    "",
    `Blake · ${COACH_PHONE}`,
  ].join("\n");
  const subject = `Tomorrow's open lessons are 20% off`;
  if (hidden.length === 0) return (await send({ to: [coach], subject, text })).ok;
  let sent = false;
  for (let index = 0; index < hidden.length; index += 40) {
    const result = await send({ to: [coach], bcc: hidden.slice(index, index + 40), subject, text });
    sent = sent || result.ok;
  }
  return sent;
}

export async function sendNoShowFeeEmail(mail: BookingMail & { payUrl?: string | null; chargedLast4?: string | null }) {
  const when = whenLabel(mail);
  const fee = formatMoney(mail.amount_cents || 0, mail.currency || "AUD");
  await send({
    to: [mail.customer_email || ""],
    replyTo: coachInbox(),
    subject: `Missed lesson · ${fee} fee`,
    text: [
      `Hi ${mail.customer_name || ""},`,
      "",
      `${when} was missed.`,
      mail.chargedLast4
        ? `The ${fee} fee was charged to the card ending ${mail.chargedLast4}.`
        : `The no-show fee is ${fee}.`,
      !mail.chargedLast4 && mail.payUrl ? `Pay it here: ${mail.payUrl}` : "",
      !mail.chargedLast4 && !mail.payUrl ? "Blake will send a way to pay." : "",
      "",
      `Blake · ${COACH_PHONE}`,
    ]
      .filter(Boolean)
      .join("\n"),
  });
  await send({
    to: [coachInbox()],
    replyTo: mail.customer_email || undefined,
    subject: `No-show · ${mail.customer_name || "student"} · ${when}`,
    text: [
      when,
      mail.customer_name || "",
      mail.customer_email || "",
      `${fee} fee`,
      mail.chargedLast4 ? `Charged to the card ending ${mail.chargedLast4}.` : mail.payUrl || "No card was linked, and no payment link was sent.",
    ]
      .filter(Boolean)
      .join("\n"),
  });
}
