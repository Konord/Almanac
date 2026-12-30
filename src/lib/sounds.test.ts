import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { DEFAULT_SOUNDS, SOUNDS, inQuietHours, minuteOfDay, nextFile, parseSounds, type SoundName } from "./sounds.ts";

const at = (h: number, m = 0) => h * 60 + m;

test("quiet hours that run past midnight", () => {
  const s = { quietFrom: "21:00", quietTo: "07:00" };
  assert.equal(inQuietHours(s, at(22)), true);
  assert.equal(inQuietHours(s, at(3)), true);
  assert.equal(inQuietHours(s, at(7)), false);
  assert.equal(inQuietHours(s, at(12)), false);
  assert.equal(inQuietHours(s, at(21)), true);
});

test("quiet hours within one day, and none at all", () => {
  assert.equal(inQuietHours({ quietFrom: "13:00", quietTo: "15:00" }, at(14)), true);
  assert.equal(inQuietHours({ quietFrom: "13:00", quietTo: "15:00" }, at(16)), false);
  assert.equal(inQuietHours({ quietFrom: "09:00", quietTo: "09:00" }, at(9)), false);
});

test("parseSounds fills gaps and ignores bad values (and the old mute)", () => {
  assert.deepEqual(parseSounds(null), DEFAULT_SOUNDS);
  assert.deepEqual(parseSounds({ muted: true, quietFrom: "25:00", quietTo: "06:30", volume: "deafening", output: "bluetooth" }), {
    quietFrom: "21:00",
    quietTo: "06:30",
    volume: "loud",
    output: "screen",
  });
  assert.equal(parseSounds({ volume: "soft" }).volume, "soft");
});

test("every sound's files are in public/", () => {
  for (const name of Object.keys(SOUNDS) as SoundName[]) {
    assert.ok(SOUNDS[name].files.length > 0, name);
    for (const file of SOUNDS[name].files) assert.ok(existsSync(new URL(`../../public${file}`, import.meta.url)), file);
  }
});

test("the cross-off takes turns and never repeats itself", () => {
  const [a, b, c] = SOUNDS.cross.files;
  assert.equal(nextFile("cross", null, 0), a);
  assert.equal(nextFile("cross", null, 0.99), c);
  assert.equal(nextFile("cross", a, 0), b);
  assert.equal(nextFile("cross", a, 0.99), c);
  assert.equal(nextFile("cross", b, 0.4), a);
  // A sound with one file just plays it again.
  assert.equal(nextFile("done", SOUNDS.done.files[0], 0.5), SOUNDS.done.files[0]);
});

test("the minute of the day follows the household's time zone", () => {
  const noonUtc = new Date("2026-12-30T12:00:00Z");
  assert.equal(minuteOfDay(noonUtc, "America/Toronto"), at(7));
  assert.equal(minuteOfDay(noonUtc, "UTC"), at(12));
  assert.equal(minuteOfDay(new Date("2026-12-30T05:30:00Z"), "America/Toronto"), at(0, 30));
});
