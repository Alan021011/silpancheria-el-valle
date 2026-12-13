"use client";
// A short tone (and a vibration where the phone allows it) when something new
// needs the waiter. Browsers only allow sound after the first tap on the page.
import { useEffect, useRef, useState } from "react";

const KEY = "waiter-sound";
let context: AudioContext | null = null;

function unlock() {
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume();
  return context;
}

function ring() {
  const audio = unlock();
  if (audio.state !== "running") return;
  [880, 1175].forEach((frequency, i) => {
    const at = audio.currentTime + i * 0.18;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.35, at);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.16);
    tone.connect(volume).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 0.16);
  });
  navigator.vibrate?.([200, 80, 200]);
}

/** `keys` is null while the screen is not ready; what is there first never rings. */
export function useAlertSound(keys: string[] | null) {
  const [on, setOn] = useState(() => typeof window === "undefined" || localStorage.getItem(KEY) !== "off");
  const seen = useRef<Set<string> | null>(null);
  const signature = keys === null ? null : keys.join("|");

  useEffect(() => {
    document.addEventListener("pointerdown", unlock);
    return () => document.removeEventListener("pointerdown", unlock);
  }, []);

  useEffect(() => {
    if (signature === null) {
      seen.current = null;
      return;
    }
    const now = signature ? signature.split("|") : [];
    const fresh = seen.current !== null && now.some((k) => !seen.current!.has(k));
    seen.current = new Set(now);
    if (fresh && on) ring();
  }, [signature, on]);

  const toggle = () => {
    localStorage.setItem(KEY, on ? "off" : "on");
    setOn(!on);
    if (!on) {
      unlock();
      ring(); // lets the waiter hear that it works
    }
  };
  return { on, toggle };
}
