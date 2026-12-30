import { Suspense } from "react";
import { CaretLeft, CaretRight, Plus } from "@phosphor-icons/react/dist/ssr";
import { FloatingNotice } from "@/components/floating-notice";
import { AppFrame, HolidayColoursHere, IconLink, ScreenHeader, ActionLink, Segmented, firstParam, LoadingOutline } from "@/components/ui";
import { KIND_EMOJI } from "@/lib/routines";
import { holidayHero } from "@/lib/holiday-theme";
import { specialLabel } from "@/lib/holidays";
import { RememberDisplay } from "@/components/remember-display";
import { WallRefresh } from "@/components/wall-refresh";
import { eventEmoji } from "@/lib/emoji";
import { requireHousehold } from "@/lib/household";
import { addDays, isLocalDate, localDateOf, zonedToUtc, type LocalDate } from "@/lib/time";
import { shortClockTime, untilText } from "@/lib/time-text";
import { loadCalendar, rangeOf } from "./calendar/data";
import type { CalendarItem } from "./calendar/types";
import { loadSpecialDays } from "./holidays/data";
import { choiceStatus, loadHealthLogs, loadSick, loadTrackers } from "./habits/health-data";
import { nextDoseOf } from "@/lib/health";
import { loadRoutines } from "./routines/data";
import { loadMealBasics, loadMeals } from "./meals/data";
import { cookHref, placeTodayMeals } from "./meals/today";
import { TodayPanel } from "./today-panel/panel";
import { routineGroups, routinesAt } from "./routines/timed";
import { RoutineChecklist } from "./routines/routine-checklist";
import { QuickAddSheet, readAdding } from "./calendar/adding";
import { EditEventSheet, readEditing } from "./calendar/edit-event";
import { syncEventAndChoreHeadsUps } from "./heads-ups/sync";
import { choreSchedule } from "./chores/plan";
import { reviewReminder } from "./review/data";
import { eventsOnDay, isAllDayStyle, isPointEvent, minutesIntoDay } from "./calendar/views";
import { AgendaFit } from "./agenda/fit";
import { RefreshAt } from "./agenda/refresh-at";
import { AllDayStrip, ComingUp, EventCard, MealCard, type AgendaEvent, type AgendaMeal, type AllDayChip, type ComingUpItem } from "./agenda/parts";
import { RoutineCard, TuckEye, TuckStack, routineLook, type RoutineChip, type RoutineView, type Underneath } from "./agenda/routine-card";
import { FlipBack } from "./agenda/flip-back";
import { bandChanges, groupState, personState } from "@/lib/routine-band";
import { tuckSlots, tucksOnTop } from "@/lib/agenda-tuck";
import { cardColours, cardHeight } from "./agenda/parts";

/**
 * Today (the Agenda), in the Glance look (docs/glance/SPEC.md, "Finalized
 * agenda" to "FINAL update"):
 *
 *   - the header: the weekday (or a holiday's name and picture) with the
 *     date on its baseline, Today | Week | Month, and Add;
 *   - left, one white panel: the all-day strip, then today's events and
 *     meals as cards in time order, and "Coming up" when there's room.
 *     There's no Now line (Connor, 2026-12-15): once something's time is
 *     over it slips off the top and the next thing takes the top spot;
 *   - right, 36rem: the dinner card above the Daily List (and the other
 *     boxes it flips to).
 *
 * Routines are cards at their set times among the events, and meals at
 * their set times (Connor, 2026-12-30, replacing the routine band). Where
 * an event runs over a routine or a meal, the event sits on top and the
 * other shows as a slim notch past its right edge (src/lib/agenda-tuck.ts):
 * `?tuck=up` (the eye in the all-day row) brings every routine and meal to
 * the front, `?lift=<slot>` (a tapped notch) just one slot; both go back
 * by themselves after five minutes.
 *
 * `?date=2026-11-20` shows another day the same way (tapping a day on
 * Month opens it here): that day's events, kinds of day and routines, with
 * no Now line; arrows step a day at a time. The right-hand column is
 * always today's (tonight's dinner, today's Daily List).
 */
export default function Home(props: PageProps<"/">) {
  return (
    <AppFrame section="today">
      <Suspense fallback={<LoadingOutline />}>
        <Today searchParams={props.searchParams} />
      </Suspense>
    </AppFrame>
  );
}

/** How far ahead "Coming up" looks. */
const COMING_DAYS = 14;

