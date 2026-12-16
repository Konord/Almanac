import { Suspense } from "react";
import { AppFrame, LoadingOutline, firstParam } from "@/components/ui";
import { requireHousehold } from "@/lib/household";
import { noPresets, type ManagerDraft } from "@/lib/routine-manager";
import { DEFAULT_MINUTES } from "@/lib/routine-placement";
import { localDateOf } from "@/lib/time";
import { loadMealBasics, loadPresets } from "../meals/data";
import { loadRoutines, personDay } from "./data";
import { RoutineManager } from "./manager";

/**
 * The Routine Manager: every routine, laid out by kind of day or by person,
 * with an editor beside it. Ticking routines off happens on the calendar
 * (tap a routine block); this screen is for setting them up.
 *
 * `?open=<routine>&member=<person>` opens one routine in the editor, on
 * that person's kind of day today (Connor, 2026-12-16: tapping a routine's
 * name in the Daily List box or on the Agenda brings you here, like a
 * list's name opens its list).
 */
export default function RoutinesPage(props: PageProps<"/routines">) {
  return (
    <AppFrame section="routines">
      <Suspense fallback={<LoadingOutline />}>
        <Manager searchParams={props.searchParams} />
      </Suspense>
    </AppFrame>
  );
}

async function Manager({ searchParams }: { searchParams: PageProps<"/routines">["searchParams"] }) {
  const household = await requireHousehold();
  const params = await searchParams;
  const today = localDateOf(new Date(), household.settings.timeZone);
  const [data, basics, presets] = await Promise.all([loadRoutines(today), loadMealBasics(), loadPresets()]);
  // A routine to open (from a tap on the calendar), on that person's kind of day today.
  const openId = firstParam(params.open);
  const openMember = firstParam(params.member);
  const open = openId && data.templates.some((t) => t.id === openId) ? { id: openId, view: openMember ? (personDay(data, openMember, today).dayType?.name ?? null) : null } : null;

  const initial: ManagerDraft = {
    routines: data.templates.map((t) => ({
      id: t.id,
      name: t.name,
      usual_start: t.usual_start?.slice(0, 5) ?? defaultStart(t.kind),
      usual_minutes: t.usual_minutes ?? DEFAULT_MINUTES,
      habit_since: t.habit_since,
      visibility: t.visibility,
      is_template: t.is_template,
      together: t.together,
    })),
    steps: data.steps.map((s) => ({
      id: s.id,
      routine_id: s.template_id,
      text: s.text,
      icon: s.icon,
      habit_since: s.habit_since,
      daily_list: s.daily_list,
    })),
    uses: data.assignments.flatMap((a) =>
      a.day_type_id ? [{ id: a.id, routine_id: a.template_id, member_id: a.member_id, day_type_id: a.day_type_id }] : [],
    ),
    // Meal blocks (Lunch, Dinner) live here too (Connor, 2026-11-11).
    meals: basics.mealTimes.map((t) => {
      const days = noPresets();
      for (const p of presets.filter((x) => x.meal_time_id === t.id)) {
        days[p.weekday] = p.category_id ? `c:${p.category_id}` : null;
      }
      return { id: t.id, name: t.name, icon: t.icon, usual_time: t.usual_time, minutes: t.minutes, presets: days };
    }),
    mealUses: basics.mealTimeUses.map((u) => ({ id: u.id, meal_id: u.meal_time_id, member_id: u.member_id, day_type_id: u.day_type_id })),
  };

  return (
    <RoutineManager
      // A fresh start after each save, so the screen shows what was saved.
      key={`${hash(JSON.stringify(initial))}:${open?.id ?? ""}`}
      initial={initial}
      members={data.members.map((m) => ({ id: m.id, name: m.name, colour: m.colour, icon: m.icon }))}
      dayTypes={data.dayTypes}
      mealChoices={{
        kinds: basics.categories.filter((c) => c.active).map((c) => ({ id: c.id, name: c.name, icon: c.icon })),
      }}
      weekStartsOn={household.settings.weekStartsOn}
      today={today}
      locale={household.settings.locale}
      open={open}
    />
  );
}

function defaultStart(kind: string): string {
  return kind === "morning" ? "07:00" : kind === "night" ? "19:30" : "16:00";
}

/** A short fingerprint of the saved routines. */
function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return String(h >>> 0);
}
