"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { ArrowsClockwise, Check, HourglassMedium, PencilSimple } from "@phosphor-icons/react";
import { sfx } from "@/lib/sfx";

/*
 * One row of a list, the same everywhere a list is ticked off: the Daily
 * List (Today panel), the lists on the Lists screen, the Chores list and
 * the grocery list. A round tick on the left, the words handwritten in the
 * writer's ink (dark ink when it isn't anyone's), then whatever the list
 * needs on the right (a time, an amount, who, a picture).
 *
 * Two ways to tick:
 *
 * - `action` (a server action with its form fields): the row leaves the
 *   list once it's saved. Ticking an open row draws the marker stroke
 *   (Glance spec, "Daily List check-off"):
 *     1. the circle fills with a tick;
 *     2. a slightly wobbly marker stroke crosses the words, left to right,
 *        in 400 ms, in the row's ink;
 *     3. it holds for 180 ms;
 *     4. the row fades and folds away in 300 ms (the rows below slide up).
 *   Unticking a done row just folds it away. With "reduce motion" on,
 *   there's no stroke: a quick 160 ms fade. Then the tick is saved.
 * - `onTick` (for lists that keep their ticked rows, like groceries): the
 *   row stays and shows `done`; the list saves it.
 *
 * Sounds (lib/sfx.ts, kitchen screen only): a pencil scratch with the
 * stroke, a small flourish after it when that was the last open row of its
 * list, and a soft pluck for an untick.
 */

const STROKE_MS = 400;
const HOLD_MS = 180;
const LEAVE_MS = 300;
const QUICK_MS = 160;

/**
 * True when no other row of this row's list is still to do: the row being
 * ticked is the last one. Rows mark themselves with data-open (a row with
 * a tick) or data-ticks-open (a row with a tick per person).
 */
export function lastOpenRow(inside: Element): boolean {
  const row = inside.closest("li");
  const list = row?.parentElement;
  if (!row || !list) return false;
  return ![...list.children].some((other) => other !== row && (other.matches('[data-open="true"]') || other.querySelector('[data-ticks-open="true"]') !== null));
}

/**
 * What a swipe to the left shows on a Daily List row (Connor, 2026-12-15):
 * icons for tomorrow (an hourglass), swap (another chore instead) and
 * edit. Removing lives on the edit screen.
 */
export type SwipeAction =
  | { kind: "later" | "swap"; label: string; run: (id: string) => Promise<string | null>; id: string }
  | { kind: "edit"; label: string; href: string };

const SWIPE_ICON = { later: HourglassMedium, swap: ArrowsClockwise, edit: PencilSimple } as const;
/** Each icon's width when the row is swiped open (the touch target). */
const SWIPE_BUTTON_REM = 3.75;

type Tick =
  | { action: (formData: FormData) => Promise<void>; fields: [string, string][]; onTick?: never }
  | { onTick: () => void; action?: never; fields?: never };

