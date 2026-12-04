import { Suspense } from "react";
import { BookHome } from "@/components/booking/BookHome";

export default function BookPage() {
  return (
    <Suspense fallback={<p className="p-6 text-[#5d6b64]">Loading lessons…</p>}>
      <BookHome />
    </Suspense>
  );
}
