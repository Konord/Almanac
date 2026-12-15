import Link from "next/link";
import { Check } from "@phosphor-icons/react/dist/ssr";
import { Emoji } from "@/components/ui";
import { hand, soft, strong } from "@/lib/colours";
import { cardColours, cardHeight } from "./parts";
import { NowThrough } from "./now-through";

/*
 * The Agenda's Routines view (Connor, 2026-12-15): the day's routines as
 * cards sized by how long they last, like event cards. Routines that start
 * at the same time sit side by side. The red Now line cuts through the
 * routine that's on, with no time label, and moves down as it goes.
 */

export type AgendaRoutineCard = {
  key: string;
  title: string;
  emoji: string;
  /** "7 am" */
  start: string;
  /** "7:30" for "until 7:30" */
  until: string;
  /** The steps, "Get dressed · Breakfast · Brush teeth" */
  steps: string;
  minutes: number;
  past: boolean;
  /** One checklist for everyone on it. */
  together: boolean;
  colours: string[];
  /** A chip per person (one chip for a Together routine): tap to open the checklist. */
  chips: { key: string; label: string; colours: string[]; href: string; done: boolean; count: string }[];
  /** On now: the Now line crosses the card. */
  now: { startsAt: string; endsAt: string; locale: string; timeZone: string } | null;
};

/** Routines starting at the same time, in one row (data-card for the Agenda's fitting). */
export function RoutineRow({ cards }: { cards: AgendaRoutineCard[] }) {
  const past = cards.every((c) => c.past);
  return (
    <div data-card {...(past ? { "data-past": "" } : {})} className="flex shrink-0 gap-4">
      {cards.map((c) => (
        <RoutineTile key={c.key} card={c} squeezed={cards.length > 1} />
      ))}
    </div>
  );
}

function RoutineTile({ card, squeezed }: { card: AgendaRoutineCard; squeezed: boolean }) {
  const { tint, bar } = cardColours(card.colours);
  const background = card.together && card.colours.length > 1 ? `linear-gradient(90deg, ${card.colours.map((c) => soft(c)).join(", ")})` : tint;
  const ink = !card.together && card.colours.length === 1 ? hand(card.colours[0]) : undefined;
  const faded = card.past;
  return (
    <div
      className={`relative grid min-h-24 min-w-0 flex-1 basis-0 items-center rounded-[var(--radius-card)] py-[0.9rem] ${
        // Side by side: the time keeps one line, the chips stack, the rest shares less room.
        squeezed ? "grid-cols-[auto_2.75rem_minmax(0,1fr)_auto] gap-3 pr-4 pl-6" : "grid-cols-[8.5rem_3.5rem_minmax(0,1fr)_auto] gap-5 pr-5 pl-7"
      }`}
      style={{ background, minHeight: cardHeight(card.minutes) }}
    >
      {card.now ? <NowThrough {...card.now} label={false} /> : null}
      <span aria-hidden className={`absolute inset-y-0 left-0 w-2 rounded-l-[var(--radius-card)] ${faded ? "opacity-40" : ""}`} style={{ background: card.together ? "var(--color-ink)" : bar }} />
      <span className={`tabular whitespace-nowrap text-[1.75rem] leading-[1.05] ${faded ? "font-bold text-ink-muted" : "font-extrabold text-ink"}`}>
        {card.start}
        <span className={`block text-[1.125rem] font-semibold ${faded ? "text-ink-muted" : "text-ink-soft"}`}>until {card.until}</span>
      </span>
      <Emoji emoji={card.emoji} className={`${squeezed ? "size-11" : "size-13"} ${faded ? "opacity-65" : ""}`} />
      <span className="min-w-0">
        <span className={`line-clamp-2 font-hand text-[1.625rem] leading-[1.15] ${faded ? "text-ink-muted" : "text-ink"}`} style={faded ? undefined : { color: ink }}>
          {card.title}
        </span>
        {card.steps ? (
          <span className={`mt-[0.15rem] block truncate text-[1.125rem] font-semibold ${faded ? "text-ink-muted" : "text-ink-soft"}`}>
            {card.together ? "Together · " : ""}
            {card.steps}
          </span>
        ) : null}
      </span>
      <span className={squeezed ? "flex flex-col items-end gap-2" : "flex max-w-[14rem] flex-wrap justify-end gap-2"}>
        {card.chips.map((p) => (
          <Link
            key={p.key}
            href={p.href}
            scroll={false}
            aria-label={`${p.label}'s ${card.title}, ${p.done ? "done" : `${p.count} done`}: open the checklist`}
            className="tabular flex min-h-12 shrink-0 items-center gap-1.5 rounded-full bg-board px-4 text-[1.25rem] font-bold text-ink"
          >
            {p.done ? (
              <Check size="1.25rem" weight="bold" aria-hidden style={{ color: p.colours.length === 1 ? hand(p.colours[0]) : undefined }} />
            ) : (
              p.colours.map((c, i) => <span key={`${c}-${i}`} aria-hidden className="size-3 rounded-full" style={{ background: strong(c) }} />)
            )}
            {p.count}
          </Link>
        ))}
      </span>
    </div>
  );
}
