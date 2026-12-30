"use client";

import { useSyncExternalStore } from "react";
import { loadSound, playSound } from "./sound-player";
import { DEFAULT_SOUNDS, SOUNDS, VOLUME_GAIN, inQuietHours, minuteOfDay, nextFile, type SoundName, type SoundSettings } from "./sounds";

/*
 * Plays Almanac's sounds (see sounds.ts for what they are). A sound only
 * plays when:
 *
 *  - this screen has sounds turned on. That's kept in this browser, not in
 *    the household's settings, because it's about this one screen: on for
 *    the kitchen screen, off for the iPad and phones (Connor, 2026-12-23).
 *    Until it's set, it's on wherever the launcher helper runs (the kitchen
 *    PC), like the screen saver;
 *  - it isn't the household's quiet hours.
 *
 * Call sfx("cross") from anything a finger does. It never throws and never
 * waits: with sounds off it does nothing.
 */

const KEY = "almanac-sounds-here";
const EVENT = "almanac-sounds-here";

export type Here = "on" | "off" | null;

function readHere(): Here {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === "on" || v === "off" ? v : null;
  } catch {
    return null;
  }
}

export function setSoundsHere(value: "on" | "off") {
  try {
    window.localStorage.setItem(KEY, value);
  } catch {
    // Private browsing: it just won't be remembered.
  }
  window.dispatchEvent(new Event(EVENT));
  if (value === "on") warmUp();
}

export function useSoundsHere(): Here {
  return useSyncExternalStore(
    (l) => {
      window.addEventListener(EVENT, l);
      window.addEventListener("storage", l);
      return () => {
        window.removeEventListener(EVENT, l);
        window.removeEventListener("storage", l);
      };
    },
    readHere,
    () => null,
  );
}

// What the page told us (components/sounds.tsx): the household's settings, and whether this is the kitchen PC.
let settings: SoundSettings = DEFAULT_SOUNDS;
let timeZone = "UTC";
let kitchen = false;

export function setSoundSetup(next: { settings: SoundSettings; timeZone: string }) {
  settings = next.settings;
  timeZone = next.timeZone;
}

export function setKitchenScreen(isKitchen: boolean) {
  kitchen = isKitchen;
  if (soundsOnHere()) warmUp();
}

/** Whether this screen plays sounds at all. */
export function soundsOnHere(): boolean {
  if (typeof window === "undefined") return false;
  const here = readHere();
  return here === "on" || (here === null && kitchen);
}

let warm = false;
/** Fetches every sound once, so the first tick isn't late. */
function warmUp() {
  if (warm || typeof window === "undefined") return;
  warm = true;
  for (const sound of Object.values(SOUNDS)) for (const file of sound.files) void loadSound(file);
}

const lastFile: Partial<Record<SoundName, string>> = {};

type Options = {
  /** Seconds from now (the flourish waits for the pencil line). */
  delay?: number;
  /** Play even in quiet hours (a timer you set yourself). */
  evenInQuietHours?: boolean;
  /** Louder or softer than usual (1 is usual). */
  volume?: number;
};

/** Plays a sound if this screen may. Returns whether it did. */
export function sfx(name: SoundName, { delay = 0, evenInQuietHours = false, volume = 1 }: Options = {}): boolean {
  try {
    if (!soundsOnHere()) return false;
    if (!evenInQuietHours && inQuietHours(settings, minuteOfDay(new Date(), timeZone))) return false;
    const sound = SOUNDS[name];
    const file = nextFile(name, lastFile[name] ?? null, Math.random());
    lastFile[name] = file;
    const wander = sound.wander ? 1 + (Math.random() * 2 - 1) * sound.wander : 1;
    // A little louder or softer each time too, when the pitch wanders.
    const level = sound.wander ? 0.88 + Math.random() * 0.12 : 1;
    playSound(file, { volume: sound.volume * VOLUME_GAIN[settings.volume] * volume * level, rate: wander, delay });
    return true;
  } catch {
    return false;
  }
}
