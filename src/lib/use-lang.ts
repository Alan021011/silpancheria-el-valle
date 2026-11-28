"use client";
// Language choice shared by staff and client screens.
import { useCallback, useSyncExternalStore } from "react";
import type { Lang } from "./i18n";

function readLang(): Lang {
  return localStorage.getItem("lang") === "en" ? "en" : "es";
}

function subscribe(cb: () => void) {
  window.addEventListener("lang-change", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("lang-change", cb);
    window.removeEventListener("storage", cb);
  };
}

export function useLang(): [Lang, (l: Lang) => void] {
  const lang = useSyncExternalStore(subscribe, readLang, () => "es" as Lang);
  const setLang = useCallback((l: Lang) => {
    localStorage.setItem("lang", l);
    window.dispatchEvent(new Event("lang-change"));
  }, []);
  return [lang, setLang];
}
