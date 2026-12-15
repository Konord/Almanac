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

/**
 * Everyone's routines on a date, person by person. A Together routine is
 * one list, so it comes once (with the first person who has it).
 */
export function everyonesRoutines(data: RoutineData, date: LocalDate): { member: RoutineData["members"][number]; routine: TimedDayRoutine }[] {
  const seen = new Set<string>();
  return data.members.flatMap((member) =>
    routinesAt(data, member.id, date).flatMap((routine) => {
      if (routine.template.together) {
        if (seen.has(routine.template.id)) return [];
        seen.add(routine.template.id);
      }
      return [{ member, routine }];
    }),
  );
}
