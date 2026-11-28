"use client";
// Client-side state: polls the server every second so every screen (waiter,
// kitchen, bar, admin) stays in sync, plus the UI language.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { catalog } from "@/lib/domain/catalog";
import { dict, productNameEn, supplyNameEn, type Lang } from "@/lib/i18n";
import type { AppState } from "@/lib/state/state";

export interface User {
  email: string;
  role: "admin" | "cocinero";
}

interface Ctx {
  state: AppState | null;
  user: User | null;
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

function readLang(): Lang {
  return localStorage.getItem("lang") === "en" ? "en" : "es";
}

function subscribeLang(cb: () => void) {
  window.addEventListener("lang-change", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("lang-change", cb);
    window.removeEventListener("storage", cb);
  };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState | null>(null);
  const [online, setOnline] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then(setUser)
      .catch(() => undefined);
  }, []);
  const lang = useSyncExternalStore(subscribeLang, readLang, () => "es" as Lang);
  const setLang = useCallback((l: Lang) => {
    localStorage.setItem("lang", l);
    window.dispatchEvent(new Event("lang-change"));
  }, []);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/state", { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      const s = (await r.json()) as AppState;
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
        headers: { "Content-Type": "application/json" },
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
    const productName = (id: string) =>
      lang === "en" ? productNameEn[id] ?? id : catalog.products.find((p) => p.id === id)?.name ?? id;
    const supplyName = (id: string) =>
      lang === "en" ? supplyNameEn[id] ?? id : catalog.supplies.find((s) => s.id === id)?.name ?? id;
    return { state, user, online, lang, setLang, t: dict[lang], productName, supplyName, refresh, call };
  }, [state, user, online, lang, setLang, refresh, call]);

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside AppProvider");
  return c;
}
