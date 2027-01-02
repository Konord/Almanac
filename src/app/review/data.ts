import { createClient } from "@/lib/supabase/server";
import { choreDaysOn, type ChoreDay } from "@/lib/chore-days";
import { dayFor } from "@/lib/day-types";
import type { Household } from "@/lib/household";
import { EATING_MINUTES, plannerWeek, weekDates } from "@/lib/meals";
import { addDays, localTimeOf, zonedToUtc, type LocalDate } from "@/lib/time";
import { pairCounts, type PairCounts } from "@/lib/menu";
import { reviewDue, type DraftMeal, type ReviewDay, type ReviewDraft } from "@/lib/weekly-review";
import { loadCalendar, rangeOf, type CalendarData } from "../calendar/data";
import { eventsOnDay, isAllDayStyle } from "../calendar/views";
import { choreSchedule, loadChoreDayMoves, type PlanInput } from "../chores/plan";
import { loadChoreDays } from "../chores/data";
import { loadMealBasics, loadMeals } from "../meals/data";
import { ensurePresets } from "../meals/shared";
import { loadRoutines } from "../routines/data";

/** A day on the review screen: what the checks need, plus what it shows. */
export type ReviewColumn = ReviewDay & {
  /** "Mon 16" */
  label: string;
  /** Its plans, all-day ones first, in the colour of the first person in each (no times). */
  events: { id: string; title: string; icon: string | null; memberId: string | null }[];
};

/** A dish (recipe) the review's meals can use. */
export type ReviewDish = {
  id: string;
  name: string;
  icon: string | null;
  /** Main or Side (Connor, 2026-12-15): the picker shows mains; sides go on top. */
  role: "main" | "side";
  /** Its tags (Tacos, Meat & potatoes…): the picker's filters. */
  tags: string[];
  serves: number;
};

export type ReviewData = {
  week: LocalDate;
  columns: ReviewColumn[];
  members: { id: string; name: string; colour: string; icon: string | null }[];
  dayTypes: { id: string; member_id: string; name: string; icon: string | null }[];
  choreDays: ChoreDay[];
  /** The meal blocks (Lunch, Dinner), in order. A day shows the ones someone has that day. */
  mealTimes: { id: string; name: string; icon: string | null; usual_time: string }[];
  /** Which people's kinds of day have each meal block (from the Routine Manager). */
  mealTimeUses: { meal_time_id: string; member_id: string; day_type_id: string }[];
  /** The tags (Tacos…). Leftovers is the blank: no dishes, no cooking, no groceries. */
  categories: { id: string; name: string; icon: string | null; is_leftovers: boolean }[];
  dishes: ReviewDish[];
  /** How often each dish went on a plate with each main before (main id → dish id → times). */
  pairs: PairCounts;
  /** The week's meals as saved (the draft holds changes to them). */
  meals: DraftMeal[];
  hardChores: { id: string; name: string }[];
  /** The chore planner's input from today, so the chore view can plan again as things move. */
  chorePlan: PlanInput;
  /** Regular and occasional chores by id: name, picture and which. */
  choreNames: Record<string, { name: string; icon: string | null; kind: "preset" | "generated" }>;
  initial: ReviewDraft;
  /** What was being planned for the week and not finalized yet, if anything. */
  draft: ReviewDraft | null;
  reviewed: boolean;
};

/** The week the Planner looks at first: the one starting today on a planning day, else the next one. */
export function comingWeek(household: Household, today: LocalDate): LocalDate {
  return plannerWeek(today, household.settings.weeklyReview.weekday);
}

/** The review of a week, if it has been confirmed. */
async function loadWeekReview(week: LocalDate): Promise<{ dismissed: string[] } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("weekly_reviews").select("dismissed").eq("week_start", week).maybeSingle();
  if (error) throw error;
  return data;
}

/** The Planner's draft for a week, if one is kept. */
async function loadDraft(week: LocalDate): Promise<ReviewDraft | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("planner_drafts").select("draft").eq("week_start", week).maybeSingle();
  if (error) throw error;
  const d = data?.draft;
  return d && typeof d === "object" && !Array.isArray(d) ? (d as unknown as ReviewDraft) : null;
}

/** The dishes on each meal planned in the year before this date, for "often picked with". */
async function loadPlates(before: LocalDate) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("meals")
    .select("meal_dishes(position, recipe_id)")
    .lt("date", before)
    .gte("date", addDays(before, -400))
    .order("date", { ascending: false })
    .limit(600);
  if (error) throw error;
  return (data ?? []).map((m) =>
    (m.meal_dishes ?? [])
      .toSorted((a, b) => a.position - b.position)
      .flatMap((d) => (d.recipe_id ? [d.recipe_id] : [])),
  );
}

/** Whether to show the "Weekly review" reminder now. */
export async function reviewReminder(household: Household, today: LocalDate, now: Date): Promise<boolean> {
  const nextWeek = comingWeek(household, today);
  const base = { review: household.settings.weeklyReview, today, nowTime: localTimeOf(now, household.settings.timeZone), nextWeek };
  // Only ask the database when the time has come.
  if (!reviewDue({ ...base, reviewed: false })) return false;
  return !(await loadWeekReview(nextWeek));
}

/** What the "Add an event" card needs (the + beside a day's Plans). */
export type EventCardData = Pick<CalendarData, "members" | "templates" | "dayKinds">;

