import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SCREEN_SAVER, saverMode, type SaverInput } from "./screen-saver.ts";
import { DEFAULT_YULE, parseYule, youTubeId } from "./yule-log.ts";

test("finds the video in a YouTube link", () => {
  for (const link of [
    "https://www.youtube.com/watch?v=w3j6dMm1-fU",
    "youtube.com/watch?v=w3j6dMm1-fU&t=40s",
    "https://youtu.be/w3j6dMm1-fU?si=abc",
    "https://m.youtube.com/watch?v=w3j6dMm1-fU",
    "https://www.youtube.com/live/w3j6dMm1-fU",
    "https://www.youtube-nocookie.com/embed/w3j6dMm1-fU",
    " w3j6dMm1-fU ",
  ]) {
    assert.equal(youTubeId(link), "w3j6dMm1-fU", link);
  }
  assert.equal(youTubeId("https://vimeo.com/123456"), null);
  assert.equal(youTubeId("https://www.youtube.com/@somechannel"), null);
  assert.equal(youTubeId("fire"), null);
});

test("Yule settings fill gaps", () => {
  assert.deepEqual(parseYule(undefined), DEFAULT_YULE);
  assert.deepEqual(parseYule({ on: true, video: "bad", volume: 25, backAfterMinutes: 0 }), { ...DEFAULT_YULE, on: true, volume: 25 });
});

const min = 60_000;
const yule = { ...DEFAULT_SCREEN_SAVER, yule: { ...DEFAULT_YULE, on: true } };
const base: SaverInput = { minute: 15 * 60, weekday: 4, idleMs: 0, settings: yule, meals: [], appOpen: false };

test("the fire comes back soon after a tap, any time of day", () => {
  assert.equal(saverMode({ ...base, idleMs: 1 * min }), "none");
  assert.equal(saverMode({ ...base, idleMs: 2 * min }), "yule");
  assert.equal(saverMode({ ...base, idleMs: 2 * min, settings: { ...yule, idleMinutes: 0 } }), "yule");
});

test("the fire never covers an app, and the screen still turns off overnight", () => {
  assert.equal(saverMode({ ...base, idleMs: 5 * min, appOpen: true }), "none");
  assert.equal(saverMode({ ...base, minute: 2 * 60, idleMs: 5 * min }), "off");
  const art = { ...yule, overnight: { ...yule.overnight, mode: "art" as const } };
  assert.equal(saverMode({ ...base, settings: art, minute: 2 * 60, idleMs: 5 * min }), "yule");
});
