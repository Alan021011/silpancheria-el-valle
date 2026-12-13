"use client";
// A short tone (and a vibration where the device allows it) when something new
// needs someone. Browsers only allow sound after the first tap on the page.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

export interface Tone {
  notes: number[];
  volume: number;
}

export const WAITER_TONE: Tone = { notes: [880, 1175], volume: 0.35 };
/** Longer and louder: a kitchen is noisy and nobody is looking at the screen. */
export const BOARD_TONE: Tone = { notes: [1175, 880, 1175, 880, 1175, 880], volume: 0.9 };

let context: AudioContext | null = null;
/** Whether sound was still blocked when the current tap began. */
let lockedAtTap = false;

function unlock() {
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume();
  return context;
}

function onTap() {
  lockedAtTap = context?.state !== "running";
  unlock();
}

function ring({ notes, volume }: Tone) {
  const audio = unlock();
  if (audio.state !== "running") return;
  notes.forEach((frequency, i) => {
    const at = audio.currentTime + i * 0.18;
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.16);
    tone.connect(gain).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 0.16);
  });
  navigator.vibrate?.([200, 80, 200]);
}

function watchAudio(onChange: () => void) {
  const audio = unlock();
  audio.addEventListener("statechange", onChange);
  return () => audio.removeEventListener("statechange", onChange);
}

/** `keys` is null while the screen is not ready; what is there first never rings. */
export function useAlertSound(keys: string[] | null, storageKey: string, tone: Tone) {
  const [on, setOn] = useState(() => typeof window === "undefined" || localStorage.getItem(storageKey) !== "off");
  const ready = useSyncExternalStore(
    watchAudio,
    () => context?.state === "running",
    () => true,
  );
  const seen = useRef<Set<string> | null>(null);
  const signature = keys === null ? null : keys.join("|");

  useEffect(() => {
    document.addEventListener("pointerdown", onTap);
    return () => document.removeEventListener("pointerdown", onTap);
  }, []);

  useEffect(() => {
    if (signature === null) {
      seen.current = null;
      return;
    }
    const now = signature ? signature.split("|") : [];
    const fresh = seen.current !== null && now.some((k) => !seen.current!.has(k));
    seen.current = new Set(now);
    if (fresh && on) ring(tone);
  }, [signature, on, tone]);

  const toggle = () => {
    // The tap that unlocks sound confirms it works; it does not switch it off.
    const unlocking = on && lockedAtTap;
    lockedAtTap = false;
    if (!unlocking) {
      localStorage.setItem(storageKey, on ? "off" : "on");
      setOn(!on);
      if (on) return;
    }
    void unlock()
      .resume()
      .then(() => ring(tone));
  };
  return { on, blocked: on && !ready, toggle };
}
