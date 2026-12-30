/*
 * Routines and meals tucked behind events on the Agenda (Connor, 2026-12-30).
 *
 * Routines and meals are cards at their own times, like events. When an
 * event's time runs over one of them, the two share one slot: the event
 * sits on top, a little narrower, and the routine or meal shows past its
 * right edge as a slim notch. The eye button in the all-day row flips every
 * slot (routines and meals on top), tapping a notch flips just that slot,
 * and both flip back by themselves after five minutes. Where nothing
 * overlaps, the Agenda is the usual one card after another.
 *
 * Kept free of other imports so `node --test` can run the tests.
 */

/** How long a flip lasts before everything tucks back by itself. */
export const FLIP_BACK_MS = 5 * 60_000;

export type TuckItem = {
  key: string;
  /** "event": sits on top by default. "tuck": a routine or a meal, which hides behind. */
  layer: "event" | "tuck";
  startMin: number;
  /** For a moment with no length, the same as startMin. */
  endMin: number;
};

export type TuckSlot<T extends TuckItem> =
  | { kind: "one"; startMin: number; item: T }
  /** Events and the routines or meals they run over, in one slot. */
  | { kind: "stack"; key: string; startMin: number; events: T[]; tucks: T[] };

/** Whether two things share any time. A moment counts as its own minute. */
function overlaps(a: TuckItem, b: TuckItem): boolean {
  const aEnd = Math.max(a.endMin, a.startMin + 1);
  const bEnd = Math.max(b.endMin, b.startMin + 1);
  return a.startMin < bEnd && b.startMin < aEnd;
}

const byStart = (a: TuckItem, b: TuckItem) => a.startMin - b.startMin || a.endMin - b.endMin;

/**
 * The Agenda's slots in time order. An event and a routine or meal that
 * overlap share a slot, and so does anything joined to them through
 * another overlap of that kind. Two events overlapping each other don't
 * share a slot (they stay one after another, as before), and neither do
 * two routines.
 */
export function tuckSlots<T extends TuckItem>(items: T[]): TuckSlot<T>[] {
  const parent = items.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (items[i].layer !== items[j].layer && overlaps(items[i], items[j])) parent[find(i)] = find(j);
    }
  }
  const groups = new Map<number, T[]>();
  items.forEach((item, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), item]));
  const slots: TuckSlot<T>[] = [...groups.values()].map((group) => {
    const sorted = group.toSorted(byStart);
    if (group.length === 1) return { kind: "one", startMin: sorted[0].startMin, item: sorted[0] };
    const tucks = sorted.filter((x) => x.layer === "tuck");
    return {
      kind: "stack",
      // The routines and meals name the slot, so a flipped slot stays flipped as events come and go.
      key: tucks.map((x) => x.key).join("+"),
      startMin: sorted[0].startMin,
      events: sorted.filter((x) => x.layer === "event"),
      tucks,
    };
  });
  return slots.toSorted((a, b) => a.startMin - b.startMin);
}

/** Whether a slot shows its routines and meals on top: everything flipped, or just this slot (a second tap undoes it). */
export function tucksOnTop(slotKey: string, allFlipped: boolean, lifted: string | null): boolean {
  return allFlipped !== (lifted === slotKey);
}
