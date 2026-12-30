import { test } from "node:test";
import assert from "node:assert/strict";
import { bandChanges, groupState, personState, type BandGroup, type BandPerson } from "./routine-band.ts";

const person = (over: Partial<BandPerson> = {}): BandPerson => ({ memberId: "sam", finished: false, done: 2, total: 6, nextStartMin: null, ...over });
const group = (key: string, startMin: number, endMin: number, people: BandPerson[]): BandGroup => ({ key, startMin, endMin, people });

// School morning 7:00 to 7:45; Bedtime 19:30.
const MORNING = 7 * 60;
const MORNING_END = 7 * 60 + 45;

test("a routine is coming up half an hour before it starts, and not earlier", () => {
  assert.equal(personState(person(), MORNING, MORNING_END, MORNING - 31), "waiting");
  assert.equal(personState(person(), MORNING, MORNING_END, MORNING - 30), "coming");
  assert.equal(personState(person(), MORNING, MORNING_END, MORNING), "on");
});

test("over time and unfinished is late until that person's next routine starts", () => {
  const p = person({ nextStartMin: 19 * 60 + 30 });
  assert.equal(personState(p, MORNING, MORNING_END, MORNING_END), "late");
  assert.equal(personState(p, MORNING, MORNING_END, 19 * 60 + 29), "late");
  assert.equal(personState(p, MORNING, MORNING_END, 19 * 60 + 30), "missed");
});

test("with no other routine that day, late lasts the rest of the day", () => {
  assert.equal(personState(person(), MORNING, MORNING_END, 23 * 60), "late");
});

test("finished is done, on time or not", () => {
  assert.equal(personState(person({ finished: true }), MORNING, MORNING_END, MORNING + 5), "done");
  assert.equal(personState(person({ finished: true }), MORNING, MORNING_END, 12 * 60), "done");
});

test("a routine everyone finished stays on the band as done until its time is over", () => {
  const g = group("m", MORNING, MORNING_END, [person({ finished: true }), person({ memberId: "chris", finished: true })]);
  assert.equal(groupState(g, MORNING + 10), "done");
  assert.equal(groupState(g, MORNING_END), null);
});

test("one person late keeps the routine on the band", () => {
  const g = group("m", MORNING, MORNING_END, [person(), person({ memberId: "chris", finished: true })]);
  assert.equal(groupState(g, 9 * 60), "late");
});

test("the band changes when routines come up, start, end and when the next one starts", () => {
  const g = group("m", MORNING, MORNING_END, [person({ nextStartMin: 19 * 60 + 30 })]);
  assert.deepEqual(bandChanges([g]), [6 * 60 + 30, MORNING, MORNING_END, 19 * 60 + 30]);
});
