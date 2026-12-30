import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import type { NextRequest } from "next/server";
import { wallpaperFilePath } from "@/lib/wallpaper-folder";

/*
 * One video (or its card's picture) from the wallpapers folder. Videos are
 * sent in pieces when the browser asks for a range, which is how it starts
 * playing at once and loops without loading the whole file first.
 */

const TYPES: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  mkv: "video/x-matroska",
  mov: "video/quicktime",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export async function GET(req: NextRequest, ctx: RouteContext<"/wallpaper-file/[file]">) {
  const { file } = await ctx.params;
  const full = wallpaperFilePath(file);
  if (!full) return new Response("Not here.", { status: 404 });
  try {
    const info = await stat(full);
    if (!info.isFile()) return new Response("Not here.", { status: 404 });
    const type = TYPES[full.slice(full.lastIndexOf(".") + 1).toLowerCase()] ?? "application/octet-stream";
    const size = info.size;
    const headers = { "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=86400" };

    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
    if (range && (range[1] || range[2])) {
      let start: number;
      let end: number;
      if (range[1]) {
        start = Number(range[1]);
        end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      } else {
        // "The last N bytes".
        start = Math.max(0, size - Number(range[2]));
        end = size - 1;
      }
      if (start >= size || start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
      const body = Readable.toWeb(createReadStream(full, { start, end })) as ReadableStream<Uint8Array>;
      return new Response(body, { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
    }

    const body = Readable.toWeb(createReadStream(full)) as ReadableStream<Uint8Array>;
    return new Response(body, { headers: { ...headers, "Content-Length": String(size) } });
  } catch {
    return new Response("Not here.", { status: 404 });
  }
}
