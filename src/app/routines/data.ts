import { createClient } from "@/lib/supabase/server";
import { dayFor, eventDates, type Break, type DayTypeData, type EventDay, type WeekSettings } from "@/lib/day-types";
import { requireHousehold } from "@/lib/household";
import { expandEvents } from "@/lib/recurrence";
import { assignmentsForDay, isRoutineKind, routineProgress, type Progress, type RoutineKind } from "@/lib/routines";
import { addDays, zonedToUtc, type LocalDate } from "@/lib/time";

export type RoutineMember = {
  id: string;
  name: string;
  role: string;
  colour: string;
  icon: string | null;
  current_week_plan_id: string | null;
  week_plans_rotate: boolean;
  rotation_start: string | null;
};
export type RoutineTemplate = {
  id: string;
  name: string;
  kind: RoutineKind;
  audience: string;
  premade: boolean;
  visibility: string;
  usual_start: string | null;
  usual_minutes: number | null;
  /** When habit tracking was switched on; null when it's off. */
  habit_since: string | null;
  /** A starting point for new routines, never on anyone's day. */
  is_template: boolean;
  /** One checklist for everyone on it; a tick counts for all of them. */
  together: boolean;
};
export type RoutineStep = {
  id: string;
  template_id: string;
  text: string;
  icon: string | null;
  position: number;
  target_time: string | null;
  essential: boolean;
  /** When this step started being tracked as a habit on its own; null when it isn't. */
  habit_since: string | null;
  /** Also shows on the daily list in the Today panel. */
  daily_list: boolean;
};
export type RoutineAssignment = {
  id: string;
  template_id: string;
  member_id: string;
  day_type_id: string | null;
  on_date: string | null;
  active: boolean;
};

/** Who a Together routine's ticks belong to: the routine, not a person. */
export const TOGETHER = "together";

export type RoutineData = DayTypeData & {
  members: RoutineMember[];
  templates: RoutineTemplate[];
  steps: RoutineStep[];
  assignments: RoutineAssignment[];
  /** "memberId:stepId" for each step ticked on the date; "together:stepId" for a Together routine's ticks. */
  checked: Set<string>;
  /** "memberId:templateId" for each routine ended early on the date. A Together routine ended by anyone is ended for everyone. */
  ended: Set<string>;
};

/** Everything about routines, plus the ticks for one date. */
export async function loadRoutines(date: LocalDate): Promise<RoutineData> {
  const supabase = await createClient();
  const [members, templates, steps, assignments, checks, dayTypes, weekPlans, weekPlanDays, overrides, ends, breaks, eventDays] = await Promise.all([
    supabase
      .from("members")
      .select("id, name, role, colour, icon, current_week_plan_id, week_plans_rotate, rotation_start")
      .order("sort_order")
      .order("name"),
    supabase
      .from("routine_templates")
      .select("id, name, kind, audience, premade, visibility, usual_start, usual_minutes, habit_since, is_template, together")
      .order("sort_order")
      .order("name"),
    supabase
      .from("routine_steps")
      .select("id, template_id, text, icon, position, target_time, essential, habit_since, daily_list")
      .order("position"),
    supabase.from("routine_assignments").select("id, template_id, member_id, day_type_id, on_date, active").order("created_at"),
    supabase.from("routine_checks").select("member_id, step_id").eq("check_date", date),
    supabase.from("day_types").select("id, member_id, name, icon, wake_time, bed_time, sort_order, errands").order("sort_order").order("name"),
    supabase.from("week_plans").select("id, member_id, name, sort_order").order("sort_order").order("name"),
    supabase.from("week_plan_days").select("week_plan_id, weekday, day_type_id"),
    supabase.from("day_overrides").select("member_id, date, day_type_id, wake_time, bed_time").gte("date", addDays(date, -1)).lte("date", addDays(date, 7)),
    supabase.from("routine_ends").select("member_id, template_id").eq("end_date", date),
    loadBreaks(addDays(date, -1), addDays(date, 7)),
    loadEventDays(addDays(date, -1), addDays(date, 7)),
  ]);
  for (const r of [members, templates, steps, assignments, checks, dayTypes, weekPlans, weekPlanDays, overrides, ends]) if (r.error) throw r.error;

  return {
    members: members.data ?? [],
    templates: (templates.data ?? []).map((t) => ({
      ...t,
      kind: isRoutineKind(t.kind) ? t.kind : "daily",
    })),
    steps: steps.data ?? [],
    assignments: assignments.data ?? [],
    checked: new Set((checks.data ?? []).map((c) => `${c.member_id ?? TOGETHER}:${c.step_id}`)),
    ended: endedSet(ends.data ?? [], templates.data ?? [], members.data ?? []),
    dayTypes: dayTypes.data ?? [],
    weekPlans: weekPlans.data ?? [],
    weekPlanDays: weekPlanDays.data ?? [],
    overrides: overrides.data ?? [],
    breaks,
    eventDays,
  };
}