export function ListRow({
  title,
  ink,
  done = false,
  tick,
  lead,
  editHref,
  sub,
  badge,
  meta,
  icon,
  slot = false,
  iconAt = "end",
  end,
  size = "panel",
  highlight = false,
  swipe,
}: {
  title: string;
  /** The writer's ink (a CSS colour, from `hand()`). */
  ink: string;
  /** Already ticked (the done pile, a ticked grocery): circle filled, words muted. */
  done?: boolean;
  /** What ticking does. Leave out when `lead` replaces the tick. */
  tick?: Tick;
  /** Something in the tick's place (e.g. the › of "Start dinner"). */
  lead?: ReactNode;
  /** Tapping the words opens the row for editing. */
  editHref?: string;
  /** A small printed line under the words (tags, where it's from). */
  sub?: ReactNode;
  /** A small mark right after the words (e.g. "from more than one meal"). */
  badge?: ReactNode;
  /** A time, a count or an amount, on the right. */
  meta?: ReactNode;
  /** The picture. */
  icon?: ReactNode;
  /** Keep a place for the picture even when there's none, so the column lines up. */
  slot?: boolean;
  /** Where the picture goes: before the words, or (the Daily List) on the right. */
  iconAt?: "start" | "end";
  /** Last thing on the right (who, "Add to Daily list"). */
  end?: ReactNode;
  /** "panel": the Daily List's size. "page": the Lists screen's (a little bigger). */
  size?: "panel" | "page";
  /** Shown as picked (e.g. while its "what it's for" card is open). */
  highlight?: boolean;
  /** Icons a swipe to the left shows (the Daily List). */
  swipe?: SwipeAction[];
}) {
  const [phase, setPhase] = useState<"open" | "ticked" | "scratching" | "leaving">("open");
  const [, startTransition] = useTransition();
  const busy = useRef(false);

  const save = () => {
    if (!tick?.action) return;
    const data = new FormData();
    for (const [name, value] of tick.fields) data.append(name, value);
    const action = tick.action;
    startTransition(async () => {
      await action(data);
    });
  };

  const onTap = (event: ReactMouseEvent<HTMLElement>) => {
    if (!tick) return;
    if (tick.onTick) {
      sfx(done ? "untick" : "cross");
      tick.onTick();
      return;
    }
    if (busy.current) return;
    busy.current = true;
    const last = !done && lastOpenRow(event.currentTarget);
    // Unticking a done row, or reduced motion: no stroke, just fold away.
    if (done || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      sfx(done ? "untick" : "cross");
      if (last) sfx("done", { delay: QUICK_MS / 1000 });
      setPhase("leaving");
      setTimeout(save, done ? LEAVE_MS : QUICK_MS);
      return;
    }
    // The pencil goes with the stroke; the flourish comes as the stroke lands.
    sfx("cross");
    if (last) sfx("done", { delay: (STROKE_MS + HOLD_MS / 2) / 1000 });
    setPhase("ticked");
    // Next frame, so the stroke starts from nothing and draws across.
    requestAnimationFrame(() => setPhase("scratching"));
    setTimeout(() => setPhase("leaving"), STROKE_MS + HOLD_MS);
    setTimeout(save, STROKE_MS + HOLD_MS + LEAVE_MS);
  };

  const page = size === "page";
  // Ticking a done row shows it going back to open; anything else, ticked.
  const ticked = phase === "open" ? done : !done;
  const words = (
    <>
      <span className="relative block">
        <span className={`line-clamp-2 font-hand leading-[1.15] break-words ${page ? "text-[1.5rem]" : "text-[1.375rem]"}`} style={done ? undefined : { color: ink }}>
          {title}
        </span>
        <svg className="scratch-stroke" viewBox="0 0 200 16" preserveAspectRatio="none" aria-hidden style={{ color: ink }}>
          <path pathLength={1} d="M3 9.2 C 22 5.2, 38 12.4, 58 8.1 S 96 13.2, 118 7.4 S 158 12.6, 197 8.3" />
        </svg>
      </span>
      {sub ? <span className="mt-0.5 block truncate text-[1.125rem] font-bold text-ink-muted">{sub}</span> : null}
    </>
  );

  const state = `${done ? "text-ink-muted" : ""} ${phase === "scratching" || phase === "leaving" ? "is-scratching" : ""} ${phase === "leaving" ? "is-leaving" : ""} ${
    highlight ? "rounded-xl bg-[color-mix(in_srgb,var(--color-meal)_45%,white)]" : ""
  }`;
  // Still to do (for "was that the last one?"): it has a tick and hasn't been ticked.
  const stillOpen = Boolean(tick) && !done && phase === "open";
  const lineUp = `flex min-h-[var(--touch-target)] min-w-0 items-center ${page ? "gap-3 py-[0.2rem]" : "gap-4"}`;
  const content = (
    <>
      {lead ??
        (tick ? (
          <button
            type="button"
            onClick={onTap}
            aria-label={done ? `Untick ${title}` : `Tick off ${title}`}
            aria-pressed={ticked}
            className="flex size-12 shrink-0 items-center justify-center"
          >
            <span
              className={`flex items-center justify-center rounded-full border-[0.2rem] ${page ? "size-12" : "size-10"} ${
                ticked ? "border-success bg-success text-white" : "border-check-border"
              }`}
            >
              {ticked ? <Check size={page ? "1.25rem" : "1.5rem"} weight="bold" aria-hidden /> : null}
            </span>
          </button>
        ) : null)}
      {iconAt === "start" && icon ? <span className="flex shrink-0 items-center">{icon}</span> : null}
      {editHref ? (
        <Link href={editHref} scroll={false} className="min-w-0 flex-1 py-1">
          {words}
        </Link>
      ) : (
        <span className="min-w-0 flex-1 py-1">{words}</span>
      )}
      {badge}
      {meta ? (
        <span className={`tabular shrink-0 ${page ? "text-[1.25rem] font-bold text-ink-muted" : "text-lg font-semibold text-ink-soft"}`}>{meta}</span>
      ) : null}
      {iconAt === "end" && (icon || slot) ? <span className={`flex shrink-0 items-center justify-center ${page ? "w-10" : "w-[var(--touch-target)]"}`}>{icon}</span> : null}
      {end}
    </>
  );

  if (!swipe || swipe.length === 0)
    return (
      <li data-open={stillOpen} className={`scratch-row border-b border-frame last:border-b-0 ${lineUp} ${state}`}>
        {content}
      </li>
    );
  return (
    <SwipeRow actions={swipe} open={stillOpen} className={`scratch-row relative min-w-0 overflow-hidden border-b border-frame last:border-b-0 ${state}`} lineUp={lineUp}>
      {content}
    </SwipeRow>
  );
}

