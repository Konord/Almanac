import { routineWindow, type Minutes } from "@/lib/routine-placement";
import type { LocalDate } from "@/lib/time";
import { dayRoutinesFor, type DayRoutine, type RoutineData } from "./data";

/** A routine on a day, with when it happens. */
export type TimedDayRoutine = DayRoutine & { window: { startMin: Minutes; endMin: Minutes } };

/**
 * One person's routines on a date, at their set times, earliest first.
 * Routines are a reminder layer (Connor, 2026-12-15): they never move
 * for events or meals, and nothing moves for them.
 */
export function routinesAt(data: RoutineData, memberId: string, date: LocalDate): TimedDayRoutine[] {
  return dayRoutinesFor(data, memberId, date)
    .map((r) => {
      const { start, minutes } = routineWindow(r.template);
      return { ...r, window: { startMin: start, endMin: start + minutes } };
    })
    .toSorted((a, b) => a.window.startMin - b.window.startMin);
}