function endedSet(ends: { member_id: string; template_id: string }[], templates: { id: string; together: boolean }[], members: { id: string }[]): Set<string> {
  const together = new Set(templates.filter((t) => t.together).map((t) => t.id));
  return new Set(ends.flatMap((e) => (together.has(e.template_id) ? members.map((m) => `${m.id}:${e.template_id}`) : [`${e.member_id}:${e.template_id}`])));
}

/**
 * The ticks and early ends for every date from `from` to `to` (the Week's
 * Routines view), keyed by date like loadRoutines() keys one date.
 */
export async function loadRoutineTicks(
  from: LocalDate,
  to: LocalDate,
  templates: { id: string; together: boolean }[],
  members: { id: string }[],
): Promise<Map<LocalDate, { checked: Set<string>; ended: Set<string> }>> {
  const supabase = await createClient();
  const [checks, ends] = await Promise.all([
    supabase.from("routine_checks").select("member_id, step_id, check_date").gte("check_date", from).lte("check_date", to),
    supabase.from("routine_ends").select("member_id, template_id, end_date").gte("end_date", from).lte("end_date", to),
  ]);
  if (checks.error) throw checks.error;
  if (ends.error) throw ends.error;
  const byDate = new Map<LocalDate, { checked: Set<string>; ended: Set<string> }>();
  for (let d = from; d <= to; d = addDays(d, 1)) {
    byDate.set(d, {
      checked: new Set((checks.data ?? []).filter((c) => c.check_date === d).map((c) => `${c.member_id ?? TOGETHER}:${c.step_id}`)),
      ended: endedSet((ends.data ?? []).filter((e) => e.end_date === d), templates, members),
    });
  }
  return byDate;
}

/**
 * Who has which kind of day on each date from `from` to `to`, for screens
 * that need more than the week loadRoutines() covers (the chore planner).
 */
export async function loadDaysBetween(from: LocalDate, to: LocalDate): Promise<{ members: WeekSettings[]; data: DayTypeData }> {
  const supabase = await createClient();
  const [members, dayTypes, weekPlans, weekPlanDays, overrides, breaks, eventDays] = await Promise.all([
    supabase.from("members").select("id, current_week_plan_id, week_plans_rotate, rotation_start"),
    supabase.from("day_types").select("id, member_id, name, icon, wake_time, bed_time, sort_order, errands"),
    supabase.from("week_plans").select("id, member_id, name, sort_order"),
    supabase.from("week_plan_days").select("week_plan_id, weekday, day_type_id"),
    supabase.from("day_overrides").select("member_id, date, day_type_id, wake_time, bed_time").gte("date", from).lte("date", to),
    loadBreaks(from, to),
    loadEventDays(from, to),
  ]);
  for (const r of [members, dayTypes, weekPlans, weekPlanDays, overrides]) if (r.error) throw r.error;
  return {
    members: members.data ?? [],
    data: { dayTypes: dayTypes.data ?? [], weekPlans: weekPlans.data ?? [], weekPlanDays: weekPlanDays.data ?? [], overrides: overrides.data ?? [], breaks, eventDays },
  };
}

