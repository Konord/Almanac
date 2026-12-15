/**
 * Pictures for content (events, routine steps, meals) are emoji, drawn
 * with Microsoft's Fluent 3D emoji images bundled in public/emoji/.
 * An emoji we don't have a picture for is shown as the normal emoji.
 * Only imports plain .ts files so `node --test` can run the tests.
 */

import { EMOJI_DATA, EMOJI_GROUPS } from "./emoji-data.ts";
import { IGNORED_WORDS, WORD_IDEAS } from "./emoji-ideas.ts";

export { EMOJI_GROUPS };

/** Emoji → image file in public/emoji (e.g. "pizza.png"). */
const FILES: Record<string, string> = Object.fromEntries(EMOJI_DATA.map(([emoji, file]) => [emoji, file]));

/** Drops the invisible "show as emoji" marker (U+FE0F) so 🛏️ and 🛏 match. */
function plain(emoji: string): string {
  return emoji.replace(/️/g, "").trim();
}

/** The image path for an emoji, or null if we don't bundle one. */
export function emojiImage(emoji: string | null | undefined): string | null {
  if (!emoji) return null;
  const file = FILES[plain(emoji)];
  return file ? `/emoji/${file}` : null;
}

/**
 * The flat (2D) Fluent picture for an emoji, used for holidays only
 * (Connor, 2026-11-26): bundled as SVGs in public/emoji/flat/. Null if
 * there's no flat one; the 3D picture stands in.
 */
export function emojiFlatImage(emoji: string | null | undefined): string | null {
  if (!emoji) return null;
  const file = FILES[plain(emoji)];
  if (!file || NO_FLAT.has(file)) return null;
  return `/emoji/flat/${file.replace(/\.[a-z]+$/, "")}.svg`;
}
const NO_FLAT = new Set(["piñata.webp"]);

/** A soft wash behind a holiday's picture, in the holiday's colour (a few known ones; warm yellow otherwise). */
const HOLIDAY_WASH_RAW: Record<string, string> = {
  "🎄": "#2f9e5b",
  "🎃": "#f08a24",
  "🍁": "#d8342c",
  "🦃": "#b5651d",
  "💝": "#e5487a",
  "💐": "#e5487a",
  "☘️": "#3aa655",
  "🐰": "#9b7fd4",
  "🐣": "#f2c230",
  "🌷": "#e5487a",
  "🧡": "#f08a24",
  "🎆": "#3b6fd8",
  "👑": "#9b7fd4",
  "🎉": "#f2a33a",
};
const HOLIDAY_WASH = new Map(Object.entries(HOLIDAY_WASH_RAW).map(([e, c]) => [plain(e), c]));
export function holidayWash(emoji: string | null | undefined): string {
  const colour = (emoji && HOLIDAY_WASH.get(plain(emoji))) || "#f2c230";
  return `color-mix(in srgb, ${colour} 9%, var(--color-board))`;
}

