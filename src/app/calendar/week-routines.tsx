import Link from "next/link";
import { Emoji } from "@/components/ui";
import { hand, soft, strong } from "@/lib/colours";
import { layoutDay } from "@/lib/calendar-layout";
import { minutesText } from "@/lib/time-text";
import { zonedToUtc, type LocalDate } from "@/lib/time";
import type { Household } from "@/lib/household";
import { cardColours } from "../agenda/parts";
import type { RoutineData } from "../routines/data";
import { routineGroups, type RoutineGroup } from "../routines/timed";
import { minutesIntoDay } from "./views";
import { NowMark } from "./week-routines-now";

/*
 * Week, Routines view (Connor, 2026-12-15, mockup c-week-routines): the
 * week's routines in day columns, at their set times. Only the hours that
 * have routines are drawn; the empty hours between them fold into a thin
 * hatched gap, so the whole week fits with nothing to scroll. A Together
 * routine is one block with everyone's colours. Today's red Now line sits
 * in today's column. Tapping a block opens today's checklist, or that
 * day's Agenda (Routines) for another day.
 */

/** A routine block on a day. */
type Block = { group: RoutineGroup; past: boolean; done: boolean };

/** Hours with no routines shorter than this stay drawn (folding one hour saves little). */
const FOLD_AFTER = 60;

