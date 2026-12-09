import { leaderText, tallyFocus } from "@/lib/booking/focus";
import { formatWhen } from "@/lib/booking/time";

type Lesson = {
  startsAt: string;
  status: string;
  focus?: string;
  capacity?: number;
  offerName: string;
};

export function LessonFocus({ bookings }: { bookings: Lesson[] }) {
  const provided = tallyFocus(
    bookings
      .filter((booking) => booking.status === "confirmed" || booking.status === "completed" || booking.status === "noshow")
      .map((booking) => booking.focus || ""),
  );
  const now = Date.now();
  const groups = new Map<string, Lesson[]>();
  for (const booking of bookings) {
    if (booking.status !== "confirmed" && booking.status !== "held") continue;
    if (new Date(booking.startsAt).getTime() < now) continue;
    if ((booking.capacity ?? 1) < 2) continue;
    const key = `${booking.startsAt}|${booking.offerName}`;
    const bucket = groups.get(key) ?? [];
    bucket.push(booking);
    groups.set(key, bucket);
  }
  const sessions = [...groups.values()]
    .sort((a, b) => a[0].startsAt.localeCompare(b[0].startsAt))
    .slice(0, 6);

  return (
    <section className="rounded-2xl border border-stone-200 bg-white px-4 py-3">
      <h2 className="text-sm font-bold text-stone-900">Where the lessons are</h2>
      <p className="mt-1 text-xs leading-relaxed text-stone-500">
        Each booking is a choice. This is the count of lessons you have given and the ones still ahead.
      </p>
      {provided.length === 0 ? (
        <p className="mt-3 text-sm text-stone-500">Choices show here once people book.</p>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {provided.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 text-sm">
              <span className="font-semibold text-stone-800">{item.label}</span>
              <span className="text-stone-500">{item.count}</span>
            </li>
          ))}
        </ul>
      )}
      {sessions.length > 0 ? (
        <div className="mt-4 border-t border-stone-100 pt-3">
          <h3 className="text-xs font-bold text-stone-900">Group votes</h3>
          <ul className="mt-2 space-y-2">
            {sessions.map((session) => {
              const votes = tallyFocus(session.map((booking) => booking.focus || ""));
              return (
                <li key={`${session[0].startsAt}|${session[0].offerName}`} className="text-xs text-stone-600">
                  <p className="font-semibold text-stone-800">
                    {formatWhen(new Date(session[0].startsAt))} · {session[0].offerName}
                  </p>
                  <p className="mt-0.5">
                    {votes.map((vote) => `${vote.label} ${vote.count}`).join(" · ") || "No votes yet."}
                    {votes.length ? ` · ${leaderText(votes)}` : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
