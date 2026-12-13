"use client";
// Building blocks of the waiter app, following the Stitch design.
import { createContext, useContext, useEffect, useState } from "react";
import type { Lang } from "@/lib/i18n";
import type { waiterDict } from "@/lib/i18n-waiter";
import type { StaffState } from "@/lib/state/model";
import { serverNow } from "@/lib/clock";

export interface WaiterCtx {
  waiterId: string;
  /** The state already cut down to this waiter's tables. */
  view: StaffState;
  w: (typeof waiterDict)[Lang];
  /** Runs a server action and shows its error, if any. Resolves to true on success. */
  run: (fn: () => Promise<unknown>) => Promise<boolean>;
}

export const WaiterContext = createContext<WaiterCtx | null>(null);

export function useWaiter() {
  const c = useContext(WaiterContext);
  if (!c) throw new Error("useWaiter outside WaiterContext");
  return c;
}

const TONES = {
  primary: "bg-wt-primary text-white shadow-md",
  soft: "bg-wt-soft text-wt-deep",
  danger: "bg-wt-red text-white",
  dangerSoft: "bg-wt-red-soft text-wt-red-ink",
  ready: "bg-wt-blue text-white",
  ghost: "text-wt-deep",
} as const;

export function Button({ tone = "primary", className = "", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof TONES }) {
  return (
    <button
      type="button"
      {...props}
      className={`flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition active:scale-[0.99] disabled:opacity-40 ${TONES[tone]} ${className}`}
    />
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <article className={`rounded-2xl bg-white p-4 shadow-sm ${className}`}>{children}</article>;
}

export function SectionTitle({ dot, children }: { dot: string; children: React.ReactNode }) {
  return (
    <h2 className="mb-2 flex items-center gap-2 text-base font-bold text-wt-ink">
      <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
      {children}
    </h2>
  );
}

export function useNow(everyMs = 15_000) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

export const minutesSince = (iso: string, now: number) => Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));

export const money = (n: number) => `${n.toFixed(2)} Bs`;