/** Everything the review screen shows for a week, and what its event card needs. */
export async function loadReview(household: Household, week: LocalDate, today: LocalDate): Promise<{ data: ReviewData; eventCard: EventCardData }> {
  const { timeZone, locale } = household.settings;
  const dates = weekDates(week);
  // Preset meals ("Tuesday is Tacos") fill the week the first time it's looked at, as on the planner.
  await ensurePresets(household.id, week, today);
  const { rangeStart, rangeEnd } = rangeOf(dates, timeZone);
  const [calendar, routines, choreDays, moves, basics, meals, schedule, review, plates, draft] = await Promise.all([
    loadCalendar(rangeStart, rangeEnd),
    loadRoutines(week),
    loadChoreDays(),
    loadChoreDayMoves(dates[0], dates[6]),
    loadMealBasics(),
    loadMeals(dates[0], dates[6]),
    choreSchedule(household, today, timeZone, false),
    loadWeekReview(week),
    loadPlates(addDays(week, 7)),
    loadDraft(week),
  ]);
  const plannerTimes = basics.mealTimes;
  const memberIds = routines.members.map((m) => m.id);

  const columns: ReviewColumn[] = dates.map((date) => {
    const noon = zonedToUtc(date, "12:00", timeZone);
    const items = eventsOnDay(calendar.items, date, timeZone).toSorted((a, b) => (a.starts_at < b.starts_at ? -1 : 1));
    const allDay = items.filter((e) => isAllDayStyle(e, timeZone));
    const timed = items.filter((e) => !isAllDayStyle(e, timeZone));
    const shown = [...allDay, ...timed].slice(0, 12);
    const dayMeals = plannerTimes.flatMap((t) =>
      meals
        .filter((m) => m.date === date && m.meal_time_id === t.id && m.status !== "skipped" && m.status !== "swapped")
        .map((m) => {
          const start = zonedToUtc(date, m.eat_at ?? t.usual_time, timeZone).getTime();
          const end = start + (t.minutes || EATING_MINUTES) * 60_000;
          const eaters = m.member_ids.length > 0 ? m.member_ids : memberIds;
          const out = (id: string) =>
            timed.some(
              (e) =>
                (e.member_ids.length === 0 || e.member_ids.includes(id)) &&
                new Date(e.starts_at).getTime() <= start &&
                new Date(e.ends_at).getTime() >= end,
            );
          return { meal: m, time: t, everyoneOut: eaters.length > 0 && eaters.every(out) };
        }),
    );
    return {
      date,
      name: new Intl.DateTimeFormat(locale, { timeZone, weekday: "long" }).format(noon),
      label: new Intl.DateTimeFormat(locale, { timeZone, weekday: "short", day: "numeric" }).format(noon),
      past: date < today,
      away: routines.breaks.some((b) => b.away && b.start_date <= date && date <= b.end_date),
      meals: dayMeals.map(({ meal, time, everyoneOut }) => ({ id: meal.id, mealTimeName: time.name, categoryId: meal.category_id, everyoneOut })),
      events: shown.map((e) => ({
        id: `${e.id}-${e.starts_at}`,
        title: e.title,
        icon: e.icon ?? null,
        memberId: e.member_ids.find((id) => memberIds.includes(id)) ?? null,
      })),
    };
  });

  const initial: ReviewDraft = {
    choreDays: Object.fromEntries(dates.map((d) => [d, choreDaysOn(choreDays, d, moves).filter((cd) => !cd.is_free).map((cd) => cd.id)])),
    dayTypes: Object.fromEntries(
      dates.map((d) => [
        d,
        Object.fromEntries(
          routines.members.flatMap((m) => {
            const type = dayFor(m, routines, d).dayType;
            return type ? [[m.id, type.id]] : [];
          }),
        ),
      ]),
    ),
    meals: {},
    dismissed: review?.dismissed ?? [],
    choreDelays: {},
  };

  const data: ReviewData = {
    week,
    columns,
    members: routines.members.map((m) => ({ id: m.id, name: m.name, colour: m.colour, icon: m.icon })),
    dayTypes: routines.dayTypes.map((t) => ({ id: t.id, member_id: t.member_id, name: t.name, icon: t.icon })),
    choreDays,
    mealTimes: plannerTimes.map((t) => ({ id: t.id, name: t.name, icon: t.icon, usual_time: t.usual_time })),
    mealTimeUses: basics.mealTimeUses.map((u) => ({ meal_time_id: u.meal_time_id, member_id: u.member_id, day_type_id: u.day_type_id })),
    categories: basics.categories.filter((c) => c.active).map((c) => ({ id: c.id, name: c.name, icon: c.icon, is_leftovers: c.is_leftovers })),
    dishes: basics.recipes.map((r) => ({
      id: r.id,
      name: r.name,
      icon: r.icon,
      role: r.role,
      tags: r.category_ids,
      serves: r.serves,
    })),
    pairs: pairCounts(plates),
    meals: meals
      .filter((m) => m.status !== "skipped" && m.status !== "swapped" && plannerTimes.some((t) => t.id === m.meal_time_id))
      .map((m) => ({
        id: m.id,
        date: m.date,
        mealTimeId: m.meal_time_id,
        categoryId: m.category_id,
        dishes: m.dishes.flatMap((d) => (d.recipe_id ? [{ recipeId: d.recipe_id, batches: d.batches }] : [])),
        memberIds: m.member_ids,
        ...(m.name ? { name: m.name } : {}),
      })),
    hardChores: schedule.chores.filter((c) => schedule.hard.has(c.id)).map((c) => ({ id: c.id, name: c.name })),
    chorePlan: schedule.input,
    choreNames: Object.fromEntries(schedule.chores.filter((c) => c.active).map((c) => [c.id, { name: c.name, icon: c.icon, kind: c.kind }])),
    initial,
    draft,
    reviewed: review !== null,
  };
  return { data, eventCard: { members: calendar.members, templates: calendar.templates, dayKinds: calendar.dayKinds } };
}