/** Events that make some of the dates from `from` to `to` a kind of day ("Office day"). */
export async function loadEventDays(from: LocalDate, to: LocalDate): Promise<EventDay[]> {
  const { settings } = await requireHousehold();
  const supabase = await createClient();
  const rangeStart = zonedToUtc(from, "00:00", settings.timeZone);
  const rangeEnd = zonedToUtc(addDays(to, 1), "00:00", settings.timeZone);
  const columns = "id, title, starts_at, ends_at, all_day, timezone, recurrence_rule, day_kind, event_members(member_id)";
  const [oneOffs, series] = await Promise.all([
    supabase
      .from("events")
      .select(columns)
      .not("day_kind", "is", null)
      .is("recurrence_rule", null)
      .lt("starts_at", rangeEnd.toISOString())
      .gte("ends_at", rangeStart.toISOString()),
    supabase.from("events").select(columns).not("day_kind", "is", null).not("recurrence_rule", "is", null).lt("starts_at", rangeEnd.toISOString()),
  ]);
  if (oneOffs.error) throw oneOffs.error;
  if (series.error) throw series.error;
  const seriesIds = series.data.map((e) => e.id);
  const exceptions =
    seriesIds.length === 0
      ? []
      : ((await supabase.from("event_exceptions").select("event_id, original_date, skipped, new_starts_at, new_ends_at").in("event_id", seriesIds)).data ?? []);
  return expandEvents([...oneOffs.data, ...series.data], exceptions, rangeStart, rangeEnd)
    .toSorted((a, b) => (a.starts_at < b.starts_at ? -1 : a.starts_at > b.starts_at ? 1 : 0))
    .map((e) => ({
      title: e.title,
      name: e.day_kind ?? "",
      member_ids: e.event_members.map((m) => m.member_id),
      dates: eventDates(e.starts_at, e.ends_at, e.all_day, settings.timeZone),
    }));
}

/** Breaks that touch the dates from `from` to `to`, with who's on each. */
export async function loadBreaks(from: LocalDate, to: LocalDate): Promise<Break[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("breaks")
    .select("id, name, icon, start_date, end_date, away, from_review, break_members (member_id, day_type_id, week_plan_id)")
    .lte("start_date", to)
    .gte("end_date", from)
    .order("start_date")
    .order("name");
  if (error) throw error;
  return (data ?? []).map(({ break_members, ...b }) => ({ ...b, people: break_members ?? [] }));
}

export type DayRoutine = {
  assignment: RoutineAssignment;
  template: RoutineTemplate;
  steps: RoutineStep[];
  progress: Progress<RoutineStep>;
  /** The steps ticked off on the date. */
  doneIds: Set<string>;
};

/** A person's day type on a date, with their wake-up and bedtime ("07:00"). */
export function personDay(data: RoutineData, memberId: string, date: LocalDate): ReturnType<typeof dayFor> {
  const member = data.members.find((m) => m.id === memberId);
  if (!member) return { dayType: null, wake: "07:00", bed: "21:30", switched: false, onBreak: null, fromEvent: null };
  return dayFor(member, data, date);
}

/** One person's routines on a date, in order, with their progress. */
export function dayRoutinesFor(data: RoutineData, memberId: string, date: LocalDate): DayRoutine[] {
  const templateById = new Map(data.templates.map((t) => [t.id, t]));
  const dayTypeId = personDay(data, memberId, date).dayType?.id ?? null;
  return assignmentsForDay(data.assignments, memberId, date, dayTypeId, (id) => templateById.get(id)?.kind).flatMap((assignment) => {
    const template = templateById.get(assignment.template_id);
    if (!template) return [];
    const steps = data.steps.filter((s) => s.template_id === template.id);
    // A Together routine has one set of ticks for everyone on it.
    const who = template.together ? TOGETHER : memberId;
    const done = new Set(steps.filter((s) => data.checked.has(`${who}:${s.id}`)).map((s) => s.id));
    return [{ assignment, template, steps, doneIds: done, progress: routineProgress(steps, done) }];
  });
}
