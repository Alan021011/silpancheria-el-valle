"use client";
// The names a screen needs before anyone has signed in or joined a table.
import { useEffect, useState } from "react";
import type { Waiter } from "./domain/staff";

export function usePublicInfo() {
  const [info, setInfo] = useState<{ restaurant: string; waiters: Waiter[] } | null>(null);
  useEffect(() => {
    fetch("/api/me", { cache: "no-store" })
      .then((r) => r.json())
      .then(setInfo)
      .catch(() => undefined);
  }, []);
  return info;
}
