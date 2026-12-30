import type { ReactNode } from "react";
import Link from "next/link";
import { Check, Eye } from "@phosphor-icons/react/dist/ssr";
import { Emoji } from "@/components/ui";
import { hand, soft, strong } from "@/lib/colours";
import type { GroupState, PersonState } from "@/lib/routine-band";
import { cardHeight } from "./parts";

/*
 * Routines and meals tucked behind events (Connor, 2026-12-30; mockups in
 * project files routines-tuck/e1-e4). A routine is a card at its own time,
 * like an event: one person's routine in that person's colour, faded; a
 * routine for several people (or Together) grey. Tapping a person opens
 * their checklist on the right; tapping the name opens the routine to
 * change it. It replaces the routine band above the events (2026-12-23).
 *
 * When an event runs over a routine or a meal, the two share a slot
 * (TuckStack): the event on top, narrower by the notch, and a slim plain
 * notch of the one underneath showing past its right edge. Tapping the
 * notch brings that one to the front; the eye button in the all-day row
 * brings every routine and meal to the front.
 */

export type RoutineChip = {
  key: string;
  label: string;
  /** One colour, or everyone's for a Together routine. */
  colours: string[];
  href: string;
  done: number;
  total: number;
  state: PersonState;
};

export type RoutineView = {
  key: string;
  title: string;
  emoji: string;
  /** Coming up, on, running late, all done; null: later in the day. */
  state: GroupState | null;
  /** "7 am" and "8": the start and the "done by" time. */
  start: string;
  until: string;
  minutes: number;
  /** The person's colour for a one-person routine; null: several people (grey). */
  colour: string | null;
  editHref: string;
  chips: RoutineChip[];
};

/** Running late is the alert orange; the text uses its darker "hand" shade for contrast. */
const LATE = { edge: strong("orange"), tint: soft("orange"), ink: hand("orange") };

/** The routine card's tint and bar: the person's colour faded toward grey (Connor, 2026-12-30), or grey for several people. */
export function routineLook(colour: string | null): { tint: string; bar: string } {
  if (!colour) return { tint: "var(--color-panel)", bar: "var(--color-ink-soft)" };
  return { tint: `color-mix(in srgb, ${soft(colour)} 55%, var(--color-panel))`, bar: `color-mix(in srgb, ${strong(colour)} 55%, #B8BCC2)` };
}

export function RoutineCard({ routine, nested = false }: { routine: RoutineView; nested?: boolean }) {
  const { tint, bar } = routineLook(routine.colour);
  const note =
    routine.state === "coming"
      ? null
      : routine.state === "on"
        ? { text: `On now · done by ${routine.until}`, colour: "var(--color-success)" }
        : routine.state === "done"
          ? { text: "All done", colour: "var(--color-success)" }
          : routine.state === "late"
            ? { text: `Running late · was done by ${routine.until}`, colour: LATE.ink }
            : null;
  // Many people on one routine: smaller chips with no second line, so they stay on one row.
  const compact = routine.chips.length > 2;
  return (
    <div
      {...(nested ? {} : { "data-card": "" })}
      className="relative grid min-h-24 shrink-0 grid-cols-[8.5rem_3.5rem_minmax(0,1fr)_auto] items-center gap-5 overflow-hidden rounded-[var(--radius-card)] py-[0.9rem] pr-5 pl-7"
      style={{ background: tint, minHeight: cardHeight(routine.minutes) }}
    >
      <span aria-hidden className="absolute inset-y-0 left-0 w-2" style={{ background: bar }} />
      <span className="tabular text-[1.75rem] leading-[1.05] font-extrabold text-ink">
        {routine.start}
        <span className="block text-[1.125rem] font-semibold text-ink-soft">until {routine.until}</span>
      </span>
      <Emoji emoji={routine.emoji} className="size-13" />
      <Link href={routine.editHref} aria-label={`Change ${routine.title}`} className="flex min-h-12 min-w-0 flex-col justify-center self-stretch leading-[1.15]">
        <span className="line-clamp-2 font-hand text-[1.625rem] text-ink">{routine.title}</span>
        {note ? (
          <span className="tabular mt-[0.15rem] truncate text-[1.125rem] font-bold" style={{ color: note.colour }}>
            {note.text}
          </span>
        ) : null}
      </Link>
      <span className="flex shrink-0 flex-nowrap gap-[0.6rem]">
        {routine.chips.map((c) => (
          <Chip key={c.key} chip={c} title={routine.title} compact={compact} />
        ))}
      </span>
    </div>
  );
}

