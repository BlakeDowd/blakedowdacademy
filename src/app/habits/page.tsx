"use client";

import Link from "next/link";
import { ArrowLeft, ListChecks } from "lucide-react";
import { HabitTracker } from "@/components/habits/HabitTracker";

export default function HabitsPage() {
  return (
    <div className="min-h-screen bg-[#f4f6f4]">
      <header className="bg-[#014421] px-4 pb-4 pt-3 text-white">
        <Link
          href="/"
          className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-white/85 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Home
        </Link>
        <div className="flex items-center gap-2">
          <ListChecks className="h-5 w-5" aria-hidden />
          <h1 className="text-xl font-bold tracking-tight">Habit Tracker</h1>
        </div>
        <p className="mt-1 text-xs font-medium text-white/80">
          Build daily routines — get a nudge if something’s still open
        </p>
      </header>
      <main className="px-4 py-6 pb-28 sm:py-8">
        <div className="mx-auto max-w-md">
          <HabitTracker />
        </div>
      </main>
    </div>
  );
}
