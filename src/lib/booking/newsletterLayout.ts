import type { NewsletterUpdate, NewsletterWin } from "@/lib/booking/newsletterDraft";

const PHONE = "0421 409 662";
const BOOK = "https://blakedowdgolf.com.au/book";
const LOGO = "https://blakedowdgolf.com.au/images/logo.png";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function card(title: string, detail: string) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 8px;background:#f4f1ec;border-radius:14px;">
    <tr><td style="padding:12px 14px;font-family:Arial,Helvetica,sans-serif;">
      <div style="font-size:15px;line-height:1.3;font-weight:700;color:#101614;">${escapeHtml(title)}</div>
      ${detail ? `<div style="margin-top:3px;font-size:13px;line-height:1.4;color:#5c6560;">${escapeHtml(detail)}</div>` : ""}
    </td></tr>
  </table>`;
}

function section(label: string, rows: string) {
  return `<p style="margin:22px 0 10px;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#e57025;">${label}</p>${rows}`;
}

export function renderNewsletter(input: { note: string; updates: NewsletterUpdate[]; wins: NewsletterWin[] }) {
  const note = input.note.trim();
  const text = [
    note,
    input.updates.length ? ["", "New in the app", ...input.updates.map((item) => `· ${item.title}${item.detail ? ` — ${item.detail}` : ""}`)].join("\n") : "",
    input.wins.length ? ["", "Community wins", ...input.wins.map((item) => `· ${item.name} — ${item.line}`)].join("\n") : "",
    "",
    `Book a lesson: ${BOOK}`,
    "",
    "Blake Dowd Golf",
    PHONE,
    "",
    "You signed up for app updates, news, and exclusive offers on lessons.",
  ]
    .filter((part) => part !== "")
    .join("\n");

  const intro =
    note || (input.updates.length || input.wins.length ? "A note from Blake Dowd Golf." : "");
  const noteHtml = intro
    ? `<p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:20px;line-height:1.45;color:#101614;">${escapeHtml(intro).replace(/\n/g, "<br>")}</p>`
    : "";

  const updatesHtml = input.updates.length
    ? section(
        "New in the app",
        input.updates.map((item) => card(item.title, item.detail)).join(""),
      )
    : "";
  const winsHtml = input.wins.length
    ? section(
        "Community wins",
        input.wins.map((item) => card(item.name, item.line)).join(""),
      )
    : "";
  const emptyHtml =
    !note && input.updates.length === 0 && input.wins.length === 0
      ? `<p style="margin:18px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.45;color:#5c6560;">The email is empty until you keep an update or tick a win.</p>`
      : "";

  const inner = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#efeae3;padding:20px 12px;">
    <tr><td align="center">
      <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:22px;overflow:hidden;">
        <tr><td style="background:#ffffff;padding:26px 24px 18px;">
          <img src="${LOGO}" alt="Blake Dowd Golf" width="168" style="display:block;width:168px;max-width:70%;height:auto;border:0;">
          <div style="margin-top:16px;font-family:Georgia,'Times New Roman',serif;font-size:32px;line-height:1.05;color:#014421;">An update</div>
          <div style="margin-top:6px;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#5c6560;">Stonecutters Ridge</div>
        </td></tr>
        <tr><td style="height:5px;background:#e57025;font-size:0;line-height:0;">&nbsp;</td></tr>
        <tr><td style="padding:26px 22px 8px;">
          ${noteHtml}
          ${updatesHtml}
          ${winsHtml}
          ${emptyHtml}
          <div style="margin:22px 0 8px;">
            <a href="${BOOK}" style="display:inline-block;background:#e57025;color:#1a140f;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700;text-decoration:none;padding:12px 18px;border-radius:999px;">Book a lesson</a>
          </div>
        </td></tr>
        <tr><td style="padding:8px 22px 24px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#6b7280;">
          <a href="tel:+61421409662" style="color:#101614;font-weight:700;text-decoration:none;">${PHONE}</a>
          &nbsp;·&nbsp;
          <a href="mailto:bdowd@pgamember.org.au" style="color:#101614;text-decoration:none;">bdowd@pgamember.org.au</a>
          <br>You signed up for app updates, news, and exclusive offers on lessons.
        </td></tr>
      </table>
    </td></tr>
  </table>`;

  const html = `<!DOCTYPE html><html><body style="margin:0;background:#efeae3;">${inner}</body></html>`;
  return { text, html, inner };
}
