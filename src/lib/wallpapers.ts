import { youTubeId } from "./yule-log.ts";

/*
 * Living wallpapers (Connor, 2026-12-30): a short, fixed list of long or
 * live YouTube videos (the Yule log, an aquarium, farm and nest cams) that
 * the kitchen screen can show full screen. It's a walled garden: only what's
 * on the list plays, and adding to the list needs a parent's PIN.
 *
 * A wallpaper is a video file from the wallpapers folder on the server
 * (WALLPAPER_FOLDER, src/lib/wallpaper-folder.ts), one YouTube video (a long
 * video or a live stream), or a YouTube channel, which shows whatever that channel is streaming live right now,
 * so a cam that restarts its stream with a new link keeps working.
 *
 * This file holds the plain rules, so they can be tested.
 */

export type Wallpaper = {
  id: string;
  name: string;
  icon: string | null;
  videoId: string | null;
  channelId: string | null;
  live: boolean;
  /** A video file in the wallpapers folder on the server: its address, and its card's picture if it has one. */
  file: string | null;
  poster: string | null;
};

/** What a pasted link points at: a video, a channel, or a channel's @handle (found on the server). */
export type WallpaperLink = { video: string } | { channel: string } | { handle: string };

const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;
const HANDLE = /^@[A-Za-z0-9._-]{3,30}$/;

/** Reads a YouTube link: a video, youtube.com/channel/UC…, or youtube.com/@name (with or without /live). */
export function wallpaperLink(text: string): WallpaperLink | null {
  const t = text.trim();
  const video = youTubeId(t);
  if (video) return { video };
  if (HANDLE.test(t)) return { handle: t };
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");
  if (host !== "youtube.com") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] === "channel" && CHANNEL_ID.test(parts[1] ?? "")) return { channel: parts[1] };
  if (parts[0] && HANDLE.test(decodeURIComponent(parts[0]))) return { handle: decodeURIComponent(parts[0]) };
  return null;
}

/** The picture for a wallpaper's card: YouTube's still of the video, or none for a channel. */
export function wallpaperThumbnail(w: Pick<Wallpaper, "videoId"> & Partial<Pick<Wallpaper, "poster">>): string | null {
  if (w.poster) return w.poster;
  // hq720 is 16:9 with no black bands; a few videos only have the smaller mqdefault (see the card).
  return w.videoId ? `https://i.ytimg.com/vi/${w.videoId}/hq720.jpg` : null;
}

/** Cards on one page of the picker (two rows of five: nothing scrolls). */
export const WALLPAPERS_PER_PAGE = 10;

/** Pictures to pick from for a new wallpaper. */
export const WALLPAPER_ICONS = ["🔥", "🎄", "❄️", "🐠", "🪼", "🐑", "🦅", "🐄", "🍁", "🌊", "📺"] as const;

export const WALLPAPER_VOLUMES = [0, 25, 50, 100] as const;
export const volumeLabel = (v: number) => (v === 0 ? "Off" : v === 25 ? "Quiet" : v === 50 ? "Medium" : "Loud");

export const PIN = /^\d{4,8}$/;
