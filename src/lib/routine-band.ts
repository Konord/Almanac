/*
 * Where a routine is at a minute of the day, for its card on the Agenda
 * (the band of 2026-12-23 became cards among the events on 2026-12-30).
 *
 * A routine has a firm start and a soft finish:
 *   - coming up: up to half an hour before it starts (greyed)
 *   - on: from its start until its "done by" time
 *   - running late: its time is over but someone hasn't finished; it stays
 *     on the band until that person's next routine starts (Connor's pick),
 *     or for the rest of the day when they have no other routine
 *   - done: everyone finished (shown while its time is still on)
 * Every step counts the same: there are no must-do steps (Connor, 2026-12-23).
 *
 * Kept free of other imports so `node --test` can run the tests.
 */

/** How long before its start a routine shows as coming up. */
export const COMING_UP_MINUTES = 30;

export type BandPerson = {
  memberId: string;
  /** Everything ticked, or the routine was ended early. */
  finished: boolean;
  /** Steps ticked and steps in all, for the ring. */
  done: number;
  total: number;
  /** When this person's next routine on the day starts, if they have one. */
  nextStartMin: number | null;
};

export type BandGroup<P extends BandPerson = BandPerson> = {
  key: string;
  startMin: number;
  endMin: number;
  people: P[];
};

export type PersonState = "waiting" | "coming" | "on" | "late" | "done" | "missed";

/** Where one person is with one routine at a minute of the day. */
export function personState(p: BandPerson, startMin: number, endMin: number, nowMin: number): PersonState {
  if (nowMin < startMin) return startMin - nowMin <= COMING_UP_MINUTES ? "coming" : "waiting";
  if (p.finished) return "done";
  if (nowMin < endMin) return "on";
  // Over time and not finished: late until their next routine starts.
  return p.nextStartMin === null || nowMin < p.nextStartMin ? "late" : "missed";
}

export type GroupState = "coming" | "on" | "late" | "done";

/** The state the band shows for a routine, or null when it isn't on the band. */
export function groupState(g: BandGroup, nowMin: number): GroupState | null {
  const states = g.people.map((p) => personState(p, g.startMin, g.endMin, nowMin));
  if (nowMin < g.startMin) return states.includes("coming") ? "coming" : null;
  if (nowMin < g.endMin) return states.every((s) => s === "done") ? "done" : "on";
  return states.includes("late") ? "late" : null;
}

/** The minutes at which the band changes by itself (to refresh the page then). */
export function bandChanges(groups: BandGroup[]): number[] {
  return [...new Set(groups.flatMap((g) => [g.startMin - COMING_UP_MINUTES, g.startMin, g.endMin, ...g.people.flatMap((p) => (p.nextStartMin === null ? [] : [p.nextStartMin]))]))]
    .filter((m) => m >= 0 && m < 24 * 60)
    .toSorted((a, b) => a - b);
}