/** Words in an event's title → a picture, used when the event has none. */
const GUESSES: [RegExp, string][] = [
  [/\b(court|trial|hearing|lawyer|legal)\b/i, "⚖️"],
  [/\b(dentist|dental|ortho)/i, "🦷"],
  [/\b(doctor|physio|clinic|checkup|check-up|appointment|vaccine|shots?)\b/i, "🩺"],
  [/\b(hospital)\b/i, "🏥"],
  [/\b(swim|swimming|pool)\b/i, "🥽"],
  [/\b(hockey|skat)/i, "🏒"],
  [/\b(soccer|football)\b/i, "⚽"],
  [/\b(run|running|gym|yoga|workout|track)\b/i, "👟"],
  [/\b(piano|music|guitar|band|choir|violin|concert)\b/i, "🎵"],
  [/\b(school|class|parent night|field trip)\b/i, "🎒"],
  [/\b(library|book club|book|reading|homework|study)\b/i, "📚"],
  [/\b(birthday|bday)\b/i, "🎂"],
  [/\b(party|celebrat)/i, "🎉"],
  [/\b(gift|present)s?\b/i, "🎁"],
  [/\b(work|meeting|office|lunch with)\b/i, "💼"],
  [/\b(movie|film|cinema)\b/i, "🍿"],
  [/\b(game night|video game)\b/i, "🎮"],
  [/\b(pizza)\b/i, "🍕"],
  [/\b(taco)s?\b/i, "🌮"],
  [/\b(brunch|breakfast|pancake)s?\b/i, "🥞"],
  [/\b(dinner|supper|lunch)\b/i, "🍽️"],
  [/\b(grocer|shopping|costco|store)/i, "🛒"],
  [/\b(haircut|hair|barber|salon)\b/i, "💇"],
  [/\b(vet|dog|puppy|walk the dog)\b/i, "🐶"],
  [/\b(flight|airport|trip|vacation|holiday)\b/i, "✈️"],
  [/\b(drive|car|pick ?up|drop ?off)\b/i, "🚗"],
  [/\b(grandma|grandpa|grandparents|visit|home)\b/i, "🏡"],
  [/\b(remembrance)\b/i, "🍁"],
  [/\b(halloween|trick or treat)\b/i, "🎃"],
  [/\b(christmas)\b/i, "🎄"],
  [/\b(leaves|rake|yard)\b/i, "🍂"],
  [/\b(laundry)\b/i, "🧺"],
  [/\b(clean|tidy|chores?)\b/i, "🧽"],
  [/\b(bed|sleep|nap)\b/i, "🛏️"],
];

/** The picture to show for an event: its own, else one guessed from its title (else `fallback`). */
export function eventEmoji(icon: string | null | undefined, title: string, fallback = "📅"): string {
  if (icon && icon.trim()) return icon.trim();
  return GUESSES.find(([pattern]) => pattern.test(title))?.[1] ?? fallback;
}

// ---------------------------------------------------------------------------
// Picking a picture: suggestions from a title, and search by name
// ---------------------------------------------------------------------------

export type EmojiChoice = {
  emoji: string;
  /** A short name, e.g. "ice hockey". */
  name: string;
  /** Which tab it lives in: an index into EMOJI_GROUPS. */
  group: number;
  /** Words it can be found by: its name, Unicode's keywords, and our own. */
  words: string[];
};

/** Extra search words for family-calendar things, beyond the standard ones. */
const EXTRA_WORDS: Record<string, string[]> = {
  "🎒": ["school", "bag"],
  "💼": ["work", "office", "meeting", "job"],
  "📅": ["calendar", "date", "event"],
  "🏡": ["home", "house", "work from home", "wfh"],
  "🩺": ["doctor", "appointment", "checkup"],
  "🥽": ["swim", "swimming", "pool"],
  "👟": ["run", "gym", "sports", "walk"],
  "🎵": ["music", "piano", "lesson", "band"],
  "🍽": ["dinner", "lunch", "meal", "restaurant"],
  "💇": ["haircut", "hair", "barber", "salon"],
  "🐶": ["dog", "vet", "pet"],
  "✈": ["flight", "trip", "travel", "vacation"],
  "🚗": ["car", "drive", "pickup", "dropoff"],
  "⚖": ["court", "lawyer", "legal"],
  "🧽": ["clean", "cleaning", "chores"],
  "🎂": ["birthday", "cake"],
  "🎉": ["party", "celebrate"],
  "🍿": ["movie", "film"],
  "🛒": ["groceries", "shopping", "store"],
  "🛏": ["bed", "sleep", "nap"],
  "📚": ["books", "library", "homework", "reading"],
  "🧺": ["laundry", "basket"],
  "🍕": ["pizza day"],
  "🦷": ["dentist"],
  "🏒": ["hockey"],
};

/** Every picture we have, in the standard emoji order. */
export const EMOJI_CHOICES: EmojiChoice[] = EMOJI_DATA.map(([emoji, , name, group, extra]) => {
  const words = new Set([name, ...name.split(" "), ...extra.split(" ").filter(Boolean), ...(EXTRA_WORDS[emoji] ?? [])]);
  return { emoji, name, group, words: [...words] };
});

const BY_EMOJI = new Map(EMOJI_CHOICES.map((c) => [c.emoji, c]));

