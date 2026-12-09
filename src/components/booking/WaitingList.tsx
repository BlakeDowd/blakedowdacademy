import { focusLabel } from "@/lib/booking/focus";
import { formatWhen } from "@/lib/booking/time";

export type WaitEntry = {
  id: string;
  startsAt: string;
  offerName: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  focus: string;
  note: string;
  sent: boolean;
};

export function WaitingList({ entries, onRemove }: { entries: WaitEntry[]; onRemove: (id: string) => void }) {
  return (
    <section className="rounded-2xl border border-stone-200 bg-white px-4 py-3">
      <h2 className="text-sm font-bold text-stone-900">Waiting list</h2>
      <p className="mt-1 text-xs leading-relaxed text-stone-500">
        People who asked for a full time. If it opens, the first person is emailed. The time is not held.
      </p>
      {entries.length === 0 ? (
        <p className="mt-3 text-sm text-stone-500">Nobody is waiting.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {entries.map((entry) => (
            <li key={entry.id} className="rounded-xl bg-stone-50 px-3 py-2 text-sm">
              <p className="font-semibold text-stone-900">
                {formatWhen(new Date(entry.startsAt))} · {entry.offerName}
              </p>
              <p className="text-stone-700">
                {entry.customerName || "Student"}
                {entry.focus ? ` · ${focusLabel(entry.focus)}` : ""}
                {entry.sent ? " · Emailed" : ""}
              </p>
              <p className="text-xs text-stone-500">
                {entry.customerEmail}
                {entry.customerPhone ? ` · ${entry.customerPhone}` : ""}
              </p>
              {entry.note ? <p className="mt-1 text-xs text-stone-600">{entry.note}</p> : null}
              <button type="button" onClick={() => onRemove(entry.id)} className="mt-1 text-xs font-semibold text-red-700">
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
