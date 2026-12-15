import { Suspense } from "react";
import { CaretLeft, CaretRight, Plus } from "@phosphor-icons/react/dist/ssr";
import { FloatingNotice } from "@/components/floating-notice";
import { AppFrame, HolidayColoursHere, IconLink, ScreenHeader, ActionLink, Segmented, firstParam, LoadingOutline } from "@/components/ui";
import { holidayHero } from "@/lib/holiday-theme";
import { specialLabel } from "@/lib/holidays";
import { RememberDisplay } from "@/components/remember-display";
import { WallRefresh } from "@/components/wall-refresh";
import { eventEmoji } from "@/lib/emoji";
import { requireHousehold } from "@/lib/household";
import { addDays, isLocalDate, localDateOf, zonedToUtc, type LocalDate } from "@/lib/time";
import { nowText, shortClockTime, untilText } from "@/lib/time-text";
import { loadCalendar, rangeOf } from "./calendar/data";
import type { CalendarItem } from "./calendar/types";
import { loadSpecialDays } from "./holidays/data";
import { loadRoutines } from "./routines/data";
import { loadMealBasics, loadMeals } from "./meals/data";
import { cookHref, placeTodayMeals } from "./meals/today";
import { TodayPanel } from "./today-panel/panel";
import { routineGroups } from "./routines/timed";
import { RoutineChecklist } from "./routines/routine-checklist";
import { QuickAddSheet, readAdding } from "./calendar/adding";
import { EditEventSheet, readEditing } from "./calendar/edit-event";
import { syncEventAndChoreHeadsUps } from "./heads-ups/sync";
import { choreSchedule } from "./chores/plan";
import { reviewReminder } from "./review/data";
import { eventsOnDay, isAllDayStyle, isPointEvent, minutesIntoDay } from "./calendar/views";
import { AgendaFit, NowLabel } from "./agenda/fit";
import { AllDayStrip, ComingUp, EventCard, MealCard, type AgendaEvent, type AgendaMeal, type AllDayChip, type ComingUpItem } from "./agenda/parts";
import { RoutineRow, type AgendaRoutineCard } from "./agenda/routine-cards";

