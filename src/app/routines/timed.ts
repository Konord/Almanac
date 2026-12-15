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

/** One routine at one time on a day, with everyone doing it then. */
export type RoutineGroup = {
  key: string;
  template: TimedDayRoutine["template"];
  window: TimedDayRoutine["window"];
  /** Each person on it, with their copy (a Together routine's copies share one set of ticks). */
  people: { member: RoutineData["members"][number]; routine: TimedDayRoutine; ended: boolean }[];
};

/**
 * Everyone's routines on a date for the Routines view: the same routine at
 * the same time is one card with all its people on it, earliest first.
 */
export function routineGroups(data: RoutineData, date: LocalDate): RoutineGroup[] {
  const groups = new Map<string, RoutineGroup>();
  for (const member of data.members) {
    for (const routine of routinesAt(data, member.id, date)) {
      const key = `${routine.template.id}@${routine.window.startMin}`;
      const group = groups.get(key) ?? { key, template: routine.template, window: routine.window, people: [] };
      group.people.push({ member, routine, ended: data.ended.has(`${member.id}:${routine.template.id}`) });
      groups.set(key, group);
    }
  }
  return [...groups.values()].toSorted((a, b) => a.window.startMin - b.window.startMin || a.template.name.localeCompare(b.template.name));
}