function Chip({ chip, title, compact }: { chip: RoutineChip; title: string; compact: boolean }) {
  const finished = chip.state === "done";
  const late = chip.state === "late";
  const sub = finished ? "Done" : late ? `${chip.total - chip.done} left` : `${chip.done} of ${chip.total}`;
  return (
    <Link
      href={chip.href}
      scroll={false}
      aria-label={`${chip.label}'s ${title}, ${finished ? "done" : `${chip.done} of ${chip.total} done`}: open the checklist`}
      className={`flex min-h-[4.25rem] items-center gap-[0.7rem] rounded-full bg-board py-[0.4rem] pl-[0.45rem] shadow-[0_1px_2px_rgba(0,0,0,0.08)] ${compact ? "pr-4" : "pr-[1.15rem]"}`}
    >
      <Ring done={chip.done} total={chip.total} colours={chip.colours} finished={finished} late={late} />
      <span className="flex flex-col leading-[1.1]">
        <b className="text-[1.25rem] text-ink">{chip.label}</b>
        {compact ? null : (
          <span className="tabular text-[1.125rem] font-bold" style={{ color: late ? LATE.ink : "var(--color-ink-soft)" }}>
            {sub}
          </span>
        )}
      </span>
    </Link>
  );
}

/** Progress as a ring in the person's colour (orange when late); a filled tick when finished. */
function Ring({ done, total, colours, finished, late }: { done: number; total: number; colours: string[]; finished: boolean; late: boolean }) {
  const colour = colours.length === 1 ? strong(colours[0]) : "var(--color-ink)";
  if (finished) {
    return (
      <span aria-hidden className="grid size-[3.25rem] shrink-0 place-items-center rounded-full" style={{ background: colour }}>
        <Check size="1.5rem" weight="bold" color="#fff" />
      </span>
    );
  }
  const r = 21;
  const length = 2 * Math.PI * r;
  const part = total > 0 ? Math.min(1, done / total) : 0;
  return (
    <svg aria-hidden viewBox="0 0 50 50" className="size-[3.25rem] shrink-0 -rotate-90">
      <circle cx="25" cy="25" r={r} fill="none" stroke="var(--color-panel)" strokeWidth="5" />
      {part > 0 ? (
        <circle cx="25" cy="25" r={r} fill="none" stroke={late ? LATE.edge : colour} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${part * length} ${length}`} />
      ) : null}
    </svg>
  );
}

/** What shows of a card tucked underneath: its tint only, no words (Connor picked the slim plain notch). */
export type Underneath = { key: string; label: string; tint: string };

/**
 * One slot where an event runs over a routine or a meal (or the other way
 * round, flipped). The front cards are drawn by the page; the notch strip
 * underneath is one link that flips the slot.
 */
export function TuckStack({ front, under, flipHref, minHeight, past = false }: { front: ReactNode; under: Underneath[]; flipHref: string; minHeight: string; past?: boolean }) {
  return (
    <div data-card {...(past ? { "data-past": "" } : {})} className="relative shrink-0">
      <Link
        href={flipHref}
        scroll={false}
        // The paper whoosh, on screens with sounds on (components/sounds.tsx).
        data-sound="shuffle"
        aria-label={`Bring ${under.map((u) => u.label).join(" and ")} to the front`}
        className="absolute inset-0 flex flex-col overflow-hidden rounded-[var(--radius-card)] shadow-[inset_0_0_0_1px_rgba(30,35,45,0.06)]"
      >
        {under.map((u) => (
          <span key={u.key} className="flex-1" style={{ background: u.tint }} />
        ))}
      </Link>
      {/* The notch: 4.5rem (about 2 cm on the kitchen screen) of the card underneath shows past the front cards.
          The slot keeps the height of its tallest layer, so flipping doesn't make the day jump. */}
      <div style={{ minHeight }} className="pointer-events-none relative mr-[4.5rem] flex flex-col gap-4 [&>*]:pointer-events-auto [&>*]:flex-1 [&>*]:shadow-[0_0.25rem_0.7rem_rgba(30,35,45,0.16),0_0_0_1px_rgba(30,35,45,0.04)]">
        {front}
      </div>
    </div>
  );
}

/**
 * The eye at the right end of the all-day row: brings every routine and
 * meal to the front, and turns dark while they're there (no words, no
 * countdown: Connor, 2026-12-30). Small to look at, 48px to tap.
 */
export function TuckEye({ href, on }: { href: string; on: boolean }) {
  return (
    <Link
      href={href}
      scroll={false}
      data-sound="shuffle"
      aria-pressed={on}
      aria-label={on ? "Put events back on top" : "Bring routines and meals to the front"}
      className="-my-[0.43rem] ml-auto flex shrink-0 py-[0.43rem] pl-2"
    >
      <span
        className={`grid h-[2.15rem] w-12 place-items-center rounded-[var(--radius-small)] transition-colors ${on ? "bg-ink text-board" : "bg-panel text-ink"}`}
      >
        <Eye size="1.5rem" weight="bold" aria-hidden />
      </span>
    </Link>
  );
}
