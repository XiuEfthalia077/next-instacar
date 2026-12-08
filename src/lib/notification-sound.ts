"use client";

import { useSyncExternalStore } from "react";

const MUTE_STORAGE_KEY = "instacar-notifications-muted";
const MUTE_CHANGE_EVENT = "instacar:notifications-mute-change";

let sharedAudioCtx: AudioContext | null = null;
let unlockBound = false;

function getAudioContextClass(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & { webkitAudioContext?: typeof AudioContext };
  return window.AudioContext ?? win.webkitAudioContext ?? null;
}

function getOrCreateAudioContext(): AudioContext | null {
  const Ctx = getAudioContextClass();
  if (!Ctx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

/**
 * Registers one-time passive user-gesture listeners so Web Audio unlocks
 * cleanly when the user interacts with the dashboard.
 */
export function ensureAudioUnlocked(): () => void {
  if (typeof window === "undefined" || unlockBound) return () => {};
  unlockBound = true;

  const unlock = () => {
    const ctx = getOrCreateAudioContext();
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {
        /* ignore autoplay block until next gesture */
      });
    }
    if (ctx && ctx.state === "running") {
      cleanup();
    }
  };

  const cleanup = () => {
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
    unlockBound = false;
  };

  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { passive: true });

  return cleanup;
}

/**
 * Plays a crisp 3-tone Web Audio API chime for urgent notifications.
 * Gracefully no-ops if Web Audio is unavailable or blocked by autoplay rules.
 */
export async function playUrgentAlertChime(): Promise<boolean> {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return false;

    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    if (ctx.state !== "running") return false;

    const now = ctx.currentTime;
    const notes = [
      { freq: 880, start: 0, duration: 0.14 },
      { freq: 1174.66, start: 0.11, duration: 0.16 },
      { freq: 1567.98, start: 0.22, duration: 0.28 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.14, now + note.start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.02);
    }

    return true;
  } catch {
    return false;
  }
}

export function isNotificationsMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function setNotificationsMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? "true" : "false");
    window.dispatchEvent(new CustomEvent(MUTE_CHANGE_EVENT));
  } catch {
    /* ignore storage errors */
  }
}

function subscribeMute(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === MUTE_STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(MUTE_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(MUTE_CHANGE_EVENT, callback);
  };
}

/** SSR-safe mute state hook backed by localStorage. */
export function useNotificationMuted(): boolean {
  return useSyncExternalStore(
    subscribeMute,
    isNotificationsMuted,
    () => false,
  );
}