export function WeekRoutinesView({
  household,
  days,
  today,
  dataFor,
  checklistHref,
  dropWhenOpen = [],
}: {
  household: Household;
  days: LocalDate[];
  today: LocalDate;
  /** The routines and that day's ticks, for each day. */
  dataFor: (day: LocalDate) => RoutineData;
  /** Today's checklist for one person, in the Daily List. */
  checklistHref: (templateId: string, memberId: string) => string;
  /** The days that fold away while the Daily List is out. */
  dropWhenOpen?: LocalDate[];
}) {
  const { timeZone, locale } = household.settings;
  const noon = (day: LocalDate) => zonedToUtc(day, "12:00", timeZone);
  const fmt = (day: LocalDate, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone, ...o }).format(noon(day));
  const nowMin = minutesIntoDay(new Date(), timeZone);

  const columns = days.map((day) => {
    const data = dataFor(day);
    const isToday = day === today;
    const pastDay = day < today;
    const blocks: Block[] = routineGroups(data, day).map((group) => {
      const done = group.people.every((p) => p.ended || p.routine.progress.complete);
      return { group, done, past: pastDay || (isToday && group.window.endMin <= nowMin) };
    });
    return { day, isToday, pastDay, blocks };
  });

  // The hours with routines in them, whole hours, joined when close together.
  const spans = columns
    .flatMap((c) => c.blocks.map((b) => [Math.floor(b.group.window.startMin / 60) * 60, Math.min(24 * 60, Math.ceil(b.group.window.endMin / 60) * 60)] as const))
    .toSorted((a, b) => a[0] - b[0]);
  const segments: [number, number][] = [];
  for (const [start, end] of spans) {
    const last = segments.at(-1);
    if (last && start - last[1] <= FOLD_AFTER) last[1] = Math.max(last[1], end);
    else segments.push([start, Math.max(end, start + 60)]);
  }

  const colVars = {
    "--cols-closed": days.map(() => "minmax(0, 1fr)").join(" "),
    "--cols-open": days.map((d) => (dropWhenOpen.includes(d) ? "minmax(0, 0fr)" : "minmax(0, 1fr)")).join(" "),
  } as React.CSSProperties;
  const drops = (day: LocalDate) => (dropWhenOpen.includes(day) ? "week-drop" : "");
  const wash = (c: { isToday: boolean; pastDay: boolean }) =>
    c.isToday
      ? "color-mix(in srgb, var(--color-now) 1.5%, var(--color-board))"
      : c.pastDay
        ? "color-mix(in srgb, var(--color-rail) 60%, var(--color-board))"
        : "var(--color-board)";
  const border = (i: number) => (i < columns.length - 1 ? "border-r border-frame" : "");
  const hasToday = days.includes(today);
  const agendaOf = (day: LocalDate) => (day === today ? "/?show=routines" : `/?date=${day}&show=routines`);

  return (
    <div className="flex min-h-[40rem] flex-col overflow-hidden lg:min-h-0 lg:flex-1" style={colVars}>
      {/* Day tops: weekday and date, like the Events week. Tapping one opens that day's routines on the Agenda. */}
      <div className="week-cols grid shrink-0 border-b-2 border-frame">
        {columns.map((c, i) => (
          <Link
            key={c.day}
            href={agendaOf(c.day)}
            aria-label={`Open ${fmt(c.day, { weekday: "long" })}'s routines, ${fmt(c.day, { month: "long", day: "numeric" })}`}
            className={`flex h-[3.6rem] min-w-0 items-center gap-[0.55rem] px-[0.7rem] ${border(i)} ${drops(c.day)}`}
            style={{ background: wash(c) }}
          >
            <span className="text-[1.15rem] leading-none font-bold tracking-[0.08em] text-ink-muted uppercase">{fmt(c.day, { weekday: "short" })}</span>
            <span
              className={`tabular inline-flex shrink-0 items-center justify-center text-[1.9rem] leading-none font-extrabold tracking-[-0.03em] ${
                c.isToday ? "size-[2.6rem] rounded-full bg-now-on-tint text-board" : c.pastDay ? "text-ink-muted" : "text-ink"
              }`}
            >
              {Number(c.day.slice(8))}
            </span>
          </Link>
        ))}
      </div>

      {segments.length === 0 ? (
        <p className="grid flex-1 place-items-center text-[1.5rem] font-semibold text-ink-soft">No routines this week.</p>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {segments.map(([from, to], s) => (
            <div key={from} className="contents">
              {s > 0 ? (
                // The folded hours: a thin hatched gap with what's left out.
                <div
                  className="relative flex h-[2.6rem] shrink-0 items-center justify-center border-y border-frame text-[1.125rem] font-bold text-ink-muted"
                  style={{ background: "repeating-linear-gradient(135deg, var(--color-rail) 0 0.5rem, var(--color-board) 0.5rem 1rem)" }}
                >
                  <span className="tabular rounded-full bg-board px-3">
                    No routines {minutesText(segments[s - 1][1], locale)} to {minutesText(from, locale)}
                  </span>
                  {hasToday && nowMin >= segments[s - 1][1] && nowMin < from ? (
                    <div aria-hidden className="week-cols pointer-events-none absolute inset-0 grid">
                      {columns.map((c) => (
                        <div key={c.day} className={`relative ${drops(c.day)}`}>
                          {c.isToday ? <span className="absolute inset-x-0 top-1/2 h-[0.2rem] -translate-y-1/2 bg-now" /> : null}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
              <Segment from={from} to={to} columns={columns} drops={drops} wash={wash} border={border} locale={locale} timeZone={timeZone} checklistHref={checklistHref} agendaOf={agendaOf} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Segment({
  from,
  to,
  columns,
  drops,
  wash,
  border,
  locale,
  timeZone,
  checklistHref,
  agendaOf,
}: {
  from: number;
  to: number;
  columns: { day: LocalDate; isToday: boolean; pastDay: boolean; blocks: Block[] }[];
  drops: (day: LocalDate) => string;
  wash: (c: { isToday: boolean; pastDay: boolean }) => string;
  border: (i: number) => string;
  locale: string;
  timeZone: string;
  checklistHref: (templateId: string, memberId: string) => string;
  agendaOf: (day: LocalDate) => string;
}) {
  const length = to - from;
  const at = (minutes: number) => `${((minutes - from) / length) * 100}%`;
  const hours = Array.from({ length: Math.floor(length / 60) }, (_, i) => from + i * 60);
  return (
    // As tall as its hours, against the other stretches of the week.
    <div className="week-cols relative grid min-h-0" style={{ flex: `${length} 1 0` }}>
      {columns.map((c, i) => {
        const inside = c.blocks.filter((b) => b.group.window.startMin >= from && b.group.window.startMin < to);
        const placed = layoutDay(inside.map((b) => ({ id: b.group.key, startMin: b.group.window.startMin, endMin: b.group.window.endMin })));
        const byKey = new Map(inside.map((b) => [b.group.key, b]));
        return (
          <div key={c.day} className={`relative min-w-0 ${border(i)} ${drops(c.day)}`} style={{ background: wash(c) }}>
            {placed.map((p) => {
              const block = byKey.get(p.id)!;
              const end = Math.min(to, Math.max(p.endMin, p.startMin + 15));
              return (
                <div
                  key={p.id}
                  className={`absolute z-[1] flex py-[0.12rem] ${block.past || block.done ? "opacity-55" : ""}`}
                  style={{
                    top: at(p.startMin),
                    height: `calc(${((end - p.startMin) / length) * 100}%)`,
                    left: `calc(${(p.lane / p.lanes) * 100}% + 0.3rem)`,
                    width: `calc(${100 / p.lanes}% - 0.6rem)`,
                  }}
                >
                  <RoutineBlock block={block} href={c.isToday ? checklistHref(block.group.template.id, block.group.people[0].member.id) : agendaOf(c.day)} />
                </div>
              );
            })}
            {c.isToday ? <NowMark from={from} to={to} timeZone={timeZone} /> : null}
          </div>
        );
      })}
      {/* The hour lines and times, under the blocks; times in the first day showing only. */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {hours.map((h) => (
          <div key={h} className="absolute inset-x-0 border-t border-grid" style={{ top: at(h) }}>
            <span className="tabular absolute top-[0.15rem] left-[0.55rem] text-[1.125rem] leading-none font-semibold text-ink-muted">{minutesText(h, locale)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** One routine on the week: picture, name, and a dot per person (filled once they're done). */
function RoutineBlock({ block, href }: { block: Block; href: string }) {
  const { group } = block;
  const colours = group.people.map((p) => p.member.colour);
  const { tint, bar } = cardColours(colours);
  const together = group.template.together;
  const background = together && colours.length > 1 ? `linear-gradient(90deg, ${colours.map((c) => soft(c)).join(", ")})` : tint;
  const ink = !together && colours.length === 1 ? hand(colours[0]) : "var(--color-ink)";
  const first = group.people[0].routine;
  const emoji = first.progress.next?.icon ?? first.steps[0]?.icon ?? "✨";
  return (
    <Link
      href={href}
      scroll={false}
      aria-label={`${group.template.name}: open the checklist`}
      className="relative flex size-full min-w-0 flex-col gap-[0.2rem] overflow-hidden rounded-[var(--radius)] py-[0.3rem] pr-[0.4rem] pl-[0.75rem]"
      style={{ background }}
    >
      <span aria-hidden className="absolute inset-y-0 left-0 w-[0.35rem]" style={{ background: together ? "var(--color-ink)" : bar }} />
      <span className="flex min-w-0 items-center gap-[0.35rem]">
        <Emoji emoji={emoji} className="size-[1.6rem] shrink-0" />
        <span className="min-w-0 truncate font-hand text-[1.25rem] leading-[1.15] font-bold" style={{ color: ink }}>
          {group.template.name}
        </span>
      </span>
      <span className="flex flex-wrap gap-[0.25rem]">
        {group.people.map((p) => {
          const finished = p.ended || p.routine.progress.complete;
          return (
            <span
              key={p.member.id}
              aria-hidden
              className="size-[0.8rem] rounded-full border-[0.15rem]"
              style={{ borderColor: strong(p.member.colour), background: finished ? strong(p.member.colour) : "transparent" }}
            />
          );
        })}
      </span>
    </Link>
  );
}
