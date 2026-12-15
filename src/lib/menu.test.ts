import { test } from "node:test";
import assert from "node:assert/strict";
import { clampBatches, forAdding, mainDish, mainsUnder, oftenWith, pairCounts, partLabel } from "./menu.ts";

const dishes = [
  { id: "pork", name: "Pork chops", role: "main" as const, tags: ["meat"] },
  { id: "chicken", name: "Roast chicken", role: "main" as const, tags: ["meat"] },
  { id: "tacos", name: "Beef tacos", role: "main" as const, tags: ["tacos"] },
  { id: "mash", name: "Mashed potatoes", role: "side" as const, tags: [] },
  { id: "carrot", name: "Glazed carrots", role: "side" as const, tags: [] },
  { id: "corn", name: "Corn", role: "side" as const, tags: [] },
  { id: "chili", name: "Chili", role: "main" as const, tags: ["meat"], is_backup: true },
];

test("the picker shows mains under a tag, by name, never backups", () => {
  assert.deepEqual(mainsUnder(dishes, "meat").map((d) => d.id), ["pork", "chicken"]);
  assert.deepEqual(mainsUnder(dishes, null).map((d) => d.id), ["tacos", "pork", "chicken"]);
  assert.deepEqual(mainsUnder(dishes, "pasta"), []);
});

test("sides picked with a main before come first", () => {
  const pairs = pairCounts([
    ["pork", "corn", "mash"],
    ["pork", "corn"],
    ["pork", "corn", "corn"],
    ["chicken", "carrot"],
    [],
  ]);
  assert.deepEqual(pairs.pork, { corn: 3, mash: 1 });
  assert.deepEqual(forAdding(dishes, "side", "pork", pairs).map((d) => d.id), ["corn", "mash", "carrot"]);
  // With no main, or a main never planned, it's just by name.
  assert.deepEqual(forAdding(dishes, "side", null, pairs).map((d) => d.id), ["corn", "carrot", "mash"]);
  assert.deepEqual(forAdding(dishes, "side", "tacos", pairs).map((d) => d.id), ["corn", "carrot", "mash"]);
  // Another main can go on top too.
  assert.deepEqual(forAdding(dishes, "main", "pork", pairs).map((d) => d.id), ["tacos", "pork", "chicken"]);
  assert.equal(oftenWith("pork", "corn", pairs), 3);
  assert.equal(oftenWith(null, "corn", pairs), 0);
});

test("batches are whole numbers from 1 to 3", () => {
  assert.equal(clampBatches(0), 1);
  assert.equal(clampBatches(2.4), 2);
  assert.equal(clampBatches(9), 3);
  assert.equal(clampBatches("x"), 1);
});

test("a meal is called after its first dish", () => {
  assert.equal(mainDish([{ recipeId: "pork" }, { recipeId: "corn" }]), "pork");
  assert.equal(mainDish([]), null);
  assert.equal(partLabel("Beef tacos", 2, "Tue"), "Beef tacos ×2 · Tue");
});
