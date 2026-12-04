/** Turn a short coaching note into a few plain sentences for the club. */
export function expandClinicNote(name: string, raw: string): string {
  const first = name.trim().split(/\s+/)[0] || "This junior";
  const parts = raw
    .split(/\n+|;\s*/)
    .map((part) => part.trim().replace(/^[•\-]\s*/, "").replace(/\.+$/, ""))
    .filter(Boolean);
  if (parts.length === 0) {
    return `${first} took part in the Thursday clinic and worked through the group session with the rest of the group.`;
  }
  const lead = `${first} ${clause(parts[0])}.`;
  if (parts.length === 1) {
    return `${lead} That was the focus for the hour, and it is the piece to keep at practice before next Thursday.`;
  }
  const rest = parts.slice(1).map((part) => part.charAt(0).toLowerCase() + part.slice(1));
  const also = rest.length === 1 ? rest[0] : `${rest.slice(0, -1).join(", ")} and ${rest[rest.length - 1]}`;
  return `${lead} We also spent time on ${also}. The piece to keep this week is the first one: small changes, repeated.`;
}

function clause(fragment: string) {
  const text = fragment.trim();
  if (/^(worked|spent|looked|practised|practiced|kept|fixed|changed|started)\b/i.test(text)) {
    return text.charAt(0).toLowerCase() + text.slice(1);
  }
  return `worked on ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}

export function clinicEmailText(input: {
  whenLabel: string;
  participants?: string[];
  reports: { name: string; report: string }[];
}) {
  const names = (input.participants?.length ? input.participants : input.reports.map((row) => row.name)).filter(Boolean);
  const lines = [
    "Hello,",
    "",
    `Junior clinic attendance for ${input.whenLabel}, 4:00–5:00 pm.`,
    "",
    `Participants (${names.length}):`,
    ...names.map((name, index) => `${index + 1}. ${name}`),
  ];

  const withNotes = input.reports.filter((row) => row.report.trim());
  if (withNotes.length > 0) {
    lines.push("", "Notes:");
    for (const row of withNotes) {
      lines.push(`• ${row.name}: ${row.report.trim()}`);
    }
  }

  lines.push("", "Blake Dowd", "Stonecutters Ridge Golf Club", "0421 409 662");
  return lines.join("\n");
}
