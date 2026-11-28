"use client";
// Which waiter is using this device. With PINs the server decides; in demo mode
// each browser tab picks a name.
import { useCallback, useEffect, useState } from "react";
import { DEMO_WAITER_KEY } from "@/components/app-context";

export type Identity =
  | { status: "loading" }
  | { status: "pick"; protected: boolean }
  | { status: "ready"; protected: boolean; waiterId: string };

export function useIdentity() {
  const [identity, setIdentity] = useState<Identity>({ status: "loading" });

  const load = useCallback(async () => {
    const me = (await (await fetch("/api/me", { cache: "no-store" })).json()) as {
      protected: boolean;
      actor: { role: string; id: string } | null;
    };
    if (me.protected) {
      if (!me.actor) return window.location.assign("/ingreso?next=/mesero");
      if (me.actor.role === "waiter") return setIdentity({ status: "ready", protected: true, waiterId: me.actor.id });
    }
    // Demo mode, or the admin looking at a waiter's screen.
    const saved = sessionStorage.getItem(DEMO_WAITER_KEY);
    setIdentity(saved ? { status: "ready", protected: me.protected, waiterId: saved } : { status: "pick", protected: me.protected });
  }, []);

  useEffect(() => {
    const id = setTimeout(load, 0);
    return () => clearTimeout(id);
  }, [load]);

  const pick = useCallback(
    (waiterId: string) => {
      sessionStorage.setItem(DEMO_WAITER_KEY, waiterId);
      load();
    },
    [load],
  );

  /** Ends the shift on this device. */
  const signOut = useCallback(async () => {
    sessionStorage.removeItem(DEMO_WAITER_KEY);
    if (identity.status === "ready" && identity.protected) {
      await fetch("/api/staff-login", { method: "DELETE" });
      window.location.assign("/ingreso?next=/mesero");
    } else load();
  }, [identity, load]);

  return { identity, pick, signOut };
}
