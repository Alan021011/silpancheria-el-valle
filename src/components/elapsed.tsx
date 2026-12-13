"use client";
// A running timer since a moment, marked as late past the limit.
import { clock, secondsBetween } from "@/lib/state/times";
import { useApp } from "./app-context";
import { useNow } from "./waiter/ui";

export function Elapsed({ since, limitMin, label }: { since: string | undefined; limitMin: number; label?: string }) {
  const { lang } = useApp();
  const now = useNow(1000);
  const seconds = secondsBetween(since, now);
  if (seconds === null) return null;
  const late = seconds >= limitMin * 60;
  return (
    <span className={`num inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${late ? "bg-red-700 text-white" : "bg-white text-stone-700 ring-1 ring-stone-300"}`}>
      ⏱ {label} {clock(seconds)}
      {late && <span>· {lang === "es" ? "atrasado" : "late"}</span>}
    </span>
  );
}
