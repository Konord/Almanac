/*
 * The Yule log (Connor, 2026-12-23): for Christmas, the kitchen screen can
 * show a crackling fire instead of the paintings. It plays a YouTube fire
 * video, sound and all, from the kitchen screen's own speaker, so Spotify
 * keeps playing on the Bluetooth speaker at the same time.
 *
 * While it's on, the fire takes over the screen whenever nobody has
 * touched it for a little while (not the screen saver's longer wait), and
 * wherever the paintings would show. One tap goes back to Almanac, as with
 * the paintings. Overnight "Screen off" still turns the screen off.
 *
 * This file holds the plain rules, so they can be tested.
 */

/** A fire video to pick without typing a link. Checked on YouTube 2026-12-23: all can be shown on other sites. */
export type YuleFire = { id: string; label: string; hours: number };

export const YULE_FIRES: readonly YuleFire[] = [
  { id: "w3j6dMm1-fU", label: "Fireplace close up", hours: 12 },
  { id: "_CPBoGSKT0E", label: "Christmas cabin", hours: 3 },
  // Opens with a few seconds of "Brought to you by" over the flames.
  { id: "iaQBQp5tgcw", label: "Crackling fireplace", hours: 8 },
];

export const YULE_VOLUMES = [0, 25, 50, 100] as const;
export const YULE_BACK_CHOICES = [1, 2, 5, 10] as const;

export type YuleSettings = {
  on: boolean;
  /** The YouTube video's id (the 11 letters after "v=" in its link). */
  video: string;
  /** The crackle's loudness, 0 (none) to 100. */
  volume: number;
  /** Minutes after a tap before the fire comes back. */
  backAfterMinutes: number;
};

export const DEFAULT_YULE: YuleSettings = { on: false, video: YULE_FIRES[0].id, volume: 50, backAfterMinutes: 2 };

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * The video id in a YouTube link, or null. Takes the id itself, or any of
 * the usual links: youtube.com/watch?v=…, youtu.be/…, /embed/…, /live/…,
 * /shorts/…, with or without "https://" and "www.".
 */
export function youTubeId(text: string): string | null {
  const t = text.trim();
  if (VIDEO_ID.test(t)) return t;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.split("/")[1] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "watch") id = url.searchParams.get("v");
    else if (["embed", "live", "shorts", "v"].includes(parts[0] ?? "")) id = parts[1] ?? null;
  }
  return id && VIDEO_ID.test(id) ? id : null;
}

/** Reads the Yule log settings (kept with the screen saver's), filling any gaps. */
export function parseYule(raw: unknown): YuleSettings {
  const v = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_YULE;
  return {
    on: v.on === true,
    video: typeof v.video === "string" && VIDEO_ID.test(v.video) ? v.video : d.video,
    volume: typeof v.volume === "number" && Number.isInteger(v.volume) && v.volume >= 0 && v.volume <= 100 ? v.volume : d.volume,
    backAfterMinutes:
      typeof v.backAfterMinutes === "number" && Number.isInteger(v.backAfterMinutes) && v.backAfterMinutes >= 1 && v.backAfterMinutes <= 60 ? v.backAfterMinutes : d.backAfterMinutes,
  };
}

/** The fire's picture while the video loads, from YouTube. */
export const yuleThumbnail = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
