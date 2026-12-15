import type { RoutineKind } from "./routines.ts";

/*
 * Routines are a reminder layer on top of the day (Connor, 2026-12-15):
 * each one happens at its set time, for as long as it takes, and that's
 * that. It never moves around events or meals, and it never moves them.
 * There are no anchors (after waking, before bed, after a meal) any more:
 * "after dinner" is just a set time like 6:30.
 *
 * placeRoutines below is what meals still use to float around events.
 */

/** Minutes since midnight. */
export type Minutes = number;

/** Where a routine goes when it has no time yet. */
export const KIND_DEFAULT_START: Record<RoutineKind, Minutes> = {
  morning: 7 * 60,
  daily: 16 * 60,
  night: 19 * 60 + 30,
};

export const DEFAULT_MINUTES = 30;

/** Nothing moves past midnight. */
export const DAY_END: Minutes = 24 * 60;

/** Things this close together count as one train. */
export const TRAIN_GAP: Minutes = 10;

export function toMinutes(time: string): Minutes {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export type TimedRoutine = {
  kind: RoutineKind;
  usual_start: string | null;
  usual_minutes: number | null;
};

/** When a routine happens on any day it's on: its set time, for as long as it takes (30 minutes if it doesn't say). */
export function routineWindow(routine: TimedRoutine): { start: Minutes; minutes: Minutes } {
  const start = routine.usual_start ? toMinutes(routine.usual_start) : KIND_DEFAULT_START[routine.kind];
  const minutes = Math.max(5, routine.usual_minutes ?? DEFAULT_MINUTES);
  return { start, minutes: Math.min(minutes, DAY_END - start) };
}

export type Direction = "later" | "both";
export type Busy = { startMin: Minutes; endMin: Minutes; title: string };
export type Wanted = {
  id: string;
  start: Minutes;
  minutes: Minutes;
  /** "later": only away from its anchor. "both": earlier or later. */
  direction?: Direction;
  /** How far it may move from its wanted start. */
  band?: Minutes;
};
export type Placement = {
  id: string;
  startMin: Minutes;
  endMin: Minutes;
  /** The event it moved around, or null when it's at its usual time. */
  movedFor: string | null;
  /** True when there was nowhere free, so it stays put on top of something. */
  clash: boolean;
};

/**
 * Places floating things (meals) for a day around busy times.
 * Results come back in the order given. Each placed routine becomes busy
 * time for the ones after it.
 */
export function placeRoutines(wanted: Wanted[], busy: Busy[], trainGap: Minutes = TRAIN_GAP): Placement[] {
  const taken: Busy[] = [...busy];
  const placed = new Map<string, Placement>();
  const order = wanted.map((w, i) => ({ w, i })).toSorted((a, b) => a.w.start - b.w.start || a.i - b.i);
  let prev: { wantEnd: Minutes; placed: Placement } | null = null;
  for (const { w } of order) {
    let want = w.start;
    let pushedBy: string | null = null;
    if (prev && prev.placed.endMin > want) {
      // Keep the gap to the routine before it when they travel together, and always keep the order.
      const gap = w.start - prev.wantEnd;
      want = prev.placed.endMin + (gap >= 0 && gap <= trainGap ? gap : 0);
      pushedBy = prev.placed.movedFor;
    }
    const spot = findSpot(w, want, pushedBy, taken);
    const p: Placement = { id: w.id, startMin: spot.start, endMin: spot.start + w.minutes, movedFor: spot.movedFor, clash: spot.clash };
    placed.set(w.id, p);
    taken.push({ startMin: p.startMin, endMin: p.endMin, title: "" });
    prev = { wantEnd: w.start + w.minutes, placed: p };
  }
  return wanted.map((w) => placed.get(w.id)!);
}

function firstClash(start: Minutes, minutes: Minutes, taken: Busy[]): Busy | undefined {
  return taken
    .filter((b) => b.startMin < start + minutes && b.endMin > start)
    .toSorted((a, b) => a.startMin - b.startMin)[0];
}

function findSpot(w: Wanted, want: Minutes, pushedBy: string | null, taken: Busy[]): { start: Minutes; movedFor: string | null; clash: boolean } {
  const band = w.band ?? DAY_END;
  const latest = Math.min(w.start + band, DAY_END - w.minutes);
  const reasonFor = (start: Minutes, blocker: Busy | undefined) =>
    start === w.start ? null : (blocker?.title || pushedBy || null);

  // Later first: wait until whatever is in the way is over.
  let start = want;
  let firstBlocker: Busy | undefined;
  for (let blocker = firstClash(start, w.minutes, taken); blocker; blocker = firstClash(start, w.minutes, taken)) {
    firstBlocker ??= blocker;
    start = blocker.endMin;
    if (start > latest) break;
  }
  if (start <= latest) return { start, movedFor: reasonFor(start, firstBlocker), clash: false };

  // A routine at a set time can also move earlier to finish before something.
  if (w.direction === "both") {
    const earliest = Math.max(0, w.start - band);
    let early = w.start;
    let blocker = firstClash(early, w.minutes, taken);
    const reason = blocker?.title || null;
    for (; blocker; blocker = firstClash(early, w.minutes, taken)) {
      early = blocker.startMin - w.minutes;
      if (early < earliest) break;
    }
    if (early >= earliest) return { start: early, movedFor: reason, clash: false };
  }

  // Nowhere free within reach: stay where it wanted to be, on top of the event.
  return { start: want <= latest ? want : w.start, movedFor: null, clash: true };
}
