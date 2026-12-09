/** Turn a short coaching note into a few plain sentences for the club. */
export function expandClinicNote(name: string, raw: string): string {
  const first = name.trim().split(/\s+/)[0] || "This junior";
  const parts = raw
    .split(/\n+|;\s*/)
    .map((part) => part.trim().replace(/^[•\-]\s*/, "").replace(/\.+$/, ""))
    .filter(Boolean);
  if (parts.length === 0) return "";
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
  tools?: string[];
  notes?: string;
  scholarshipWeek?: string;
  scholarships?: { name: string; when: string; duration?: string; status?: string; note?: string }[];
}) {
  const names = (input.participants?.length ? input.participants : input.reports.map((row) => row.name)).filter(Boolean);
  const lines = [
    "Hello,",
    "",
    `Junior clinic date: ${input.whenLabel}, 4:00–5:00 pm.`,
    "",
    `Participants (${names.length}):`,
    ...names.map((name, index) => `${index + 1}. ${name}`),
  ];

  const tools = (input.tools ?? []).map((tool) => tool.trim()).filter(Boolean);
  if (tools.length > 0) {
    lines.push("", "Tools used:");
    for (const tool of tools) lines.push(`• ${tool}`);
  }

  const sessionNotes = (input.notes ?? "").trim();
  if (sessionNotes) {
    lines.push("", "Clinic notes:", sessionNotes);
  }

  const withNotes = input.reports.filter((row) => row.report.trim());
  if (withNotes.length > 0) {
    lines.push("", "Notes:");
    for (const row of withNotes) {
      lines.push(`• ${row.name}: ${row.report.trim()}`);
    }
  }

  const scholarships = (input.scholarships ?? []).filter((row) => row.name.trim());
  if (scholarships.length > 0) {
    const week = (input.scholarshipWeek ?? "").trim();
    lines.push("", week ? `Scholarship lessons (${week}):` : "Scholarship lessons:");
    scholarships.forEach((row, index) => {
      const bits = [row.when.trim(), (row.duration ?? "").trim(), row.status === "noshow" ? "no-show" : ""].filter(Boolean);
      lines.push(`${index + 1}. ${row.name.trim()}${bits.length ? ` · ${bits.join(" · ")}` : ""}`);
    });
    const scholarshipNotes = scholarships.filter((row) => (row.note ?? "").trim());
    if (scholarshipNotes.length > 0) {
      lines.push("", "Scholarship notes:");
      for (const row of scholarshipNotes) {
        lines.push(`• ${row.name.trim()}: ${(row.note ?? "").trim()}`);
      }
    }
  }

  lines.push("", "Blake Dowd", "Stonecutters Ridge Golf Club", "0421 409 662");
  return lines.join("\n");
}
