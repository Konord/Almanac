import { test } from "node:test";
import assert from "node:assert/strict";
import { CURRENCIES, TIME_ZONES, withCurrent } from "./places.ts";

test("every offered time zone is a real one", () => {
  for (const z of TIME_ZONES) assert.doesNotThrow(() => new Intl.DateTimeFormat("en", { timeZone: z.value }));
});

test("a listed value adds nothing", () => {
  assert.equal(withCurrent(TIME_ZONES, "America/Toronto").length, TIME_ZONES.length);
  assert.equal(withCurrent(CURRENCIES, "CAD").length, CURRENCIES.length);
});

test("an unlisted value is kept as one more chip", () => {
  const zones = withCurrent(TIME_ZONES, "America/New_York");
  assert.deepEqual(zones.at(-1), { value: "America/New_York", label: "New York" });
  assert.deepEqual(withCurrent(CURRENCIES, "JPY").at(-1), { value: "JPY", label: "JPY" });
});
