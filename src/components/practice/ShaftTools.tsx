"use client";

import { useState } from "react";
import ShaftIdentifier from "@/components/practice/ShaftIdentifier";
import ShaftFitter from "@/components/practice/ShaftFitter";

type Mode = "identify" | "fit";

export default function ShaftTools({ compact = false }: { compact?: boolean }) {
  const [mode, setMode] = useState<Mode>("identify");

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1">
        <button
          type="button"
          onClick={() => setMode("identify")}
          className={`rounded-lg py-2 text-xs font-bold transition ${
            mode === "identify" ? "bg-[#014421] text-white shadow-sm" : "text-stone-600 hover:text-stone-900"
          }`}
        >
          Identify
        </button>
        <button
          type="button"
          onClick={() => setMode("fit")}
          className={`rounded-lg py-2 text-xs font-bold transition ${
            mode === "fit" ? "bg-[#014421] text-white shadow-sm" : "text-stone-600 hover:text-stone-900"
          }`}
        >
          Recommend
        </button>
      </div>
      {mode === "identify" ? <ShaftIdentifier compact={compact} /> : <ShaftFitter compact={compact} />}
    </div>
  );
}
