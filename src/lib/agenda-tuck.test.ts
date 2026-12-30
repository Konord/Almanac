import { test } from "node:test";
import assert from "node:assert/strict";
import { tuckSlots, tucksOnTop, type TuckItem } from "./agenda-tuck.ts";

const ev = (key: string, start: number, end: number): TuckItem => ({ key, layer: "event", startMin: start, endMin: end });
const tk = (key: string, start: number, end: number): TuckItem => ({ key, layer: "tuck", startMin: start, endMin: end });
const h = (hours: number) => Math.round(hours * 60);

test("with nothing overlapping, every card is its own slot in time order", () => {
  const slots = tuckSlots([ev("dentist", h(8.5), h(9.5)), tk("morning", h(7), h(8)), tk("lunch", h(12), h(12.5))]);
  assert.deepEqual(
    slots.map((s) => (s.kind === "one" ? s.item.key : "stack")),
    ["morning", "dentist", "lunch"],
  );
});

test("an event running over a routine shares its slot, routine behind", () => {
  const [slot, next] = tuckSlots([tk("morning", h(7), h(8)), ev("dentist", h(7.5), h(8.5)), ev("standup", h(9), h(9.5))]);
  assert.equal(slot.kind, "stack");
  if (slot.kind !== "stack") return;
  assert.equal(slot.key, "morning");
  assert.equal(slot.startMin, h(7));
  assert.deepEqual(slot.events.map((e) => e.key), ["dentist"]);
  assert.deepEqual(slot.tucks.map((e) => e.key), ["morning"]);
  assert.equal(next.kind, "one");
});

test("touching ends don't overlap", () => {
  const slots = tuckSlots([tk("morning", h(7), h(8)), ev("dentist", h(8), h(9))]);
  assert.equal(slots.length, 2);
});

test("a moment inside a meal's time counts as overlapping", () => {
  const [slot] = tuckSlots([tk("lunch", h(12), h(12.5)), ev("call", h(12.25), h(12.25))]);
  assert.equal(slot.kind, "stack");
});

test("two events over each other stay apart, but join through a routine they both cover", () => {
  assert.equal(tuckSlots([ev("a", h(9), h(10)), ev("b", h(9.5), h(10.5))]).length, 2);
  const slots = tuckSlots([ev("a", h(9), h(10)), tk("r", h(9.5), h(11)), ev("b", h(10.5), h(11.5))]);
  assert.equal(slots.length, 1);
  assert.equal(slots[0].kind === "stack" && slots[0].events.length, 2);
});

test("two routines over each other stay apart", () => {
  assert.equal(tuckSlots([tk("a", h(7), h(8)), tk("b", h(7.5), h(8))]).length, 2);
});

test("the eye flips every slot; a notch flips one; a second tap on it undoes that", () => {
  assert.equal(tucksOnTop("morning", false, null), false);
  assert.equal(tucksOnTop("morning", true, null), true);
  assert.equal(tucksOnTop("morning", false, "morning"), true);
  assert.equal(tucksOnTop("lunch", false, "morning"), false);
  assert.equal(tucksOnTop("morning", true, "morning"), false);
});
