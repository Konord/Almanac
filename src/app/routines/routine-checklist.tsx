import { Pager } from "@/components/pager";
import Link from "next/link";
import { CaretLeft, CaretRight, Check, X } from "@phosphor-icons/react/dist/ssr";
import type { ReactNode } from "react";
import { ColourDot, Emoji } from "@/components/ui";
import type { LocalDate } from "@/lib/time";
import { endRoutine, toggleStep } from "./actions";
import { dayRoutinesFor, type RoutineData } from "./data";

/** Steps shown at a time, so the panel never scrolls. */
const PER_PAGE = 6;

/**
 * A routine's checklist, shown in the Today panel's working part when its
 * block on the calendar is tapped. Tick steps off here.
 */
export function RoutineChecklist({
  data,
  memberId,
  templateId,
  date,
  today,
  page,
  closeHref,
  hereHref,
  close,
  paging,
  note,
}: {
  data: RoutineData;
  memberId: string;
  templateId: string;
  date: LocalDate;
  today: LocalDate;
  page: number;
  /** Where the close button goes (back to the list). */
  closeHref: string;
  /** This screen with the checklist open on a page, for coming back after a tick. */
  hereHref: (page: number) => string;
  /** In place of the close link (a routine that opened by itself closes with a form, so it stays closed). */
  close?: ReactNode;
  /** Several routines on at once: "1 of 2", with arrows between them. */
  paging?: { at: number; count: number; href: (at: number) => string };
  /** A line under the count ("7 – 7:30 am · then back to the Daily List"). */
  note?: string;
}) {
  const member = data.members.find((m) => m.id === memberId);
  const routine = member ? dayRoutinesFor(data, member.id, date).find((r) => r.template.id === templateId) : undefined;
  if (!member || !routine) {
    return (
      <div className="flex flex-1 flex-col gap-3 py-3">
        <p className="text-lg text-ink-muted">That routine isn&rsquo;t on today any more.</p>
        <Link href={closeHref} className="mt-auto flex min-h-11 items-center text-lg font-bold text-accent">
          Back to the list
        </Link>
      </div>
    );
  }
  const { template, steps, doneIds, progress } = routine;
  const ended = data.ended.has(`${member.id}:${template.id}`);
  const over = date < today || ended;
  const pages = Math.max(1, Math.ceil(steps.length / PER_PAGE));
  const shownPage = Math.min(Math.max(0, page), pages - 1);
  const returnTo = hereHref(shownPage);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2.5 pt-1">
        <ColourDot colour={member.colour} />
        {/* The name opens the routine in the Routine Manager, like a list's name opens its list (Connor, 2026-12-16). */}
        <h2 className="min-w-0 flex-1 truncate text-xl font-extrabold text-ink">
          <Link href={`/routines?open=${template.id}&member=${member.id}`} aria-label={`Edit ${template.name}`} className="flex min-h-12 items-center truncate">
            <span className="truncate">
              {template.name} <span className="font-bold text-ink-muted">· {template.together ? "Together" : member.name}</span>
            </span>
          </Link>
        </h2>
        {close ?? (
          <Link href={closeHref} aria-label="Close the routine" className="flex size-[var(--touch-target)] shrink-0 items-center justify-center rounded-full bg-rail text-ink">
            <X size="1.25rem" weight="bold" aria-hidden />
          </Link>
        )}
      </div>
      {/* Glance: progress bars live only on Habits and Health; here it's just the count. */}
      <div className="mt-1 flex items-center gap-2">
        <p className={`min-w-0 flex-1 text-[1.125rem] font-bold ${progress.complete ? "text-success" : "text-ink-muted"}`}>
          {progress.complete ? "All done ✓" : `${progress.done} of ${progress.total} done`}
          {note ? <span className="font-semibold"> · {note}</span> : null}
        </p>
        {paging && paging.count > 1 ? (
          <nav aria-label={`Routines on now: ${paging.at + 1} of ${paging.count}`} className="flex shrink-0 items-center gap-1">
            <Link href={paging.href((paging.at - 1 + paging.count) % paging.count)} scroll={false} aria-label="The routine before" className="flex size-[var(--touch-target)] items-center justify-center rounded-full bg-panel text-ink-soft">
              <CaretLeft size="1.125rem" weight="bold" aria-hidden />
            </Link>
            <span className="tabular px-1 text-[1.125rem] font-bold text-ink-soft">
              {paging.at + 1} of {paging.count}
            </span>
            <Link href={paging.href((paging.at + 1) % paging.count)} scroll={false} aria-label="The next routine" className="flex size-[var(--touch-target)] items-center justify-center rounded-full bg-panel text-ink-soft">
              <CaretRight size="1.125rem" weight="bold" aria-hidden />
            </Link>
          </nav>
        ) : null}
      </div>
      <ul className="mt-1 flex flex-col">
        {steps.slice(shownPage * PER_PAGE, shownPage * PER_PAGE + PER_PAGE).map((step) => {
          const done = doneIds.has(step.id);
          return (
            <li key={step.id} className="border-b border-panel last:border-0">
              <form action={toggleStep}>
                <input type="hidden" name="memberId" value={member.id} />
                <input type="hidden" name="stepId" value={step.id} />
                <input type="hidden" name="templateId" value={template.id} />
                <input type="hidden" name="date" value={date} />
                <input type="hidden" name="returnTo" value={returnTo} />
                <button aria-pressed={done} className="flex min-h-14 w-full items-center gap-3 text-left" title={done ? "Tap to untick" : "Tap when done"}>
                  {step.icon ? <Emoji emoji={step.icon} className="size-8" faded={done} /> : <span className="size-8 shrink-0" aria-hidden />}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={`truncate text-xl leading-[1.1] font-semibold ${done || over ? "text-ink-muted" : "text-ink"}`}>{step.text}</span>
                    {over && !done ? <span className="text-sm font-bold text-ink-muted">Missed</span> : null}
                  </span>
                  <span
                    className={`flex size-8 shrink-0 items-center justify-center rounded-full text-white ${done ? "bg-success" : "border-[2.5px] border-check-border"}`}
                    aria-hidden
                  >
                    {done ? <Check size="1.125rem" weight="bold" /> : null}
                  </span>
                </button>
              </form>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto flex items-center gap-2 pt-1 text-base font-bold">
        <Pager page={shownPage} pages={pages} href={hereHref} />
        {date === today && !progress.complete ? (
          <form action={endRoutine} className="ml-auto">
            <input type="hidden" name="memberId" value={member.id} />
            <input type="hidden" name="templateId" value={template.id} />
            <input type="hidden" name="date" value={date} />
            <input type="hidden" name="returnTo" value={returnTo} />
            {ended ? <input type="hidden" name="reopen" value="true" /> : null}
            <button className="flex min-h-[var(--touch-target)] items-center rounded-xl bg-rail px-4 text-ink">
              {ended ? "Reopen" : "End"}
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
