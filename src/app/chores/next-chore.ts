import type { Household } from "@/lib/household";
import type { LocalDate } from "@/lib/time";
import { choreSchedule, type ChoreSchedule } from "./plan";

/** An occasional chore that could be brought forward to today. */
export type NextChore = { id: string; name: string; icon: string | null; date: LocalDate };

/** The one occasional chore Swap brings to today in place of another (see nextChores). */
export async function nextChoreForToday(household: Household, today: LocalDate, skip: string[] = []): Promise<NextChore | null> {
  return nextChores(await choreSchedule(household, today, household.settings.timeZone, false), skip, 1)[0] ?? null;
}

/**
 * The next few occasional chores that could come to today, best first:
 * the ones that fit today (one of today's chore days, or any day), each
 * group soonest first, then the rest. "+ Occasional chore" on the Daily
 * List offers these to pick from (Connor, 2027-01-02: "5 or 6").
 */
export function nextChores({ chores, plan }: Pick<ChoreSchedule, "chores" | "plan">, skip: string[], count: number): NextChore[] {
  const byId = new Map(chores.map((c) => [c.id, c]));
  const todayDays = new Set((plan.days[0]?.choreDays ?? []).map((d) => d.id));
  const onToday = new Set((plan.days[0]?.items ?? []).map((i) => i.id));
  const seen = new Set<string>();
  const later = plan.days.slice(1).flatMap((d) =>
    d.items.flatMap((item) => {
      if (item.kind !== "generated" || item.pinned || skip.includes(item.id) || onToday.has(item.id) || seen.has(item.id)) return [];
      const c = byId.get(item.id);
      if (!c || !c.active) return [];
      seen.add(c.id);
      return [{ id: c.id, name: c.name, icon: c.icon, date: d.date, days: c.chore_day_ids }];
    }),
  );
  const rank = (days: string[]) => (days.some((d) => todayDays.has(d)) ? 0 : days.length === 0 ? 1 : 2);
  return later
    .map((x, i) => ({ x, i }))
    .sort((a, b) => rank(a.x.days) - rank(b.x.days) || a.i - b.i)
    .slice(0, count)
    .map(({ x }) => ({ id: x.id, name: x.name, icon: x.icon, date: x.date }));
}