/**
 * Today (the Agenda), in the Glance look (docs/glance/SPEC.md, "Finalized
 * agenda" to "FINAL update"):
 *
 *   - the header: the weekday (or a holiday's name and picture) with the
 *     date on its baseline, Today | Week | Month, and Add;
 *   - left, one white panel: the all-day strip, then today's events and
 *     meals as cards in time order, with the red Now line between what's
 *     finished (faded) and what's next, and "Coming up" when there's room;
 *   - right, 36rem: the dinner card above the Daily List (and the other
 *     boxes it flips to).
 *
 * Routines aren't among the events (Connor, 2026-12-15). The header's
 * Events | Routines switch (`?show=routines`) swaps the cards for the
 * day's routines, sized by length; tapping a person's chip on one opens
 * their checklist on the right, where the steps are ticked.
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
  // Events (the usual) or the day's routines (Connor, 2026-12-15).
  const routinesView = firstParam(params.show) === "routines";
  // This page's address, for coming back to it after a tap.
  const pageQuery = [isToday ? "" : `date=${day}`, routinesView ? "show=routines" : ""].filter(Boolean).join("&");
  const here = pageQuery ? `/?${pageQuery}` : "/";
  const withHere = (query: string) => (pageQuery ? `${here}&${query}` : `/?${query}`);
  /** Another day, or the other view, keeping the rest. */
  const agendaHref = (date: LocalDate, routines: boolean) => {
    const query = [date === today ? "" : `date=${date}`, routines ? "show=routines" : ""].filter(Boolean).join("&");
    return query ? `/?${query}` : "/";
  };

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
  const shownMembers = members;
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

  // Meals float around the day's plans. Routines don't: they sit at their set times.
  const memberIds = new Set(shownMembers.map((m) => m.id));
  const placedMeals = placeTodayMeals(
    todayMeals,
    mealBasics,
    timed.filter((e) => !isPointEvent(e)).map((e) => ({ startMin: startOf(e), endMin: endOf(e), title: e.title, memberIds: e.member_ids.filter((id) => memberIds.has(id)) })),
  );
  // Events and meals in time order; the next event still to start gets "IN 20 MIN".
  const nextEvent = timed
    .filter((e) => isToday && new Date(e.starts_at).getTime() > now.getTime())
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
  type Card =
    | { kind: "event"; startMin: number; past: boolean; event: AgendaEvent }
    | { kind: "meal"; startMin: number; past: boolean; meal: AgendaMeal };
  // The event happening now (the earliest-started one): the Now line crosses it instead of sitting between cards (Connor, 2026-12-15).
  const current = isToday
    ? timed
        .filter((e) => !isPointEvent(e) && new Date(e.starts_at).getTime() <= now.getTime() && new Date(e.ends_at).getTime() > now.getTime())
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0]
    : undefined;
  const cards: Card[] = [
    ...timed.map((e): Card => {
      const startMin = startOf(e);
      const point = isPointEvent(e);
      const past = isToday && (point ? startMin < nowMin : endOf(e) <= nowMin);
      const minutesAway = Math.ceil((new Date(e.starts_at).getTime() - now.getTime()) / 60_000);
      return {
        kind: "event",
        startMin,
        past,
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
          now: current && e.id === current.id ? { startsAt: e.starts_at, endsAt: e.ends_at, locale, timeZone } : null,
          soon: nextEvent && e.id === nextEvent.id ? { startsAt: e.starts_at, minutes: minutesAway > 0 && minutesAway <= 30 ? minutesAway : null } : null,
        },
      };
    }),
    // The day's meals at their eating time. Leftovers shows as a plain card with nothing to open (Connor, 2026-12-15).
    ...placedMeals
      .map((m): Card => {
        const past = isToday && (m.cooked || m.eatEnd <= nowMin);
        return {
          kind: "meal",
          startMin: m.eatStart,
          past,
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
  ].sort((a, b) => a.startMin - b.startMin);
  const finished = cards.filter((c) => c.past);
  const ahead = cards.filter((c) => !c.past);

  // --- The all-day strip --------------------------------------------------------
  // Just what's really on today (Connor, 2026-11-16): all-day events and
  // birthdays in the family's handwriting, and a holiday (printed) when
  // holiday themes are off. Kinds of day ("Weekday") and days off stay with
  // routines, not here. "Plan the week" still shows on the Planner's day.
  const chips: AllDayChip[] = [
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
  const drawCard = (c: Card) =>
    c.kind === "event" ? <EventCard key={c.event.key} event={c.event} /> : <MealCard key={c.meal.key} meal={c.meal} />;

  // --- The Routines view: the day's routines, sized by length -----------------
  const clock = (minutes: number) => shortClockTime(zonedToUtc(day, hhmm(minutes), timeZone), locale, timeZone);
  const routineCards: (AgendaRoutineCard & { startMin: number })[] = routinesView
    ? routineGroups(routineData, day).map((g) => {
        const { startMin, endMin } = g.window;
        const open = g.people.filter((p) => !p.ended);
        const finished = (p: (typeof g.people)[number]) => p.ended || p.routine.progress.complete;
        const chipOf = (p: (typeof g.people)[number]) => ({
          key: p.member.id,
          label: p.member.name,
          colours: [p.member.colour],
          href: withHere(`routine=${g.template.id}&member=${p.member.id}`),
          done: finished(p),
          count: `${p.routine.progress.done}/${p.routine.progress.total}`,
        });
        const first = g.people[0];
        const onNow = isToday && startMin <= nowMin && nowMin < endMin;
        return {
          key: g.key,
          startMin,
          title: g.template.name,
          emoji: first.routine.progress.next?.icon ?? first.routine.steps[0]?.icon ?? "✨",
          start: clock(startMin),
          until: untilText(zonedToUtc(day, hhmm(Math.min(endMin, 24 * 60 - 1)), timeZone), locale, timeZone),
          steps: first.routine.steps.map((x) => x.text).join(" · "),
          minutes: endMin - startMin,
          past: (isToday && endMin <= nowMin) || g.people.every(finished),
          together: g.template.together,
          colours: g.people.map((p) => p.member.colour),
          // A Together routine is one list: one chip with everyone's dots and the shared count.
          chips: g.template.together
            ? [{ ...chipOf(open[0] ?? first), key: "together", label: "Everyone", colours: g.people.map((p) => p.member.colour), done: g.people.every(finished) }]
            : g.people.map(chipOf),
          now: onNow
            ? { startsAt: zonedToUtc(day, hhmm(startMin), timeZone).toISOString(), endsAt: zonedToUtc(day, hhmm(Math.min(endMin, 24 * 60 - 1)), timeZone).toISOString(), locale, timeZone }
            : null,
        };
      })
    : [];
  // Routines that start together share a row.
  const routineRows: { startMin: number; past: boolean; cards: AgendaRoutineCard[] }[] = [];
  for (const card of routineCards) {
    const row = routineRows.at(-1);
    if (row && row.startMin === card.startMin) row.cards.push(card);
    else routineRows.push({ startMin: card.startMin, past: false, cards: [card] });
  }
  for (const row of routineRows) row.past = row.cards.every((c) => c.past);
  const routineNow = routineCards.some((c) => c.now);

  return (
    <>
      <RememberDisplay display="agenda" />
      {/* Everything here sits on white panels, so Christmas and Halloween colours are fine. */}
      <HolidayColoursHere />
      <WallRefresh timeZone={timeZone} />
      <ScreenHeader
        title={hero ? hero.title : weekday}
        sub={hero ? `${weekday}, ${monthDay}` : monthDay}
        hero={hero?.emoji}
        weather
        nav={
          isToday ? undefined : (
            <>
              <IconLink href={agendaHref(addDays(day, -1), routinesView)} label="The day before" icon={CaretLeft} />
              <IconLink href={agendaHref(addDays(day, 1), routinesView)} label="The day after" icon={CaretRight} />
            </>
          )
        }
        tabs={
          <div className="flex items-center gap-[0.6rem]">
            <Segmented
              label="Show"
              options={[
                { href: agendaHref(day, false), label: "Events", active: !routinesView },
                { href: agendaHref(day, true), label: "Routines", active: routinesView },
              ]}
            />
            <Segmented
              label="View"
              options={[
                { href: agendaHref(today, routinesView), label: "Agenda", active: isToday },
                { href: `/calendar?view=week${routinesView ? "&show=routines" : ""}`, label: "Week", active: false },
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
          {routinesView ? null : <AllDayStrip chips={chips} />}
          {/* The cards may scroll by touch when the day is full, with no scrollbar (Connor, 2026-12-15, like the Week hours). */}
          <section
            data-cards
            aria-label={routinesView ? "Today's routines" : "Today"}
            className="flex min-h-0 shrink-0 touch-pan-y flex-col gap-4 overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {routinesView ? (
              <>
                {routineRows.filter((r) => r.past).map((r) => <RoutineRow key={r.cards[0].key} cards={r.cards} />)}
                {isToday && !routineNow && routineRows.length > 0 ? <NowBetween locale={locale} timeZone={timeZone} now={now} /> : null}
                {routineRows.filter((r) => !r.past).map((r) => <RoutineRow key={r.cards[0].key} cards={r.cards} />)}
                {routineRows.length === 0 ? <p className="py-8 text-center text-[1.5rem] font-semibold text-ink-soft">No routines {isToday ? "today" : "this day"}.</p> : null}
              </>
            ) : (
              <>
                {finished.map(drawCard)}
                {isToday && !current ? <NowBetween locale={locale} timeZone={timeZone} now={now} /> : null}
                {ahead.map(drawCard)}
              </>
            )}
          </section>
          <button
            type="button"
            data-more
            hidden
            className="tabular flex min-h-[var(--touch-target)] w-full shrink-0 items-center justify-center text-[1.25rem] font-bold text-ink-soft"
          />
          {routinesView ? null : <ComingUp items={coming} />}
        </AgendaFit>

        <TodayPanel
          household={household}
          today={today}
          tab={panelTab}
          returnTo={here}
          date={day}
          day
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

/** The red Now line between what's finished and what's next. */
function NowBetween({ locale, timeZone, now }: { locale: string; timeZone: string; now: Date }) {
  return (
    <div className="tabular flex shrink-0 items-center gap-3 py-[0.1rem] text-[1.25rem] leading-[1.25] font-extrabold text-now">
      <NowLabel locale={locale} timeZone={timeZone} initial={nowText(locale, timeZone, now)} />
      <span aria-hidden className="h-[0.2rem] min-w-8 flex-1 rounded-full bg-now" />
    </div>
  );
}

/** "07:30" for minutes since midnight. */
function hhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
