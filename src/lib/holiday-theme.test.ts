import { test } from "node:test";
import assert from "node:assert/strict";
import { HOLIDAY_THEMES, holidayHero, themeFor, themeOn } from "./holiday-theme.ts";

test("Christmas and Halloween get colour themes; Christmas Eve and others don't", () => {
  assert.equal(themeFor("Christmas Day"), "christmas");
  assert.equal(themeFor("Halloween"), "halloween");
  assert.equal(themeFor("Christmas Eve"), null);
  assert.equal(themeFor("Canada Day"), null);
});

test("the hero is the first holiday, not a birthday", () => {
  const hero = holidayHero(
    [
      { kind: "birthday", name: "Leo", icon: "🎂" },
      { kind: "holiday", name: "Remembrance Day", icon: "🍁" },
    ],
    true,
  );
  assert.deepEqual(hero, { title: "Remembrance Day", emoji: "🍁", theme: null });
  assert.equal(holidayHero([{ kind: "birthday", name: "Leo", icon: "🎂" }], true), null);
});

test("switched off in Settings: no hero", () => {
  assert.equal(holidayHero([{ kind: "holiday", name: "Christmas Day", icon: null }], false), null);
  assert.equal(holidayHero([{ kind: "holiday", name: "Christmas Day", icon: null }], true)?.emoji, "🎄");
});

test("holiday themes never touch person colours", () => {
  for (const t of Object.values(HOLIDAY_THEMES)) {
    assert.equal(Object.keys(t.colours).some((k) => k.startsWith("person")), false);
  }
});

test("Christmas colours run Dec 24 to 30, then New Year's on the 31st and 1st", () => {
  assert.equal(themeOn("2026-12-23", [], [], true), null);
  assert.equal(themeOn("2026-12-24", [], [], true), "christmas");
  assert.equal(themeOn("2026-12-30", [], [], true), "christmas");
  assert.equal(themeOn("2026-12-31", [], [], true), "newyear");
  assert.equal(themeOn("2027-01-01", [], [], true), "newyear");
  assert.equal(themeOn("2027-01-02", [], [], true), null);
  assert.equal(themeOn("2026-12-25", [], [], false), null);
});

test("Easter colours run Good Friday through Easter Monday", () => {
  // Easter Sunday 2027 is March 28.
  assert.equal(themeOn("2027-03-25", [], [], true), null);
  assert.equal(themeOn("2027-03-26", [], [], true), "easter");
  assert.equal(themeOn("2027-03-27", [], [], true), "easter");
  assert.equal(themeOn("2027-03-29", [], [], true), "easter");
  assert.equal(themeOn("2027-03-30", [], [], true), null);
});

test("Family Day, Thanksgiving and Halloween by name; only family birthdays", () => {
  assert.equal(themeOn("2027-02-15", [{ kind: "holiday", name: "Family Day", icon: "🏠" }], [], true), "familyday");
  assert.equal(themeOn("2027-10-11", [{ kind: "holiday", name: "Thanksgiving", icon: "🦃" }], [], true), "thanksgiving");
  assert.equal(themeOn("2027-12-16", [{ kind: "holiday", name: "Friendsgiving", icon: "🦃" }], [], true), null);
  assert.equal(themeOn("2027-10-31", [{ kind: "holiday", name: "Halloween", icon: "🎃" }], [], true), "halloween");
  const leo = [{ kind: "birthday" as const, name: "Leo", icon: "🎂" }];
  assert.equal(themeOn("2027-06-02", leo, ["Sam", "Connor"], true), null);
  assert.equal(themeOn("2027-06-02", leo, ["Sam", "Leo"], true), "birthday");
});
