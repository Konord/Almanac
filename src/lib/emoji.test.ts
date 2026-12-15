import { test } from "node:test";
import assert from "node:assert/strict";
import { emojiImage, emojiPage, eventEmoji, ideaWords, searchEmoji, suggestEmoji, usedMost } from "./emoji.ts";
import { WORD_IDEAS } from "./emoji-ideas.ts";

test("emoji with and without the emoji marker find the same picture", () => {
  assert.equal(emojiImage("🛏️"), "/emoji/bed.png");
  assert.equal(emojiImage("🛏"), "/emoji/bed.png");
  assert.equal(emojiImage("⚖️"), "/emoji/balance_scale.png");
});

test("an emoji without a bundled picture has no image", () => {
  assert.equal(emojiImage("💾"), null);
  assert.equal(emojiImage(null), null);
  assert.equal(emojiImage(""), null);
});

test("an event's own picture wins over a guess", () => {
  assert.equal(eventEmoji("🍕", "Dentist"), "🍕");
});

test("a picture is guessed from the title", () => {
  assert.equal(eventEmoji(null, "Dentist for Sam"), "🦷");
  assert.equal(eventEmoji("", "Court"), "⚖️");
  assert.equal(eventEmoji(null, "Grandpa's birthday"), "🎂");
  assert.equal(eventEmoji(null, "Hockey game"), "🏒");
  assert.equal(eventEmoji(null, "Something else"), "📅");
});

test("every emoji the starter routines use has a picture", () => {
  for (const e of ["🍎", "🍽️", "🎒", "🎮", "👕", "💇", "📖", "📚", "😴", "🚽", "🛁", "🛏️", "🥞", "🥣", "🧥", "🧸", "🧺", "🧼", "🧽", "🪥", "🥪", "💧", "🔒", "📅"]) {
    assert.ok(emojiImage(e), `missing picture for ${e}`);
  }
});

test("suggests the guessed picture first, with why", () => {
  const s = suggestEmoji("Dentist for Ava");
  assert.equal(s[0].emoji, "🦷");
  assert.equal(s[0].why, '"dentist"');
  assert.equal(s.length, 6);
});

test("suggests everyday pictures for an unknown title", () => {
  const s = suggestEmoji("Zorblax");
  assert.equal(s[0].emoji, "📅");
  assert.ok(s.every((c) => c.why === "everyday"));
});

test("finds pictures by name or extra words", () => {
  assert.equal(searchEmoji("hock")[0].emoji, "🏒");
  assert.ok(searchEmoji("wfh").some((c) => c.emoji === "🏡"));
  assert.ok(searchEmoji("laundry").some((c) => c.emoji === "🧺"));
  assert.equal(searchEmoji("zzzz").length, 0);
});

test("the big set: searches standard names and keywords, best first", () => {
  assert.equal(searchEmoji("cake")[0].emoji, "🎂");
  assert.equal(searchEmoji("church")[0].emoji, "⛪");
  assert.ok(searchEmoji("full moon").some((c) => c.emoji === "🌕"));
  assert.ok(!searchEmoji("hock").some((c) => c.name === "shaking face"));
  assert.ok(searchEmoji("thunder").length > 0);
});

test("the big set leaves out what Connor didn't want", () => {
  for (const e of ["🗾", "💾", "📼", "💶", "♈", "⬆", "🔟", "🈳", "⚰", "🇦🇫"]) {
    assert.equal(emojiImage(e), null, `${e} should be left out`);
  }
  for (const e of ["⛪", "🪦", "🍺", "🗡", "🔴", "🌕", "🧑‍🍳", "🏁"]) assert.ok(emojiImage(e), `${e} should be in`);
});

test("the useful ones added back (2026-12-15): hands, men and women, families, clocks, a few flags and signs", () => {
  for (const e of ["🤌", "👨‍🍳", "👩‍🏫", "👵", "💃", "👨‍👩‍👧‍👦", "🕐", "🇨🇦", "🏳️‍🌈", "🚻", "🚾", "🟥", "➕", "🆕"]) {
    assert.ok(emojiImage(e), `${e} should be in`);
  }
});

test("browsing a tab goes page by page", () => {
  const first = emojiPage(0, 0, 30);
  assert.equal(first.choices.length, 30);
  assert.equal(first.choices[0].emoji, "😀");
  assert.ok(first.pages > 1);
  assert.equal(emojiPage(0, 999, 30).choices.length > 0, true);
});

test("every idea is a picture we have", () => {
  for (const [word, emoji] of Object.entries(WORD_IDEAS)) {
    for (const e of emoji) assert.ok(emojiImage(e), `no picture for ${e} (idea for "${word}")`);
  }
});

test("idea words drop little words and possessives and know plurals and -ing", () => {
  const words = ideaWords("Ava's swimming lessons at the pool");
  assert.deepEqual(words.map((w) => w[0]), ["ava", "swimming", "lessons", "pool"]);
  assert.ok(words[1].includes("swim"));
  assert.ok(words[2].includes("lesson"));
});

test("suggests several ideas for each word, not just one", () => {
  const s = suggestEmoji("Swim lessons", 14).map((c) => c.emoji);
  for (const e of ["🏊", "🥽", "🩱"]) assert.ok(s.includes(e), `missing ${e}`);
  const school = suggestEmoji("PA day", 14).map((c) => c.emoji);
  assert.ok(school.includes("🏫"));
  const ballet = suggestEmoji("Sam's ballet recital", 14).map((c) => c.emoji);
  assert.ok(ballet.includes("🩰") && ballet.includes("🎹"));
});

test("what the household picked before for the same words comes first", () => {
  const history = [
    { name: "Vacuum", emoji: "🧹" },
    { name: "Swim practice", emoji: "🐬" },
    { name: "Swim lessons", emoji: "🌊" },
  ];
  const s = suggestEmoji("Swim lessons", 14, history);
  assert.equal(s[0].emoji, "🌊");
  assert.equal(s[0].why, "used for Swim lessons");
  assert.equal(s[1].emoji, "🐬");
  assert.ok(!s.some((c) => c.why === "used for Vacuum"));
});

test("used most counts things, picks here count double, ties go to the newest", () => {
  const history = [
    { name: "Hockey", emoji: "🏒" },
    { name: "Hockey game", emoji: "🏒" },
    { name: "Dentist", emoji: "🦷" },
    { name: "Laundry", emoji: "🧺" },
    { name: "Nothing", emoji: "not an emoji" },
  ];
  assert.deepEqual(usedMost(history), ["🏒", "🦷", "🧺"]);
  assert.deepEqual(usedMost(history, ["🍕"]), ["🍕", "🏒", "🦷", "🧺"]);
  assert.deepEqual(usedMost(history, [], 2), ["🏒", "🦷"]);
  assert.deepEqual(usedMost([{ name: "Bed", emoji: "🛏️" }], ["🛏"]), ["🛏"]);
});

test("search puts our ideas for the word first", () => {
  const found = searchEmoji("canada").map((c) => c.emoji);
  assert.deepEqual(found.slice(0, 2), ["🇨🇦", "🍁"]);
  assert.equal(searchEmoji("swimming")[0].emoji, "🏊");
});