async function Today({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const household = await requireHousehold();
  const params = await searchParams;
  const { locale, timeZone } = household.settings;
  const now = new Date();
  const today = localDateOf(now, timeZone);
  const dateParam = firstParam(params.date);
  // The day shown: today, or the one asked for.
  const day = dateParam && isLocalDate(dateParam) ? dateParam : today;
  const isToday = day === today;
  // On another day nothing is "finished" or "next": there's no Now there.
  const nowMin = isToday ? minutesIntoDay(now, timeZone) : -1;
  // This page's address, for coming back to it after a tap.
  const pageQuery = isToday ? "" : `date=${day}`;
  const here = pageQuery ? `/?${pageQuery}` : "/";
  const withHere = (query: string) => (pageQuery ? `${here}&${query}` : `/?${query}`);
  /** Another day. */
  const agendaHref = (date: LocalDate) => (date === today ? "/" : `/?date=${date}`);

  // Heads-ups due soon become to-dos before the lists are read.
  await syncEventAndChoreHeadsUps(household);
  // Today and the next two weeks (for Coming up).
  const { rangeStart } = rangeOf([day], timeZone);
  const rangeEnd = zonedToUtc(addDays(day, COMING_DAYS + 1), "00:00", timeZone);
  // The chore generator puts today's chores on the daily list before the tasks are read.
  await choreSchedule(household, today, timeZone);
  const [{ members, templates, dayKinds, items }, routineData, mealBasics, todayMeals, reviewNow] = await Promise.all([
    loadCalendar(rangeStart, rangeEnd),
    loadRoutines(day),
    loadMealBasics(),
    loadMeals(day, day),
    reviewReminder(household, today, now),
  ]);
  const todaySpecials = (await loadSpecialDays(day, day)).get(day) ?? [];
  // The person filter is left out for now (Connor, 2026-11-16): everyone's things show.
  const shown = items;
  const colourOf = new Map(members.map((m) => [m.id, m.colour]));
  const coloursOf = (ids: string[]) => ids.flatMap((id) => (colourOf.has(id) ? [colourOf.get(id)!] : []));

  // The header: "Sunday" with "November 15" on its baseline; on a holiday
  // (holiday themes on) the holiday's name and picture, the weekday moving into the date.
  const dayNoon = zonedToUtc(day, "12:00", timeZone);
  const weekday = new Intl.DateTimeFormat(locale, { timeZone, weekday: "long" }).format(dayNoon);
  const monthDay = new Intl.DateTimeFormat(locale, { timeZone, month: "long", day: "numeric", ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }) }).format(dayNoon);
  const hero = holidayHero(todaySpecials, household.settings.holidayThemes);

  const error = firstParam(params.error);
  const { pending, templateHref } = readAdding(params, household.settings, members, templates, "/");
  const addReturn = pageQuery;
  const openRoutine = firstParam(params.routine) ?? "";
  const openMember = firstParam(params.member) ?? "";
  const routineOpen = Boolean(openRoutine && openMember) && !pending;

  // Tapping an event opens its edit sheet right here, over the agenda (g-final-event.html).
  const editLink = (e: CalendarItem) => withHere(`edit=${e.series_id}${e.occurrence_date ? `&occ=${e.occurrence_date}` : ""}`);
  const editing = readEditing(params);
  const time = (iso: string) => shortClockTime(new Date(iso), locale, timeZone);

  // --- Today's things --------------------------------------------------------
  const todayItems = eventsOnDay(shown, day, timeZone);
  const allDay = todayItems.filter((e) => isAllDayStyle(e, timeZone));
  const timed = todayItems.filter((e) => !isAllDayStyle(e, timeZone));
  const startOf = (e: CalendarItem) => (localDateOf(new Date(e.starts_at), timeZone) < day ? 0 : minutesIntoDay(new Date(e.starts_at), timeZone));
  const endOf = (e: CalendarItem) => (localDateOf(new Date(e.ends_at), timeZone) > day ? 24 * 60 : minutesIntoDay(new Date(e.ends_at), timeZone));

  // Meals and routines sit at their set times; an event over one tucks it behind (Connor, 2026-12-30).
  const placedMeals = placeTodayMeals(todayMeals, mealBasics, []);
  // Events and meals in time order; the next event still to start gets "IN 20 MIN".
  const nextEvent = timed
    .filter((e) => isToday && new Date(e.starts_at).getTime() > now.getTime())
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
  // --- Routines: cards at their set times (Connor, 2026-12-30) ---------------
  const clock = (minutes: number) => shortClockTime(zonedToUtc(day, hhmm(minutes), timeZone), locale, timeZone);
  const bandGroups = routineGroups(routineData, day).map((g) => ({
    key: g.key,
    startMin: g.window.startMin,
    endMin: g.window.endMin,
    template: g.template,
    people: g.people.map((p) => ({
      memberId: p.member.id,
      member: p.member,
      finished: p.ended || p.routine.progress.complete,
      done: p.routine.progress.done,
      total: p.routine.progress.total,
      // Late lasts until this person's next routine starts (Connor, 2026-12-23).
      nextStartMin: routinesAt(routineData, p.member.id, day).find((r) => r.window.startMin > g.window.startMin)?.window.startMin ?? null,
    })),
  }));
  // While routines are flipped to the front, opening a checklist keeps them there.
  const allFlipped = firstParam(params.tuck) === "up";
  const lifted = firstParam(params.lift) ?? null;
  const flipQuery = [allFlipped ? "tuck=up" : "", lifted ? `lift=${encodeURIComponent(lifted)}` : ""].filter(Boolean).join("&");
  const checklistHref = (templateId: string, memberId: string) => withHere(`routine=${templateId}&member=${memberId}${flipQuery ? `&${flipQuery}` : ""}`);
  const routineCards = (): Card[] =>
    bandGroups.map((g) => {
      const chipOf = (p: (typeof g.people)[number]): RoutineChip => ({
        key: p.memberId,
        label: p.member.name,
        colours: [p.member.colour],
        href: checklistHref(g.template.id, p.memberId),
        done: p.done,
        total: p.total,
        state: personState(p, g.startMin, g.endMin, nowMin),
      });
      // A Together routine is one list: one chip with everyone's colours and the shared count.
      const first = g.people.find((p) => !p.finished) ?? g.people[0];
      const states = g.people.map((p) => personState(p, g.startMin, g.endMin, nowMin));
      return {
        kind: "routine",
        startMin: g.startMin,
        endMin: g.endMin,
        // Over once its time is up, unless someone is still running late on it.
        gone: isToday && nowMin >= g.endMin && !states.includes("late"),
        routine: {
          key: g.key,
          title: g.template.name,
          emoji: eventEmoji(null, g.template.name, KIND_EMOJI[g.template.kind]),
          state: isToday ? groupState(g, nowMin) : null,
          start: clock(g.startMin),
          until: untilText(zonedToUtc(day, hhmm(Math.min(g.endMin, 24 * 60 - 1)), timeZone), locale, timeZone),
          minutes: g.endMin - g.startMin,
          // One person: their colour, faded. Several (or Together): grey.
          colour: g.people.length === 1 && !g.template.together ? g.people[0].member.colour : null,
          editHref: `/routines?open=${g.template.id}&member=${g.people[0].memberId}`,
          chips: g.template.together
            ? [{ ...chipOf(first), key: "together", label: "Everyone", colours: g.people.map((p) => p.member.colour) }]
            : g.people.map(chipOf),
        },
      };
    });

  type Card =
    | { kind: "event"; startMin: number; endMin: number; colours: string[]; gone: boolean; event: AgendaEvent }
    | { kind: "meal"; startMin: number; endMin: number; gone: boolean; meal: AgendaMeal; colour: string | null }
    | { kind: "routine"; startMin: number; endMin: number; gone: boolean; routine: RoutineView };
  const cards: Card[] = [
    ...timed.map((e): Card => {
      const startMin = startOf(e);
      const point = isPointEvent(e);
      const past = isToday && (point ? startMin < nowMin : endOf(e) <= nowMin);
      const minutesAway = Math.ceil((new Date(e.starts_at).getTime() - now.getTime()) / 60_000);
      return {
        kind: "event",
        startMin,
        endMin: point ? startMin : endOf(e),
        colours: coloursOf(e.member_ids),
        gone: past,
        event: {
          key: e.id,
          title: e.title,
          emoji: eventEmoji(e.icon, e.title),
          start: time(e.starts_at),
          until: point ? null : untilText(new Date(e.ends_at), locale, timeZone),
          // Where it is (plain text from the event sheet), as a small line under the name.
          place: e.location,
          colours: coloursOf(e.member_ids),
          href: editLink(e),
          past,
          // Longer events get taller cards (Connor, 2026-12-15).
          minutes: point ? null : Math.max(0, endOf(e) - startMin),
          soon: nextEvent && e.id === nextEvent.id ? { startsAt: e.starts_at, minutes: minutesAway > 0 && minutesAway <= 30 ? minutesAway : null } : null,
        },
      };
    }),
    // The day's meals at their eating time. Leftovers shows as a plain card with nothing to open (Connor, 2026-12-15).
    ...placedMeals
      .map((m): Card => {
        const gone = isToday && m.eatEnd <= nowMin;
        const past = gone || (isToday && m.cooked);
        return {
          kind: "meal",
          startMin: m.eatStart,
          endMin: m.eatEnd,
          colour: m.cookId ? (colourOf.get(m.cookId) ?? null) : null,
          gone,
          meal: {
            key: `meal:${m.id}`,
            label: m.mealTimeName,
            title: m.name,
            emoji: m.icon,
            start: shortClockTime(zonedToUtc(day, hhmm(m.eatStart), timeZone), locale, timeZone),
            colour: m.cookId ? (colourOf.get(m.cookId) ?? null) : null,
            href: m.blank ? null : cookHref(m),
            past,
          },
        };
      }),
    ...routineCards(),
  ].sort((a, b) => a.startMin - b.startMin);
  // What's over has slipped off the top: only what's on or still to come shows.
  const ahead = cards.filter((c) => !c.gone);

  // --- The all-day strip --------------------------------------------------------
  // Just what's really on today (Connor, 2026-11-16): all-day events and
  // birthdays in the family's handwriting, and a holiday (printed) when
  // holiday themes are off. Kinds of day ("Weekday") and days off stay with
  // routines, not here. "Plan the week" still shows on the Planner's day.
  // Who's sick, one chip each, with the soonest "OK at" (Connor, 2026-12-23). Today only.
  const sickChips: AllDayChip[] = [];
  if (isToday) {
    const { trackers } = await loadTrackers();
    if (trackers.length > 0) {
      const logs = await loadHealthLogs(zonedToUtc(addDays(today, -2), "00:00", timeZone), new Date(now.getTime() + 60_000));
      const dayStart = zonedToUtc(today, "00:00", timeZone);
      for (const s of await loadSick(logs, now)) {
        const member = members.find((m) => m.id === s.memberId);
        if (!member) continue;
        const medicines = trackers
          .filter((t) => t.kind === "medicine" && t.member_ids.includes(member.id))
          .flatMap((t) => t.choices)
          .filter((c) => logs.some((l) => l.member_id === member.id && l.choice_id === c.id))
          .map((c) => ({ name: c.name, next: choiceStatus(c, member.id, logs, now, dayStart).next }));
        const next = nextDoseOf(medicines);
        sickChips.push({
          key: `sick:${member.id}`,
          label: next ? `${member.name} · ${next.name} at ${time(next.next!.toISOString())}` : `${member.name} · sick`,
          emoji: "🤒",
          printed: true,
          colours: coloursOf([member.id]),
          href: "/habits/health",
        });
      }
    }
  }
  const chips: AllDayChip[] = [
    ...sickChips,
    ...(reviewNow ? [{ key: "review", label: "Plan the week", emoji: "📋", printed: true, colours: [], href: "/review" }] : []),
    ...todaySpecials
      .filter((s) => s.kind === "holiday" && !(hero && s.name === hero.title))
      .map((s) => ({ key: s.key, label: specialLabel(s), emoji: s.icon, printed: true, colours: [], href: "/holidays" })),
    ...todaySpecials
      .filter((s) => s.kind === "birthday")
      .map((s) => ({ key: s.key, label: specialLabel(s), emoji: s.icon, printed: false, colours: [], href: "/holidays" })),
    ...allDay
      // An all-day event that only makes the day a kind of day isn't shown either.
      .filter((e) => !(e.day_kind && e.title.trim().toLowerCase() === e.day_kind.trim().toLowerCase()))
      .map((e) => ({ key: e.id, label: e.title, emoji: eventEmoji(e.icon, e.title), printed: false, colours: coloursOf(e.member_ids), href: editLink(e) })),
  ];

  // --- Coming up: the next few timed things after today ----------------------
  // Always one row of three at the bottom (Connor, 2026-11-26: the bigger
  // "quiet evening" version with up to nine is gone).
  const tomorrow = addDays(day, 1);
  const coming: ComingUpItem[] = shown
    .filter((e) => !isAllDayStyle(e, timeZone) && localDateOf(new Date(e.starts_at), timeZone) > day)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .slice(0, 3)
    .map((e) => {
      const isTomorrow = localDateOf(new Date(e.starts_at), timeZone) === tomorrow;
      return {
        key: e.id,
        title: e.title,
        emoji: eventEmoji(e.icon, e.title),
        when: `${new Intl.DateTimeFormat(locale, { timeZone, weekday: "short" }).format(new Date(e.starts_at))} · ${time(e.starts_at)}`,
        // Tapping opens that day's Agenda, not the event's edit sheet (Connor, 2026-11-26).
        href: `/?date=${localDateOf(new Date(e.starts_at), timeZone)}`,
        tomorrow: isTomorrow,
      };
    });

  // Add opens the quick-add card for the day, starting at the next half hour (9 am on another day).
  const nextSlot = isToday ? Math.min(Math.ceil((nowMin + 1) / 30) * 30, 23 * 60) : 9 * 60;
  const addHref = withHere(`add=${day}&start=${hhmm(nextSlot)}`);
  // Which box the right-hand card shows (each screen remembers the last one picked).
  const panelTab = firstParam(params.box);
  const cardKey = (c: Card) => (c.kind === "event" ? c.event.key : c.kind === "meal" ? c.meal.key : c.routine.key);
  const drawCard = (c: Card, nested = false) =>
    c.kind === "event" ? (
      <EventCard key={c.event.key} event={c.event} nested={nested} />
    ) : c.kind === "meal" ? (
      <MealCard key={c.meal.key} meal={c.meal} nested={nested} />
    ) : (
      <RoutineCard key={c.routine.key} routine={c.routine} nested={nested} />
    );
  // What shows of a card underneath: its colour, nothing else.
  const underneath = (c: Card): Underneath =>
    c.kind === "event"
      ? { key: c.event.key, label: c.event.title, tint: cardColours(c.colours).tint }
      : c.kind === "meal"
        ? { key: c.meal.key, label: c.meal.label, tint: "var(--color-meal)" }
        : { key: c.routine.key, label: c.routine.title, tint: routineLook(c.routine.colour).tint };
  // Events over routines and meals share a slot; the rest are one card after another.
  const slots = tuckSlots(ahead.map((c) => ({ key: cardKey(c), layer: c.kind === "event" ? ("event" as const) : ("tuck" as const), startMin: c.startMin, endMin: c.endMin, card: c })));
  const hasStacks = slots.some((s) => s.kind === "stack");
  /** The page with routines flipped to the front everywhere, in one slot, or nowhere. */
  const flipHref = (all: boolean, lift: string | null) => {
    const q = [all ? "tuck=up" : "", lift ? `lift=${encodeURIComponent(lift)}` : ""].filter(Boolean).join("&");
    return q ? withHere(q) : here;
  };
  const drawSlot = (slot: (typeof slots)[number]) => {
    if (slot.kind === "one") return drawCard(slot.item.card);
    const onTop = tucksOnTop(slot.key, allFlipped, lifted);
    const front = (onTop ? slot.tucks : slot.events).map((x) => x.card);
    const under = (onTop ? slot.events : slot.tucks).map((x) => x.card);
    // A layer's height: its cards (as tall as their length, a meal 4.25rem) and the 1rem gaps between them.
    const layerRem = (cs: Card[]) => cs.reduce((n, c) => n + (c.kind === "meal" ? 4.25 : parseFloat(cardHeight(c.kind === "event" ? c.event.minutes : c.routine.minutes) ?? "6")), 0) + (cs.length - 1);
    return (
      <TuckStack
        key={`slot:${slot.key}`}
        minHeight={`${Math.max(layerRem(front), layerRem(under))}rem`}
        front={front.map((c) => drawCard(c, true))}
        under={under.map(underneath)}
        // Tapping the notch flips this slot (or flips it back if it was the one lifted).
        flipHref={flipHref(allFlipped, lifted === slot.key ? null : slot.key)}
        past={front.every((c) => c.kind === "meal" && c.meal.past)}
      />
    );
  };

  // When the next thing ends, the page asks again so it slips off the top.
  const endsAhead = isToday
    ? [
        ...timed.filter((e) => !isPointEvent(e)).map((e) => e.ends_at),
        ...timed.filter((e) => isPointEvent(e)).map((e) => new Date(new Date(e.starts_at).getTime() + 60_000).toISOString()),
        ...placedMeals.map((m) => zonedToUtc(day, hhmm(Math.min(m.eatEnd, 24 * 60 - 1)), timeZone).toISOString()),
        // The routine band changes as routines come up, start, end and go stale; the Daily List opens and closes them too.
        ...bandChanges(bandGroups).map((m) => zonedToUtc(day, hhmm(m), timeZone).toISOString()),
      ].filter((iso) => new Date(iso).getTime() > now.getTime())
    : [];

  return (
    <>
      <RememberDisplay display="agenda" />
      {/* Everything here sits on white panels, so Christmas and Halloween colours are fine. */}
      <HolidayColoursHere />
      <WallRefresh timeZone={timeZone} />
      <RefreshAt times={endsAhead} />
      {allFlipped || lifted ? <FlipBack flipKey={flipQuery} href={here} /> : null}
      <ScreenHeader
        title={hero ? hero.title : weekday}
        sub={monthDay}
        // A holiday's name is long, so the weekday and date stack beside it instead of being cut off.
        subLines={hero ? [weekday, monthDay] : undefined}
        hero={hero?.emoji}
        weather
        nav={
          isToday ? undefined : (
            <>
              <IconLink href={agendaHref(addDays(day, -1))} label="The day before" icon={CaretLeft} />
              <IconLink href={agendaHref(addDays(day, 1))} label="The day after" icon={CaretRight} />
            </>
          )
        }
        tabs={
          <div className="flex items-center gap-[0.6rem]">
            <Segmented
              label="View"
              options={[
                { href: agendaHref(today), label: "Agenda", active: isToday },
                { href: "/calendar?view=week", label: "Week", active: false },
                { href: "/calendar?view=month", label: "Month", active: false },
              ]}
            />
          </div>
        }
        action={
          <ActionLink href={addHref} scroll={false} icon={Plus} label="Add an event">
            Add
          </ActionLink>
        }
      />

      {/* Errors float over the screen; adds and ticks show no message, the row itself is the sign (Connor, 2026-12-15). */}
      {error ? <FloatingNotice key={error} tone="error">{error}</FloatingNotice> : null}

      <div className="grid gap-5 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_36rem]">
        <AgendaFit className="flex min-h-[30rem] min-w-0 flex-col gap-4 overflow-hidden rounded-[var(--radius-card)] bg-board px-[1.4rem] py-5 shadow-raised lg:min-h-0">
          <AllDayStrip chips={chips} end={hasStacks ? <TuckEye href={flipHref(!allFlipped, null)} on={allFlipped} /> : undefined} />
          {/* The cards may scroll by touch when the day is full, with no scrollbar (Connor, 2026-12-15, like the Week hours). */}
          <section
            data-cards
            aria-label="Today"
            className="flex min-h-0 shrink-0 touch-pan-y flex-col gap-4 overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {slots.map(drawSlot)}
          </section>
          <button
            type="button"
            data-more
            hidden
            className="tabular flex min-h-[var(--touch-target)] w-full shrink-0 items-center justify-center text-[1.25rem] font-bold text-ink-soft"
          />
          <ComingUp items={coming} />
        </AgendaFit>

        <TodayPanel
          household={household}
          today={today}
          tab={panelTab}
          returnTo={here}
          date={day}
          day
          autoRoutine={
            isToday && !routineOpen && !pending
              ? {
                  at: Number(firstParam(params.rnow) ?? 0) || 0,
                  page: Number(firstParam(params.rpage) ?? 0) || 0,
                  href: (at, p) => withHere(`rnow=${at}${p ? `&rpage=${p}` : ""}`),
                }
              : undefined
          }
          routine={
            routineOpen ? (
              <RoutineChecklist
                data={routineData}
                memberId={openMember}
                templateId={openRoutine}
                date={day}
                today={today}
                page={Number(firstParam(params.rpage) ?? 0) || 0}
                closeHref={here}
                hereHref={(p) => withHere(`routine=${openRoutine}&member=${openMember}${p ? `&rpage=${p}` : ""}`)}
              />
            ) : undefined
          }
        />
      </div>

      {editing && !pending ? (
        <EditEventSheet editing={editing} household={household} members={members} dayKinds={dayKinds} here={here} returnTo={addReturn} returnPath="/" />
      ) : null}

      {pending ? (
        <QuickAddSheet pending={pending} members={members} dayKinds={dayKinds} templates={templates} templateHref={templateHref} closeHref={here} returnTo={addReturn} returnPath="/" />
      ) : null}
    </>
  );
}

/** "07:30" for minutes since midnight. */
function hhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