/** Everyday pictures to offer when the title doesn't suggest anything. */
const EVERYDAY = ["📅", "💼", "🏡", "🍽", "🚗", "🎉", "⭐", "🩺", "🎒", "🛒", "👟", "🎂"];

function choiceFor(emoji: string): EmojiChoice | undefined {
  return BY_EMOJI.get(plain(emoji));
}

/** The picker's details for an emoji (name, tab), if we have its picture. */
export const emojiChoice = choiceFor;

/** A picture the household already gave something, and what that thing is called. */
export type EmojiUse = { name: string; emoji: string };

/**
 * The plain forms of a word, for matching ideas and past names:
 * "swimming" → swimming, swimm, swim, swime; "lessons" → lessons, lesson.
 */
function wordForms(word: string): string[] {
  const forms = [word];
  if (word.length > 4 && word.endsWith("ing")) {
    const stem = word.slice(0, -3);
    forms.push(stem, `${stem}e`);
    if (stem.length > 2 && stem.at(-1) === stem.at(-2)) forms.push(stem.slice(0, -1));
  }
  if (word.length > 4 && word.endsWith("ies")) forms.push(`${word.slice(0, -3)}y`);
  if (word.length > 4 && word.endsWith("es")) forms.push(word.slice(0, -2));
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) forms.push(word.slice(0, -1));
  if (word.length > 4 && word.endsWith("ed")) forms.push(word.slice(0, -2), word.slice(0, -1));
  return forms;
}

