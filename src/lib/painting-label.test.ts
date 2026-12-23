import { test } from "node:test";
import assert from "node:assert/strict";
import { paintingLabel, storyFile, storyParagraphs } from "./painting-label.ts";

test("artist, title and year come from the file name", () => {
  assert.deepEqual(paintingLabel("1. Winter/Claude Monet - The Magpie (1868-1869).jpg"), { artist: "Claude Monet", title: "The Magpie", year: "1868–1869" });
  assert.deepEqual(paintingLabel("Landscapes/Hendrick Avercamp - A Scene on the Ice (c. 1625).jpg"), { artist: "Hendrick Avercamp", title: "A Scene on the Ice", year: "c. 1625" });
  assert.deepEqual(paintingLabel("Christmas/Piero della Francesca - The Nativity (early 1480s).jpg").year, "early 1480s");
});

test("no year, commas in the title, and a title with its own dash", () => {
  assert.deepEqual(paintingLabel("Romanticism and Realism/Frederic Leighton - The Villa Malta, Rome.jpg"), { artist: "Frederic Leighton", title: "The Villa Malta, Rome", year: null });
  assert.deepEqual(paintingLabel("X/Arthur Rackham - A Midsummer-Night's Dream - Plate 105 (1908).jpg"), { artist: "Arthur Rackham", title: "A Midsummer-Night's Dream – Plate 105", year: "1908" });
});

test("a name that doesn't follow the pattern is all title", () => {
  assert.deepEqual(paintingLabel("General/sunset.jpg"), { artist: null, title: "sunset", year: null });
});

test("stories split at blank lines, and the file sits beside the picture", () => {
  assert.deepEqual(storyParagraphs("\uFEFFOne line\nwraps here.\r\n\r\nTwo.\n\n\n"), ["One line wraps here.", "Two."]);
  assert.equal(storyFile("General/A - B (1900).jpg"), "General/A - B (1900).txt");
});

test("two painters are two spaces apart in the file name", () => {
  assert.equal(paintingLabel("General/Francesco Guardi  Giovanni Antonio Guardi - Erminia and the Shepherds (1750-1755).jpg").artist, "Francesco Guardi and Giovanni Antonio Guardi");
});
