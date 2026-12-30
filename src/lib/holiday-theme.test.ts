import { test } from "node:test";
import assert from "node:assert/strict";
import { HOLIDAY_THEMES, holidayHero, themeFor, themeOn } from "./holiday-theme.ts";

test("Christmas and Halloween get colour themes; Christmas Eve and others don't", () => {
  assert.equal(themeFor("Christmas Day"), "christmas");
  assert.equal(themeFor("Halloween"), "halloween");
  assert.equal(themeFor("Christmas Eve"), null);
  assert.equal(themeFor("Labour Day"), null);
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

test("every holiday look has a pattern, and its title reads on its page colour", async () => {
  const { HOLIDAY_PATTERNS, patternVariables } = await import("./holiday-patterns.ts");
  const lum = (hex: string) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const contrast = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  for (const [name, theme] of Object.entries(HOLIDAY_THEMES)) {
    const pattern = HOLIDAY_PATTERNS[name as keyof typeof HOLIDAY_PATTERNS];
    assert.ok(pattern, `${name} has a pattern`);
    assert.ok(patternVariables(pattern)["--holiday-pattern"].length > 0);
    assert.ok(contrast(theme.colours.title, theme.colours.page) >= 4.5, `${name} title`);
    assert.ok(contrast(theme.colours.titleSoft, theme.colours.page) >= 4.5, `${name} small title`);
    assert.ok(contrast(theme.colours.primaryInk, theme.colours.primary) >= 4.5, `${name} button`);
  }
});

test("Valentine's, Arbor Day and Canada Day get their looks by name", () => {
  assert.equal(themeFor("Valentine's Day"), "valentine");
  assert.equal(themeFor("Arbor Day"), "arbor");
  assert.equal(themeFor("Canada Day"), "canada");
});
