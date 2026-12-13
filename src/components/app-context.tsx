"use client";
// Client-side state: polls the server every second so every screen (waiter,
// kitchen, bar, admin) stays in sync, plus the UI language.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { productName as menuName, SUPPLY_NAMES } from "@/lib/domain/menu";
import { dict, supplyNameEn, type Lang } from "@/lib/i18n";
import type { StaffState } from "@/lib/state/model";
import { useLang } from "@/lib/use-lang";
import { syncClock } from "@/lib/clock";

interface Ctx {
  state: StaffState | null;
  online: boolean;
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (typeof dict)["es"];
  productName: (id: string) => string;
  supplyName: (id: string) => string;
  refresh: () => Promise<void>;
  call: (url: string, method: string, data?: unknown) => Promise<unknown>;
}

const AppCtx = createContext<Ctx | null>(null);

/** Demo mode only: the waiter chosen in this browser tab. */
export const DEMO_WAITER_KEY = "demo-waiter";

/** Waiter screens say who is acting; the server ignores this when PINs are set. */
function identityHeaders(): Record<string, string> {
  const waiter = window.location.pathname.startsWith("/mesero") ? sessionStorage.getItem(DEMO_WAITER_KEY) : null;
  return waiter ? { "x-demo-waiter": waiter } : {};
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<StaffState | null>(null);
  const [online, setOnline] = useState(true);
  const [lang, setLang] = useLang();

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/state", { cache: "no-store" });
      if (r.status === 401) return window.location.assign(`/ingreso?next=${window.location.pathname}`);
      if (!r.ok) throw new Error(String(r.status));
      syncClock(r.headers.get("date"));
      const s = (await r.json()) as StaffState;
      setState((prev) => (prev && prev.version === s.version ? prev : s));
      setOnline(true);
    } catch {
      setOnline(false);
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const id = setInterval(refresh, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [refresh]);

  const call = useCallback(
    async (url: string, method: string, data?: unknown) => {
      const r = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", ...identityHeaders() },
        body: data === undefined ? undefined : JSON.stringify(data),
      });
      const json = await r.json();
      if (!r.ok) throw new Error(json.error ?? "Error");
      await refresh();
      return json;
    },
    [refresh],
  );

  const value = useMemo<Ctx>(() => {
    const productName = (id: string) => menuName(id, lang);
    const supplyName = (id: string) => (lang === "en" ? supplyNameEn[id] : SUPPLY_NAMES[id]) ?? id;
    return { state, online, lang, setLang, t: dict[lang], productName, supplyName, refresh, call };
  }, [state, online, lang, setLang, refresh, call]);

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside AppProvider");
  return c;
}
