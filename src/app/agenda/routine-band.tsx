import Link from "next/link";
import { Check } from "@phosphor-icons/react/dist/ssr";
import { Emoji } from "@/components/ui";
import { hand, soft, strong } from "@/lib/colours";
import type { GroupState, PersonState } from "@/lib/routine-band";

/*
 * The routine band (Connor, 2026-12-23): the routine that's on (or coming
 * up, or running late) as one slim row above the day's events, with a ring
 * per person. Tapping a person opens their checklist in the panel; tapping
 * the name opens the routine to change it. Earlier routines someone hasn't
 * finished ride along as small "Morning · 2 left" pills until that person's
 * next routine starts. It replaces the Agenda's Routines switch.
 */

export type BandChip = {
  key: string;
  label: string;
  /** One colour, or everyone's for a Together routine. */
  colours: string[];
  href: string;
  done: number;
  total: number;
  state: PersonState;
};

export type BandView = {
  key: string;
  title: string;
  emoji: string;
  state: GroupState;
  /** "7 am", "7:45": the start and the "done by" time. */
  start: string;
  until: string;
  editHref: string;
  chips: BandChip[];
};

export type BandPill = { key: string; title: string; emoji: string; left: number; href: string };

/** Running late is the alert orange; the text uses its darker "hand" shade for contrast. */
const LATE = { edge: strong("orange"), tint: soft("orange"), ink: hand("orange") };

export function RoutineBand({ bands, pills }: { bands: BandView[]; pills: BandPill[] }) {
  if (bands.length === 0 && pills.length === 0) return null;
  return (
    <section aria-label="Routines" className="flex shrink-0 flex-col gap-3">
      {bands.map((b, i) => (
        <Band key={b.key} band={b} pills={i === bands.length - 1 ? pills : []} />
      ))}
      {bands.length === 0 ? (
        <div className="flex flex-wrap gap-2">
          {pills.map((p) => (
            <Pill key={p.key} pill={p} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function Band({ band, pills }: { band: BandView; pills: BandPill[] }) {
  const late = band.state === "late";
  const when =
    band.state === "coming"
      ? { text: `Starts at ${band.start}`, colour: "var(--color-ink-soft)" }
      : band.state === "on"
        ? { text: `On now · done by ${band.until}`, colour: "var(--color-success)" }
        : band.state === "done"
          ? { text: "All done", colour: "var(--color-success)" }
          : { text: `Running late · done by ${band.until}`, colour: LATE.ink };
  // Many people on one routine: smaller chips with no second line, so the band keeps one row.
  const compact = band.chips.length + pills.length > 3;
  return (
    <div
      className={`flex min-h-[5.75rem] items-center gap-[1.1rem] overflow-hidden rounded-[var(--radius-card)] py-[0.55rem] pr-4 pl-[1.1rem] ${band.state === "coming" ? "opacity-70" : ""}`}
      style={{ background: late ? LATE.tint : "var(--color-panel)", boxShadow: late ? `inset 0.4rem 0 0 ${LATE.edge}` : undefined }}
    >
      <Link href={band.editHref} aria-label={`Change ${band.title}`} className="flex min-w-0 shrink items-center gap-[1.1rem]">
        <Emoji emoji={band.emoji} className="size-13 shrink-0" />
        <span className="flex min-w-0 flex-col leading-[1.15]">
          <span className="truncate font-hand text-[1.625rem] text-ink">{band.title}</span>
          <span className="tabular truncate text-[1.125rem] font-bold" style={{ color: when.colour }}>
            {when.text}
          </span>
        </span>
      </Link>
      <span className="flex-1" />
      <span className="flex shrink-0 flex-nowrap gap-[0.6rem]">
        {band.chips.map((c) => (
          <Chip key={c.key} chip={c} title={band.title} compact={compact} />
        ))}
        {pills.map((p) => (
          <Pill key={p.key} pill={p} onBand />
        ))}
      </span>
    </div>
  );
}

function Chip({ chip, title, compact }: { chip: BandChip; title: string; compact: boolean }) {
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

/** On a band the pill is white (the band may be orange already); on its own, orange. */
function Pill({ pill, onBand = false }: { pill: BandPill; onBand?: boolean }) {
  return (
    <Link
      href={pill.href}
      scroll={false}
      aria-label={`${pill.title}: ${pill.left} left, open the checklist`}
      className="flex min-h-14 shrink-0 items-center gap-[0.55rem] rounded-full pr-[1.1rem] pl-[0.6rem] text-[1.125rem] font-extrabold whitespace-nowrap"
      style={{ background: onBand ? "var(--color-board)" : LATE.tint, color: LATE.ink, boxShadow: onBand ? `inset 0 0 0 0.15rem ${LATE.edge}` : undefined }}
    >
      <Emoji emoji={pill.emoji} className="size-[2.1rem]" />
      {pill.title} · {pill.left} left
    </Link>
  );
}
