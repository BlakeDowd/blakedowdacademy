import Link from "next/link";

export type SectionId = "lessons" | "clinic" | "group" | "voucher";

const COACH = [
  { id: "lessons" as const, label: "Lessons", href: "/dashboard/coach/bookings#diary-lessons" },
  { id: "clinic" as const, label: "Clinic", href: "/dashboard/coach/clinic" },
  { id: "group" as const, label: "Group", href: "/dashboard/coach/bookings#diary-groups" },
  { id: "voucher" as const, label: "Gift voucher", href: "/dashboard/coach/bookings#diary-vouchers" },
];

const PUBLIC = [
  { id: "lessons" as const, label: "Lessons", href: "/book" },
  { id: "clinic" as const, label: "Clinic", href: "/book?tab=clinic" },
  { id: "group" as const, label: "Group", href: "/book?tab=group" },
  { id: "voucher" as const, label: "Gift voucher", href: "/book?tab=voucher" },
];

export function SectionNav({ mode, current }: { mode: "public" | "coach"; current: SectionId }) {
  const items = mode === "coach" ? COACH : PUBLIC;
  return (
    <nav className="grid grid-cols-4 gap-1.5" aria-label="Booking sections">
      {items.map((item) => {
        const on = item.id === current;
        return (
          <Link
            key={item.id}
            href={item.href}
            scroll
            className={`flex min-h-11 items-center justify-center rounded-xl px-1 text-center text-xs font-semibold leading-tight sm:text-sm ${
              on ? "bg-[#014421] text-white" : mode === "coach" ? "border border-stone-200 bg-white text-stone-900" : "border border-black/10 bg-white text-[#1a140f]"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
