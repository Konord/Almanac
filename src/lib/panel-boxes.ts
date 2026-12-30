/*
 * The boxes the Today panel's working part flips between with its arrows
 * (Connor, 2026-11-10): the daily list, Up next, any list (To-do,
 * Groceries…), today's routines, habits to tick or count, health logging
 * (2026-11-12) and the chore bucket. Each household picks
 * which ones show in Settings, and in what order (Connor, 2026-12-30).
 */

export type PanelBox = { id: string; name: string };

/** The boxes that aren't lists. */
export const FIXED_BOXES = {
  today: "Daily List",
  upnext: "Up next",
  routines: "Routines",
  habits: "Habits",
  health: "Health",
  bucket: "Chores",
} as const;

/** What a box's id can look like: a fixed box, or a list's id. */
export const BOX_ID = /^(today|upnext|routines|habits|health|bucket|[0-9a-f-]{36})$/;

type ListLike = { id: string; name: string; is_chores: boolean };

/** Every box there could be, in order: the daily list, Up next, the lists, routines, the chore bucket. */
export function allBoxes(lists: ListLike[]): PanelBox[] {
  return [
    { id: "today", name: FIXED_BOXES.today },
    { id: "upnext", name: FIXED_BOXES.upnext },
    // The Chores list isn't a box of its own: the Chores box shows it (Connor, 2026-11-11: one "Chores").
    ...lists.filter((l) => !l.is_chores).map((l) => ({ id: l.id, name: l.name })),
    { id: "routines", name: FIXED_BOXES.routines },
    { id: "habits", name: FIXED_BOXES.habits },
    { id: "health", name: FIXED_BOXES.health },
    { id: "bucket", name: FIXED_BOXES.bucket },
  ];
}

/**
 * The boxes a screen shows. `chosen` is the household's pick, in its order
 * (null: not picked yet, so everything but the Chores list, which the
 * chore bucket covers, in the usual order). Boxes for lists that are gone
 * drop out. The Agenda has no Up next (its timeline already shows today).
 * There's always at least the daily list.
 */
export function panelBoxes(chosen: readonly string[] | null, lists: ListLike[], agenda: boolean): PanelBox[] {
  const choresList = lists.find((l) => l.is_chores)?.id;
  const all = allBoxes(lists);
  const picked = chosen
    ? [...new Set(chosen)].map((id) => all.find((b) => b.id === id)).filter((b): b is PanelBox => b !== undefined)
    : all.filter((b) => b.id !== choresList);
  const boxes = picked.filter((b) => !(agenda && b.id === "upnext"));
  return boxes.length ? boxes : [{ id: "today", name: FIXED_BOXES.today }];
}

/** The box before or after one, going round. */
export function stepBox(boxes: PanelBox[], current: string, by: 1 | -1): string {
  const at = Math.max(0, boxes.findIndex((b) => b.id === current));
  return boxes[(at + by + boxes.length) % boxes.length].id;
}

/**
 * Whether the Daily List is pulled out on Week and Month, per screen. The
 * drawer sets it in the browser ("1" or "0"); the page reads it so the
 * list is already out (or not) when the page arrives.
 */
export const DAILY_OPEN_COOKIE = "almanac-daily-open";

/**
 * A page address with the panel's box in it (?box=), or without it for the
 * Daily List, which is what every calendar page shows when you arrive.
 */
export function boxedHref(href: string, box: string): string {
  const [path, query = ""] = href.split("?");
  const params = new URLSearchParams(query);
  if (box === "today") params.delete("box");
  else params.set("box", box);
  const q = params.toString();
  return q ? `${path}?${q}` : path;
}
