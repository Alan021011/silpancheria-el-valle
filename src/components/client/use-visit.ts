"use client";
// The client's connection to its table visit: join with the code, then poll.
import { useCallback, useEffect, useState } from "react";
import type { ClientView } from "@/lib/state/client-view";

export type VisitStatus = "loading" | "needs-code" | "ready";

export function useVisit(table: number) {
  const key = `visit:${table}`;
  const [status, setStatus] = useState<VisitStatus>("loading");
  const [view, setView] = useState<ClientView | null>(null);
  const [online, setOnline] = useState(true);
  const [ended, setEnded] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const token = localStorage.getItem(key);
    if (!token) return setStatus("needs-code");
    try {
      const r = await fetch("/api/client/session", { cache: "no-store", headers: { "x-table-token": token } });
      setOnline(true);
      if (r.status === 400) {
        // The visit was closed: forget the token.
        localStorage.removeItem(key);
        setView(null);
        setEnded(true);
        return setStatus("needs-code");
      }
      if (!r.ok) throw new Error(String(r.status));
      setView((await r.json()) as ClientView);
      setStatus("ready");
    } catch {
      setOnline(false);
    }
  }, [key]);

  const join = useCallback(
    async (code: string) => {
      setJoinError(null);
      try {
        const r = await fetch("/api/client/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ table, code }),
        });
        const json = await r.json();
        if (!r.ok) return setJoinError(json.error ?? "Error");
        localStorage.setItem(key, json.token);
        setEnded(false);
        await refresh();
      } catch {
        setOnline(false);
      }
    },
    [key, table, refresh],
  );

  const send = useCallback(
    async (url: string, method: "POST" | "DELETE", data: unknown) => {
      const r = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", "x-table-token": localStorage.getItem(key) ?? "" },
        body: JSON.stringify(data),
      });
      const json = await r.json();
      await refresh();
      if (!r.ok) throw new Error(json.error ?? "Error");
    },
    [key, refresh],
  );

  useEffect(() => {
    // A QR shown by the waiter carries the code: join once, then drop it from the URL.
    const first = setTimeout(() => {
      const code = new URLSearchParams(window.location.search).get("c");
      if (code) {
        window.history.replaceState(null, "", window.location.pathname);
        join(code).then(refresh);
      } else refresh();
    }, 0);
    const id = setInterval(refresh, 2000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [join, refresh]);

  return { status, view, online, ended, joinError, join, send };
}
