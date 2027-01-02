"use client";

import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Plus, X } from "@phosphor-icons/react";
import { Emoji, Toggle, primaryActionClass, secondaryActionClass } from "@/components/ui";
import type { DraftOccasional } from "@/lib/chore-manager";
import { eventEmoji } from "@/lib/emoji";
import type { LocalDate } from "@/lib/time";
import { wallTime } from "@/lib/time-text";
import { OccasionalEditor } from "../chores/manager";
import { addNewChoreToday, addOccasionalToday, loadAddChore, type AddChoreChoices } from "./add-chore-actions";

/**
 * "+" on the Daily List (Connor, 2027-01-02): add a chore to today.
 * "Occasional chore" shows the next few occasional chores that fit today,
 * and a tap puts that one on the list now. "New chore" is the Chore
 * Manager's occasional-chore editor; the chore starts today, so it lands
 * on the Daily List straight away and then repeats like any other.
 * A floating card over the screen; nothing in it scrolls.
 */

type Tab = "pick" | "new";

const blank = (): DraftOccasional => ({
  id: `new-today-${Date.now().toString(36)}`,
  name: "",
  icon: null,
  assignee_id: null,
  tags: [],
  chore_day_ids: [],
  repeat_every: 1,
  repeat_unit: "month",
  repeat_from: "done",
  start_date: null,
  snap: "none",
  preferred_weekday: 6,
  only_in: "any",
  only_seasons: [],
  only_months: [],
  season_start: "10-01",
  season_end: "10-31",
  at_time: null,
  visibility: "everyone",
  notes: null,
  active: true,
  heads_ups: [],
  first_due: null,
});

export function AddChoreButton({ today, locale, timeZone }: { today: LocalDate; locale: string; timeZone: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("pick");
  const [data, setData] = useState<AddChoreChoices | null>(null);
  const [chore, setChore] = useState<DraftOccasional>(blank);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  const show = () => {
    setOpen(true);
    setTab("pick");
    setChore(blank());
    setProblem(null);
    setData(null);
    startTransition(async () => {
      try {
        setData(await loadAddChore());
      } catch {
        setProblem("The chores didn't load. Try again.");
      }
    });
  };
  const close = () => setOpen(false);
  const finish = (result: string | null) => {
    if (result) {
      setProblem(result);
      return;
    }
    setOpen(false);
    router.refresh();
  };
  const pick = (id: string) => startTransition(async () => finish(await addOccasionalToday(id)));
  const addNew = () => {
    if (!data) return;
    if (!chore.name.trim()) {
      setProblem("Give the chore a name first.");
      return;
    }
    startTransition(async () => finish(await addNewChoreToday(chore, data.days)));
  };

  const dayLabel = (d: string) =>
    new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const weekStartsOn = data?.weekStartsOn ?? 0;
  const weekdays = Array.from({ length: 7 }, (_, i) => (weekStartsOn + i) % 7);
  const weekdayName = (d: number) => new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 10, 1 + d)));
  const dateLabel = (d: string) => (d === today ? "Today" : dayLabel(d));

  const card = open ? (
    <div className="fixed inset-0 z-40">
      <button type="button" aria-label="Close" onClick={close} className="absolute inset-0 bg-[rgb(35_38_43/0.18)]" />
      <section
        role="dialog"
        aria-label="Add a chore for today"
        className="absolute top-1/2 right-2 flex h-[calc(100dvh-3rem)] w-[58rem] max-w-[calc(100vw-1rem)] -translate-y-1/2 flex-col gap-4 overflow-hidden rounded-[var(--radius-dialog)] bg-board px-[1.65rem] pt-6 pb-[1.4rem] shadow-dialog lg:right-12"
      >
        <div className="flex shrink-0 items-center justify-between gap-4">
          <h2 className="min-w-0 truncate text-[2.25rem] leading-none font-extrabold tracking-[-0.03em] text-ink">Add a chore for today</h2>
          <button type="button" onClick={close} aria-label="Close" className="flex size-[var(--touch-target)] shrink-0 items-center justify-center rounded-full bg-panel text-ink">
            <X size="1.5rem" weight="bold" aria-hidden />
          </button>
        </div>
        <div className="shrink-0">
          <Toggle
            label="What to add"
            value={tab}
            onChange={(t) => {
              setTab(t);
              setProblem(null);
            }}
            options={[
              { value: "pick", label: "Occasional chore" },
              { value: "new", label: "New chore" },
            ]}
          />
        </div>

        {tab === "pick" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            <p className="shrink-0 text-[1.25rem] font-semibold text-ink-muted">The next ones that fit today. Tap one to do it today.</p>
            {!data ? (
              <p className="text-[1.25rem] font-bold text-ink-muted">{busy ? "Finding chores…" : ""}</p>
            ) : data.choices.length === 0 ? (
              <p className="text-[1.25rem] font-bold text-ink-muted">No occasional chores are coming up. Make a new one instead.</p>
            ) : (
              <ul className="grid min-h-0 flex-1 grid-cols-2 grid-rows-3 gap-3">
                {data.choices.map((c) => (
                  <li key={c.id} className="min-h-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => pick(c.id)}
                      aria-label={`Do ${c.name} today`}
                      className="flex size-full min-h-[var(--touch-target)] items-center gap-4 rounded-[var(--radius-card)] bg-rail px-5 text-left disabled:opacity-50"
                    >
                      <Emoji emoji={eventEmoji(c.icon, c.name, "🧹")} className="size-12 shrink-0" />
                      <span className="flex min-w-0 flex-col">
                        <span className="line-clamp-2 text-[1.5rem] leading-tight font-bold text-ink">{c.name}</span>
                        <span className="truncate text-[1.125rem] font-bold text-ink-muted">Planned for {dayLabel(c.date)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : data ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <OccasionalEditor
              chore={chore}
              info={undefined}
              firstDue={today}
              draft={{ days: data.days, regular: [], occasional: [chore] }}
              update={(change) => {
                setProblem(null);
                const next = change({ days: data.days, regular: [], occasional: [chore] });
                if (next.occasional[0]) setChore(next.occasional[0]);
              }}
              members={data.members}
              dateLabel={dateLabel}
              timeLabel={(t) => wallTime(t, locale)}
              weekdays={weekdays}
              weekdayName={weekdayName}
              onRemoved={close}
              locale={locale}
              timeZone={timeZone}
              startsToday
            />
          </div>
        ) : (
          <p className="text-[1.25rem] font-bold text-ink-muted">{busy ? "Getting ready…" : ""}</p>
        )}

        <div className="flex shrink-0 items-center gap-3">
          {problem ? (
            <p role="alert" className="min-w-0 flex-1 text-[1.25rem] font-bold text-danger">
              {problem}
            </p>
          ) : (
            <span className="flex-1" />
          )}
          {tab === "new" ? (
            <>
              <button type="button" onClick={close} className={secondaryActionClass}>
                Cancel
              </button>
              <button type="button" onClick={addNew} disabled={busy || !data} className={`${primaryActionClass} disabled:opacity-50`}>
                {busy ? "Adding…" : "Add to today"}
              </button>
            </>
          ) : null}
        </div>
      </section>
    </div>
  ) : null;

  return (
    <>
      <button
        type="button"
        onClick={show}
        aria-label="Add a chore for today"
        className="flex size-[var(--touch-target)] shrink-0 items-center justify-center rounded-full bg-panel text-ink"
      >
        <Plus size="1.5rem" weight="bold" aria-hidden />
      </button>
      {card ? createPortal(card, document.body) : null}
    </>
  );
}
