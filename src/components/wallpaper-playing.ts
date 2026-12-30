"use client";

import { useSyncExternalStore } from "react";

/*
 * Whether a living wallpaper is playing full screen (src/app/wallpapers).
 * The screen saver treats it like an open app: it never covers it, and
 * overnight it doesn't turn the screen off under it.
 */

let playing = false;
const listeners = new Set<() => void>();

export function setWallpaperPlaying(on: boolean) {
  if (playing === on) return;
  playing = on;
  for (const l of listeners) l();
}

export function useWallpaperPlaying(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => playing,
    () => false,
  );
}