/** A name's words that could say what it is ("Ava's swim lessons" → swim, lessons), each in its plain forms. */
export function ideaWords(text: string): string[][] {
  const words = text
    .toLowerCase()
    .replace(/[’']s\b/g, "")
    .match(/[a-z]+/g) ?? [];
  return words.filter((w) => w.length > 1 && !IGNORED_WORDS.has(w)).map(wordForms);
}

const IDEAS = new Map(Object.entries(WORD_IDEAS).map(([word, emoji]) => [word, emoji]));
const PHRASES = Object.keys(WORD_IDEAS).filter((w) => w.includes(" "));

/**
 * A short list of pictures for a title, best first, each with the reason:
 * 1. what the household picked before for something with the same words
 *    ("Swim lessons" → the swimmer you gave "Swim practice"),
 * 2. the one Almanac would guess by itself,
 * 3. our list of family-life ideas for each word (swim → swimmer, goggles, swimsuit),
 * 4. pictures whose name or keywords match a word,
 * 5. then everyday ones.
 */
export function suggestEmoji(title: string, limit = 6, history: EmojiUse[] = []): (EmojiChoice & { why: string })[] {
  const result: (EmojiChoice & { why: string })[] = [];
  const add = (choice: EmojiChoice | undefined, why: string) => {
    if (choice && !result.some((r) => r.emoji === choice.emoji) && result.length < limit) result.push({ ...choice, why });
  };
  const words = ideaWords(title);
  const lower = title.toLowerCase().trim();

  // 1. Past picks for names that share words with this one (the same name first).
  if (words.length > 0) {
    const mine = new Set(words.flat());
    const scored = history
      .map((use, i) => {
        const theirs = ideaWords(use.name);
        const shared = theirs.filter((forms) => forms.some((f) => mine.has(f))).length;
        const same = use.name.toLowerCase().trim() === lower;
        return { use, score: same ? 100 : shared, i };
      })
      .filter((x) => x.score > 0 && x.use.name.trim())
      .sort((a, b) => b.score - a.score || a.i - b.i);
    for (const { use } of scored) add(choiceFor(use.emoji), `used for ${use.name.trim()}`);
  }

  // 2. Almanac's own guess (what "Let Almanac pick" would show).
  for (const [pattern, emoji] of GUESSES) {
    const match = pattern.exec(title);
    if (match) add(choiceFor(emoji), `"${match[0].toLowerCase()}"`);
  }

  // 3. Ideas for phrases, then for each word, in the order they're written.
  for (const phrase of PHRASES) {
    if (lower.includes(phrase)) for (const emoji of IDEAS.get(phrase) ?? []) add(choiceFor(emoji), `"${phrase}"`);
  }
  for (const forms of words) {
    const key = forms.find((f) => IDEAS.has(f));
    if (key) for (const emoji of IDEAS.get(key) ?? []) add(choiceFor(emoji), `"${forms[0]}"`);
  }

  // 4. Pictures named by a word ("dog", "cake"), then ones with it as a keyword.
  for (const forms of words) {
    if (forms[0].length < 3) continue;
    const named =
      EMOJI_CHOICES.find((c) => forms.includes(c.name)) ??
      EMOJI_CHOICES.find((c) => c.name.split(" ").some((w) => forms.includes(w))) ??
      EMOJI_CHOICES.find((c) => c.words.some((w) => forms.includes(w)));
    add(named, `"${forms[0]}"`);
  }

  // 5. Fill up with everyday ones.
  for (const emoji of EVERYDAY) add(choiceFor(emoji), "everyday");
  return result;
}

/**
 * The household's most used pictures: each thing that has a picture counts
 * once, and each pick on this screen (`recent`, newest first) counts twice,
 * so a new favourite shows up straight away. Ties: the most recent first.
 */
export function usedMost(history: EmojiUse[], recent: string[] = [], limit = 21): string[] {
  const counts = new Map<string, { n: number; order: number }>();
  const bump = (emoji: string, by: number, order: number) => {
    const choice = choiceFor(emoji);
    if (!choice) return;
    const had = counts.get(choice.emoji);
    counts.set(choice.emoji, { n: (had?.n ?? 0) + by, order: Math.min(had?.order ?? order, order) });
  };
  recent.forEach((emoji, i) => bump(emoji, 2, i));
  history.forEach((use, i) => bump(use.emoji, 1, recent.length + i));
  return [...counts.entries()]
    .sort((a, b) => b[1].n - a[1].n || a[1].order - b[1].order)
    .slice(0, limit)
    .map(([emoji]) => emoji);
}

/**
 * Pictures matching what's typed, best first: the name starts with it, then
 * a word starts with it, then it appears anywhere. Every typed word has to
 * match. Optionally only one tab (group).
 */
export function searchEmoji(query: string, limit = 18, group?: number): EmojiChoice[] {
  const pool = group === undefined ? EMOJI_CHOICES : EMOJI_CHOICES.filter((c) => c.group === group);
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return pool.slice(0, limit);
  const q = terms.join(" ");
  // A term matches a word it starts, or appears inside the name ("cake" in "cupcake").
  const matches = (c: EmojiChoice, t: string) => c.name.includes(t) || c.words.some((w) => w.startsWith(t));
  const score = (c: EmojiChoice): number => {
    if (!terms.every((t) => matches(c, t))) return -1;
    if (c.name === q) return 0;
    // Our own family-calendar words ("hockey" is ice hockey) come before the rest.
    if ((EXTRA_WORDS[c.emoji] ?? []).some((w) => w.startsWith(q))) return 1;
    if (c.name.startsWith(q)) return 2;
    if (c.name.split(" ").some((w) => w.startsWith(terms[0]))) return 3;
    if (terms.every((t) => c.words.some((w) => w.startsWith(t)))) return 4;
    return 5;
  };
  const found = pool
    .map((c, i) => ({ c, s: score(c), i }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => a.s - b.s || a.i - b.i)
    .map((x) => x.c);
  // Our family-life ideas for the word come first ("canada" → the flag and the maple leaf).
  const ideaKey = wordForms(q).find((f) => IDEAS.has(f));
  const ideas = (ideaKey ? (IDEAS.get(ideaKey) ?? []) : []).flatMap((e) => choiceFor(e) ?? []).filter((c) => group === undefined || c.group === group);
  return [...ideas, ...found.filter((c) => !ideas.includes(c))].slice(0, limit);
}

/** One page of a tab's pictures, for browsing without a search. */
export function emojiPage(group: number, page: number, perPage: number): { choices: EmojiChoice[]; pages: number } {
  const all = EMOJI_CHOICES.filter((c) => c.group === group);
  const pages = Math.max(1, Math.ceil(all.length / perPage));
  const p = Math.min(Math.max(page, 0), pages - 1);
  return { choices: all.slice(p * perPage, (p + 1) * perPage), pages };
}
