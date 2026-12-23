/*
 * The routine band on the Agenda (Connor, 2026-12-23): routines sit in a
 * slim band above the day's events instead of behind a Routines switch.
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
/** Full bands at most; other unfinished routines become small "2 left" pills. */
export const MAX_BANDS = 2;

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

export type BandLayout<G extends BandGroup> = {
  /** Routines drawn as full bands, earliest first. */
  bands: { group: G; state: GroupState }[];
  /** Earlier routines someone is still late on, as small pills. */
  pills: { group: G; left: number }[];
};

/**
 * What goes on the band now: what's on or coming up as full bands (at most
 * MAX_BANDS), and routines running late as pills beside them. With nothing
 * on or coming up, the latest late routine takes the full band.
 */
export function bandLayout<G extends BandGroup>(groups: G[], nowMin: number): BandLayout<G> {
  const shown = groups
    .map((group) => ({ group, state: groupState(group, nowMin) }))
    .filter((x): x is { group: G; state: GroupState } => x.state !== null)
    .toSorted((a, b) => a.group.startMin - b.group.startMin);
  const current = shown.filter((x) => x.state !== "late");
  const late = shown.filter((x) => x.state === "late");
  const bands = current.slice(0, MAX_BANDS);
  if (bands.length === 0 && late.length > 0) bands.push(late.pop()!);
  const left = (g: G) =>
    g.people
      .filter((p) => personState(p, g.startMin, g.endMin, nowMin) === "late")
      .reduce((n, p) => n + Math.max(0, p.total - p.done), 0);
  return { bands, pills: late.map((x) => ({ group: x.group, left: left(x.group) })) };
}

/** The minutes at which the band changes by itself (to refresh the page then). */
export function bandChanges(groups: BandGroup[]): number[] {
  return [...new Set(groups.flatMap((g) => [g.startMin - COMING_UP_MINUTES, g.startMin, g.endMin, ...g.people.flatMap((p) => (p.nextStartMin === null ? [] : [p.nextStartMin]))]))]
    .filter((m) => m >= 0 && m < 24 * 60)
    .toSorted((a, b) => a - b);
}
