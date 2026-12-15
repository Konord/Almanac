import { test } from "node:test";
import assert from "node:assert/strict";
import { copyRoutine, dailyListState, draftProblem, joinRuns, kindFor, type ManagerDraft } from "./routine-manager.ts";

test("kind comes from when the routine happens", () => {
  assert.equal(kindFor({ usual_start: "07:30" }), "morning");
  assert.equal(kindFor({ usual_start: "15:00" }), "daily");
  assert.equal(kindFor({ usual_start: "19:30" }), "night");
});

const routine = {
  id: "new-1",
  name: "Morning",
  usual_start: "07:00",
  usual_minutes: 30,
  habit_since: null,
  visibility: "everyone",
  is_template: false,
  together: false,
};
const draft = (changes: Partial<ManagerDraft> = {}): ManagerDraft => ({
  routines: [routine],
  steps: [{ id: "new-2", routine_id: "new-1", text: "Brush teeth", icon: null, habit_since: null, daily_list: false }],
  uses: [],
  meals: [{ id: "dinner", name: "Dinner", icon: null, usual_time: "18:00", minutes: 30, presets: [null, null, "c:tacos", null, null, null, null] }],
  mealUses: [],
  ...changes,
});

test("drafts are checked before saving", () => {
  assert.equal(draftProblem(draft()), null);
  assert.match(draftProblem(draft({ routines: [{ ...routine, name: " " }] })) ?? "", /needs a name/);
  assert.match(draftProblem(draft({ routines: [{ ...routine, usual_start: "" }] })) ?? "", /Choose a time/);
  assert.match(draftProblem(draft({ routines: [{ ...routine, usual_minutes: Number.NaN }] })) ?? "", /between 5 and 240/);
  assert.match(draftProblem(draft({ steps: [{ id: "x", routine_id: "new-1", text: "", icon: null, habit_since: null, daily_list: false }] })) ?? "", /step is empty/);
});

test("meal blocks are checked too", () => {
  const dinner = draft().meals[0];
  assert.match(draftProblem(draft({ meals: [{ ...dinner, name: "" }] })) ?? "", /Every meal needs a name/);
  assert.match(draftProblem(draft({ meals: [{ ...dinner, minutes: 5 }] })) ?? "", /between 10 and 240/);
});

test("the routine's daily list switch is all, some or none of its steps", () => {
  assert.equal(dailyListState([{ daily_list: true }, { daily_list: true }]), "all");
  assert.equal(dailyListState([{ daily_list: true }, { daily_list: false }]), "some");
  assert.equal(dailyListState([{ daily_list: false }]), "none");
  assert.equal(dailyListState([]), "none");
});

test("neighbouring columns at the same time share one bubble", () => {
  const b = (routineId: string, start: number, end: number) => ({ routineId, start, end });
  const runs = joinRuns([
    [b("tidy", 1110, 1125), b("bed", 1200, 1230)],
    [b("tidy", 1110, 1125), b("bed", 1230, 1260)],
    [b("tidy", 1110, 1125)],
    [],
    [b("tidy", 1110, 1125)],
  ]);
  const tidy = runs.filter((r) => r.routineId === "tidy").map((r) => [r.c0, r.c1]);
  assert.deepEqual(tidy, [
    [0, 2],
    [4, 4],
  ]);
  // Different bedtimes: separate blocks.
  assert.deepEqual(
    runs.filter((r) => r.routineId === "bed").map((r) => [r.c0, r.c1]),
    [
      [0, 0],
      [1, 1],
    ],
  );
});

test("templates are copies, and never on anyone's day", () => {
  let n = 0;
  const id = () => `new-c${(n += 1)}`;
  const shared = { ...draft({ uses: [{ id: "u0", routine_id: "new-1", member_id: "ava", day_type_id: "d" }] }), steps: [{ id: "new-2", routine_id: "new-1", text: "Brush teeth", icon: null, habit_since: null, daily_list: true }] };
  const copy = copyRoutine(shared, "new-1", id, true);
  assert.ok(copy);
  assert.equal(copy.routine.is_template, true);
  assert.notEqual(copy.routine.id, "new-1");
  assert.deepEqual(copy.steps.map((s) => [s.routine_id, s.text, s.daily_list]), [[copy.routine.id, "Brush teeth", true]]);
  const withTemplate = { ...shared, routines: [...shared.routines, copy.routine], steps: [...shared.steps, ...copy.steps] };
  assert.equal(draftProblem(withTemplate), null);
  assert.match(
    draftProblem({ ...withTemplate, uses: [...withTemplate.uses, { id: "u", routine_id: copy.routine.id, member_id: "ava", day_type_id: "d" }] }) ?? "",
    /template can't be on someone's day/,
  );
});
