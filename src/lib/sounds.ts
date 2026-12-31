/*
 * Sounds (Connor, 2026-11-15; chosen 2026-12-30). The kitchen screen makes
 * small paper-and-pencil sounds at the moments that matter: a pencil
 * scratch with the cross-off line, a little flourish when a list is
 * finished, paper sliding as a menu opens, a rip when something is
 * removed, a chime for a timer. Everything else stays quiet.
 *
 * This file holds what can be checked without a browser: which file each
 * sound is, the household's settings and the quiet hours. Playing them is
 * src/lib/sfx.ts. The files are in public/sounds/; who made them is in
 * docs/sound-credits.md.
 *
 * Kept free of other imports so `node --test` can run the tests.
 */

/** Where sounds come out. Only the screen's own speaker. */
export type SoundOutput = "screen";

export type SoundVolume = "soft" | "medium" | "loud";

export type SoundSettings = {
  /** Quiet hours, "21:00" to "07:00". They may run past midnight. Equal times mean no quiet hours. */
  quietFrom: string;
  quietTo: string;
  volume: SoundVolume;
  output: SoundOutput;
};

/** The kitchen screen's speaker is small and quiet, so sounds start at full. */
export const DEFAULT_SOUNDS: SoundSettings = { quietFrom: "21:00", quietTo: "07:00", volume: "loud", output: "screen" };

/** How loud each setting plays (1 is the file as it is). */
export const VOLUME_GAIN: Record<SoundVolume, number> = { soft: 0.35, medium: 0.65, loud: 1 };

export type SoundName = "cross" | "done" | "untick" | "open" | "close" | "delete" | "timer" | "shuffle" | "save" | "app";

type Sound = {
  /** Paths under /public. With more than one, they take turns so it never sounds stamped out. */
  files: string[];
  /** How loud next to the others (a rip is dense, a tap is thin). */
  volume: number;
  /** How much the pitch may wander each time (0.06 is 6% up or down). */
  wander: number;
};

export const SOUNDS: Record<SoundName, Sound> = {
  /** The pencil line across a to-do, a routine step or a chore. */
  cross: { files: ["/sounds/cross-1.mp3", "/sounds/cross-2.mp3", "/sounds/cross-3.mp3"], volume: 1, wander: 0.06 },
  /** The last thing on a list is crossed off. */
  done: { files: ["/sounds/done.mp3"], volume: 0.9, wander: 0 },
  /** Unticking, or taking something off. */
  untick: { files: ["/sounds/untick.mp3"], volume: 0.8, wander: 0.04 },
  /** The tray, the Daily List, a card or a sheet opens… */
  open: { files: ["/sounds/open.mp3"], volume: 0.8, wander: 0.03 },
  /** …and closes. */
  close: { files: ["/sounds/close.mp3"], volume: 0.7, wander: 0.03 },
  /** Something is removed for good. */
  delete: { files: ["/sounds/delete.mp3"], volume: 0.55, wander: 0.04 },
  /** A kitchen timer runs out. */
  timer: { files: ["/sounds/timer.mp3"], volume: 1, wander: 0 },
  /** Swapping routines and events front to back on the Agenda (the eye, or a tapped notch). */
  shuffle: { files: ["/sounds/shuffle.mp3"], volume: 0.9, wander: 0.03 },
  /** A screen's changes were saved (two soft notes, once the save went through). */
  save: { files: ["/sounds/save.mp3"], volume: 0.85, wander: 0 },
  /** An app is picked from the tray's apps row. */
  app: { files: ["/sounds/app.mp3"], volume: 0.8, wander: 0.03 },
};

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** Reads the sounds setting from the database, filling gaps with defaults. */
export function parseSounds(raw: unknown): SoundSettings {
  const v = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    quietFrom: typeof v.quietFrom === "string" && HHMM.test(v.quietFrom) ? v.quietFrom : DEFAULT_SOUNDS.quietFrom,
    quietTo: typeof v.quietTo === "string" && HHMM.test(v.quietTo) ? v.quietTo : DEFAULT_SOUNDS.quietTo,
    volume: v.volume === "soft" || v.volume === "medium" || v.volume === "loud" ? v.volume : DEFAULT_SOUNDS.volume,
    output: "screen",
  };
}

/** True during quiet hours. `minute` is minutes since local midnight. */
export function inQuietHours(settings: Pick<SoundSettings, "quietFrom" | "quietTo">, minute: number): boolean {
  const from = minutesOf(settings.quietFrom);
  const to = minutesOf(settings.quietTo);
  if (from === to) return false;
  return from < to ? minute >= from && minute < to : minute >= from || minute < to;
}

/**
 * Which of a sound's files to play next: never the one just played, so a
 * run of ticks keeps changing. `roll` is a random number from 0 up to 1.
 */
export function nextFile(name: SoundName, last: string | null, roll: number): string {
  const { files } = SOUNDS[name];
  const others = files.length > 1 ? files.filter((f) => f !== last) : files;
  return others[Math.min(others.length - 1, Math.floor(roll * others.length))];
}

/** The minute of the day (0 to 1439) in a time zone, for the quiet hours. */
export function minuteOfDay(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return part("hour") * 60 + part("minute");
}