/**
 * A row that slides left under a finger (or a mouse drag) to show its
 * icons; a tap anywhere else, or a slide back, closes it. A slide that
 * moved the row doesn't also tick it or open it.
 */
function SwipeRow({ actions, open: stillOpen, className, lineUp, children }: { actions: SwipeAction[]; open: boolean; className: string; lineUp: string; children: ReactNode }) {
  const width = actions.length * SWIPE_BUTTON_REM;
  const [open, setOpen] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const start = useRef<{ x: number; y: number; base: number; moved: boolean } | null>(null);
  const moved = useRef(false);
  const row = useRef<HTMLLIElement>(null);
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

  // A tap anywhere outside closes an open row.
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!row.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const down = (e: ReactPointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY, base: open ? -width * rem() : 0, moved: false };
    moved.current = false;
  };
  const move = (e: ReactPointerEvent) => {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (!s.moved) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy)) {
        if (Math.abs(dy) > 10) start.current = null;
        return;
      }
      s.moved = true;
      moved.current = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    setDrag(Math.min(0, Math.max(-width * rem() * 1.15, s.base + dx)));
  };
  const up = () => {
    const s = start.current;
    start.current = null;
    if (!s?.moved || drag === null) return;
    setOpen(drag < (-width * rem()) / 2);
    setDrag(null);
  };

  const offset = drag !== null ? `${drag}px` : open ? `-${width}rem` : "0px";
  return (
    <li ref={row} data-open={stillOpen} className={className}>
      <div aria-hidden={!open} className="absolute inset-y-0 right-0 flex items-stretch" style={{ width: `${width}rem` }}>
        {actions.map((a) => {
          const Icon = SWIPE_ICON[a.kind];
          const look = "flex flex-1 items-center justify-center text-ink";
          const tone = a.kind === "later" ? "bg-[color-mix(in_srgb,var(--color-meal)_60%,white)]" : a.kind === "swap" ? "bg-rail" : "bg-panel";
          if (a.kind === "edit")
            return (
              <Link key={a.kind} href={a.href} scroll={false} tabIndex={open ? 0 : -1} aria-label={a.label} title={a.label} className={`${look} ${tone}`}>
                <Icon size="1.75rem" weight="bold" aria-hidden />
              </Link>
            );
          return (
            <button
              key={a.kind}
              type="button"
              disabled={pending}
              tabIndex={open ? 0 : -1}
              aria-label={a.label}
              title={a.label}
              onClick={() => {
                setProblem(null);
                startTransition(async () => {
                  const result = await a.run(a.id);
                  if (result) setProblem(result);
                  else setOpen(false);
                });
              }}
              className={`${look} ${tone} disabled:opacity-50`}
            >
              <Icon size="1.75rem" weight="bold" aria-hidden />
            </button>
          );
        })}
      </div>
      <div
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        // Sliding an open row back shut mustn't also put the Daily List away.
        onTouchStart={(e) => {
          if (open) e.stopPropagation();
        }}
        onClickCapture={(e) => {
          // The slide was a slide, not a tap on the tick or the words.
          if (moved.current) {
            e.preventDefault();
            e.stopPropagation();
            moved.current = false;
          }
        }}
        className={`${lineUp} relative touch-pan-y bg-board select-none ${drag === null ? "transition-transform duration-200 ease-out" : ""}`}
        style={{ transform: `translateX(${offset})` }}
      >
        {children}
      </div>
      {problem ? (
        <p role="alert" className="px-2 pb-1 text-[1.125rem] font-bold text-danger">
          {problem}
        </p>
      ) : null}
    </li>
  );
}
