import { test } from "node:test";
import assert from "node:assert/strict";
import { wallpaperLink, wallpaperThumbnail } from "./wallpapers.ts";

test("reads video, live and channel links", () => {
  assert.deepEqual(wallpaperLink("https://www.youtube.com/watch?v=SnHke968zAA"), { video: "SnHke968zAA" });
  assert.deepEqual(wallpaperLink("https://www.youtube.com/live/y-kJZZvi8Gg?si=x"), { video: "y-kJZZvi8Gg" });
  assert.deepEqual(wallpaperLink("https://www.youtube.com/channel/UCMWAvusUV2eeVVHZDKiMKrw"), { channel: "UCMWAvusUV2eeVVHZDKiMKrw" });
  assert.deepEqual(wallpaperLink("youtube.com/@ExploreFarmLife/streams"), { handle: "@ExploreFarmLife" });
  assert.deepEqual(wallpaperLink("@ExploreFarmLife"), { handle: "@ExploreFarmLife" });
  assert.equal(wallpaperLink("https://vimeo.com/123"), null);
  assert.equal(wallpaperLink("https://www.youtube.com/feed/subscriptions"), null);
  assert.equal(wallpaperLink("sheep"), null);
});

test("cards use YouTube's still for videos only", () => {
  assert.equal(wallpaperThumbnail({ videoId: "SnHke968zAA" }), "https://i.ytimg.com/vi/SnHke968zAA/hq720.jpg");
  assert.equal(wallpaperThumbnail({ videoId: null }), null);
});
