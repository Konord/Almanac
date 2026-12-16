import Link from "next/link";
import { Check } from "@phosphor-icons/react/dist/ssr";
import { Emoji } from "@/components/ui";
import { hand, soft, strong } from "@/lib/colours";
import { cardColours, cardHeight } from "./parts";

/*
 * The Agenda's Routines view (Connor, 2026-12-15): the day's routines as
 * cards sized by how long they last, like event cards. Routines that start
 * at the same time sit side by side. Once a routine's time is over it
 * slips off the top (Connor, 2026-12-15: no Now line).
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
  /** Its time is over (the page leaves these out). */
  past: boolean;
  /** Everyone on it is finished: the card fades. */
  done: boolean;
  /** One checklist for everyone on it. */
  together: boolean;
  colours: string[];
  /** The routine in the Routine Manager (tapping its name). */
  editHref: string;
  /** A chip per person (one chip for a Together routine): tap to open the checklist. */
  chips: { key: string; label: string; colours: string[]; href: string; done: boolean; count: string }[];
};

/** Routines starting at the same time, in one row (data-card for the Agenda's fitting). */
export function RoutineRow({ cards }: { cards: AgendaRoutineCard[] }) {
  return (
    <div data-card className="flex shrink-0 gap-4">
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
  const faded = card.past || card.done;
  return (
    <div
      className={`relative grid min-h-24 min-w-0 flex-1 basis-0 items-center overflow-hidden rounded-[var(--radius-card)] py-[0.9rem] ${
        // Side by side: the time keeps one line, the chips stack, the rest shares less room.
        squeezed ? "grid-cols-[auto_2.75rem_minmax(0,1fr)_auto] gap-3 pr-4 pl-6" : "grid-cols-[8.5rem_3.5rem_minmax(0,1fr)_auto] gap-5 pr-5 pl-7"
      }`}
      style={{ background, minHeight: cardHeight(card.minutes) }}
    >
      <span aria-hidden className={`absolute inset-y-0 left-0 w-2 ${faded ? "opacity-40" : ""}`} style={{ background: card.together ? "var(--color-ink)" : bar }} />
      <span className={`tabular whitespace-nowrap text-[1.75rem] leading-[1.05] ${faded ? "font-bold text-ink-muted" : "font-extrabold text-ink"}`}>
        {card.start}
        <span className={`block text-[1.125rem] font-semibold ${faded ? "text-ink-muted" : "text-ink-soft"}`}>until {card.until}</span>
      </span>
      <Emoji emoji={card.emoji} className={`${squeezed ? "size-11" : "size-13"} ${faded ? "opacity-65" : ""}`} />
      {/* The name and steps open the routine for editing; the chips open a checklist (Connor, 2026-12-16). */}
      <Link href={card.editHref} aria-label={`Edit ${card.title}`} className="min-w-0">
        <span className={`line-clamp-2 font-hand text-[1.625rem] leading-[1.15] ${faded ? "text-ink-muted" : "text-ink"}`} style={faded ? undefined : { color: ink }}>
          {card.title}
        </span>
        {card.steps ? (
          <span className={`mt-[0.15rem] block truncate text-[1.125rem] font-semibold ${faded ? "text-ink-muted" : "text-ink-soft"}`}>
            {card.together ? "Together · " : ""}
            {card.steps}
          </span>
        ) : null}
      </Link>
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
