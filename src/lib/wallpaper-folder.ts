import { readdir } from "node:fs/promises";
import { basename, extname, join, relative, resolve, sep } from "node:path";

/*
 * Living wallpapers from video files on the computer Almanac runs on
 * (server only). WALLPAPER_FOLDER in .env.local names the folder; every
 * video in it (and in folders inside it) shows as a wallpaper, named after
 * its file. A picture with the same name beside a video (Fireplace.jpg next
 * to Fireplace.mp4) is its card's picture; without one the card shows a
 * frame from the video. Nothing needs a PIN: whoever can put files in the
 * folder already decides what's in it.
 */

const VIDEO = new Set([".mp4", ".m4v", ".webm", ".mkv", ".mov"]);
const PICTURE = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const MAX_DEPTH = 2;
/** The list is read again after this long, so new files show up without a restart. */
const FRESH_MS = 60_000;

export type FolderVideo = { file: string; name: string; poster: string | null };

let cached: { at: number; root: string; videos: FolderVideo[] } | null = null;

export function wallpaperRoot(): string | null {
  const raw = process.env.WALLPAPER_FOLDER?.trim();
  return raw ? resolve(raw) : null;
}

async function filesIn(dir: string, depth: number): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.name.startsWith(".")) continue;
    const full = join(dir, e.name);
    if (e.isDirectory() && depth < MAX_DEPTH) out.push(...(await filesIn(full, depth + 1)));
    else if (e.isFile()) out.push(full);
  }
  return out;
}

/** The videos in the wallpapers folder (none when it isn't set or isn't there). */
export async function listFolderVideos(): Promise<FolderVideo[]> {
  const root = wallpaperRoot();
  if (!root) return [];
  if (cached && cached.root === root && Date.now() - cached.at < FRESH_MS) return cached.videos;
  let videos: FolderVideo[] = [];
  try {
    const files = (await filesIn(root, 1)).map((f) => relative(root, f).split(sep).join("/"));
    const pictures = new Map(files.filter((f) => PICTURE.has(extname(f).toLowerCase())).map((f) => [f.slice(0, -extname(f).length).toLowerCase(), f]));
    videos = files
      .filter((f) => VIDEO.has(extname(f).toLowerCase()))
      .map((f) => {
        const stem = f.slice(0, -extname(f).length);
        return { file: f, name: basename(stem).replace(/[_]+/g, " ").trim().slice(0, 40), poster: pictures.get(stem.toLowerCase()) ?? null };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    videos = [];
  }
  cached = { at: Date.now(), root, videos };
  return videos;
}

/** A file's address on Almanac: /wallpaper-file/<its path, encoded>. */
export function wallpaperFileSrc(file: string): string {
  return `/wallpaper-file/${Buffer.from(file, "utf8").toString("base64url")}`;
}

/** The full path of a file from its address, only if it's a video or picture inside the folder. */
export function wallpaperFilePath(name: string): string | null {
  const root = wallpaperRoot();
  if (!root || !/^[A-Za-z0-9_-]{1,900}$/.test(name)) return null;
  const file = Buffer.from(name, "base64url").toString("utf8");
  const ext = extname(file).toLowerCase();
  if ((!VIDEO.has(ext) && !PICTURE.has(ext)) || file.includes("\0")) return null;
  const full = resolve(root, file);
  return full.startsWith(root + sep) ? full : null;
}
