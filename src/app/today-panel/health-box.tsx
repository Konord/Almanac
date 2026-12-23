"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, X } from "@phosphor-icons/react";
import { Pager } from "@/components/pager";
import { Emoji } from "@/components/ui";
import { hand, soft, strong } from "@/lib/colours";
import { doseStatus, readingText } from "@/lib/health";
import { shortClockTime } from "@/lib/time-text";
import { logHealth } from "../habits/actions";
import { addMedicine, endSick, moveHealthLogBack, startSick, undoHealthLog } from "../habits/health/quick-actions";
import { trackerEmoji } from "../habits/health/tracker-emoji";
import type { HealthChoice, HealthLog, HealthMember, HealthTracker } from "../habits/health-data";

/*
 * The Today panel's Health box, one tap to log (Connor, 2026-12-23).
 *
 * Nobody sick: a quiet line, and "Who's sick" to mark someone sick with a
 * tap. Several people can be sick at once. Each sick person gets a card of
 * big buttons: their medicines with their amount, Temperature and Note.
 * Tapping a medicine logs it now and shows an Undo bar for a few seconds,
 * with "Earlier?" to move it back. A dose that's too soon (or over the
 * day's most) shows "OK at 3:40" in orange; tapping asks "Log it anyway?"
 * and a second tap logs it. Almanac never blocks or suggests a dose.
 *
 * "+ Medicine" adds one right here: name, wait, most a day, and how much
 * each person takes.
 */

const UNDO_MS = 8000;
/** Button rows a page of sick cards holds (a card's header counts as one), so nothing scrolls. */
const ROWS_PER_PAGE = 7;
const EARLIER = [15, 30, 60];
const QUICK_PICKS = ["Tylenol", "Advil", "Benadryl", "Puffer"];
const WAITS = [
  { label: "4 h", minutes: 240 },
  { label: "6 h", minutes: 360 },
  { label: "8 h", minutes: 480 },
  { label: "None", minutes: 0 },
];
const MOST = [
  { label: "3", n: 3 },
  { label: "4", n: 4 },
  { label: "6", n: 6 },
  { label: "No limit", n: 0 },
];

type Sick = { memberId: string; startedAt: string };
type Button =
  | { kind: "medicine"; key: string; tracker: HealthTracker; choice: HealthChoice }
  | { kind: "number" | "note"; key: string; tracker: HealthTracker };
type View = { kind: "main" } | { kind: "who" } | { kind: "add" } | { kind: "reading"; tracker: HealthTracker; member: HealthMember } | { kind: "note"; tracker: HealthTracker; member: HealthMember };

export function HealthBox({
  trackers,
  members,
  logs,
  sick,
  now: nowIso,
  dayStart: dayStartIso,
  locale,
  timeZone,
}: {
  trackers: HealthTracker[];
  /** Everyone in the household (anyone can be sick). */
  members: HealthMember[];
  /** Recent entries (the last day or two), newest first. */
  logs: HealthLog[];
  /** Who's sick now. */
  sick: Sick[];
  now: string;
  dayStart: string;
  locale: string;
  timeZone: string;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [view, setView] = useState<View>({ kind: "main" });
  const [page, setPage] = useState(0);
  const [undo, setUndo] = useState<{ id: string; label: string; earlier: boolean } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const now = new Date(nowIso);
  const dayStart = new Date(dayStartIso);
  const time = (d: Date | string) => shortClockTime(new Date(d), locale, timeZone);

  // The Undo bar goes after a few seconds.
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [undo]);

  const run = (work: () => Promise<{ ok: true; id?: string } | { ok: false; error: string }>, after?: (id?: string) => void) =>
    startTransition(async () => {
      setError(null);
      const r = await work();
      if (!r.ok) {
        setError(r.error);
        return;
      }
      after?.(r.id);
      router.refresh();
    });

  const buttonsFor = (m: HealthMember): Button[] => {
    const mine = trackers.filter((t) => t.member_ids.includes(m.id));
    return [
      ...mine.flatMap((t) => (t.kind === "medicine" ? t.choices.filter((c) => c.amounts[m.id] !== undefined || Object.keys(c.amounts).length === 0).map((c): Button => ({ kind: "medicine", key: c.id, tracker: t, choice: c })) : [])),
      ...mine.filter((t) => t.kind !== "medicine").map((t): Button => ({ kind: t.kind === "number" ? "number" : "note", key: t.id, tracker: t })),
    ];
  };

  const give = (m: HealthMember, b: Extract<Button, { kind: "medicine" }>) => {
    const amount = b.choice.amounts[m.id] ?? null;
    setConfirming(null);
    run(
      () => logHealth({ trackerId: b.tracker.id, memberId: m.id, choiceId: b.choice.id, amount }),
      (id) => id && setUndo({ id, label: `${b.choice.name} · ${m.name} · ${time(new Date())}`, earlier: false }),
    );
  };

  if (view.kind === "add") return <AddMedicine members={members} onClose={() => setView({ kind: "main" })} />;
  if (view.kind === "reading" || view.kind === "note")
    return (
      <Entry
        view={view}
        last={logs.find((l) => l.tracker_id === view.tracker.id && l.member_id === view.member.id)}
        onClose={() => setView({ kind: "main" })}
        onSave={(value, note) =>
          run(
            () => logHealth({ trackerId: view.tracker.id, memberId: view.member.id, value, note }),
            (id) => {
              setView({ kind: "main" });
              if (id) setUndo({ id, label: `${view.tracker.name} · ${view.member.name} · ${time(new Date())}`, earlier: false });
            },
          )
        }
      />
    );

  const sickIds = new Set(sick.map((s) => s.memberId));
  // The pills' row holds the Undo bar for a few seconds after a log, so nothing moves.
  const header = undo ? (
    <div role="status" className="flex min-h-14 shrink-0 items-center gap-2 rounded-full bg-ink py-1 pr-1 pl-[1.1rem] text-board">
      <span className="min-w-0 flex-1 truncate text-[1.125rem] font-bold">{undo.earlier ? "When?" : undo.label}</span>
      {undo.earlier ? (
        EARLIER.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => run(() => moveHealthLogBack(undo.id, n), () => setUndo(null))}
            className="flex min-h-12 items-center rounded-full bg-[rgba(255,255,255,0.14)] px-3 text-[1.125rem] font-extrabold"
          >
            {n < 60 ? `${n} min ago` : "1 h ago"}
          </button>
        ))
      ) : (
        <button type="button" onClick={() => setUndo({ ...undo, earlier: true })} className="flex min-h-12 items-center rounded-full bg-[rgba(255,255,255,0.14)] px-4 text-[1.125rem] font-extrabold">
          Earlier?
        </button>
      )}
      <button type="button" onClick={() => run(() => undoHealthLog(undo.id), () => setUndo(null))} className="flex min-h-12 items-center rounded-full bg-board px-[1.1rem] text-[1.125rem] font-extrabold text-ink">
        Undo
      </button>
    </div>
  ) : (
    <div className="flex min-h-12 shrink-0 items-center gap-2">
      <span className="flex-1" />
      <button type="button" onClick={() => setView({ kind: "add" })} className="flex min-h-12 items-center gap-1.5 rounded-full bg-panel px-4 text-[1.125rem] font-extrabold text-ink">
        <Plus size="1.1rem" weight="bold" aria-hidden />
        Medicine
      </button>
      <button
        type="button"
        aria-pressed={view.kind === "who"}
        onClick={() => setView(view.kind === "who" ? { kind: "main" } : { kind: "who" })}
        className={`flex min-h-12 items-center rounded-full px-4 text-[1.125rem] font-extrabold ${view.kind === "who" ? "bg-ink text-board" : "bg-panel text-ink"}`}
      >
        Who&rsquo;s sick
      </button>
    </div>
  );

  if (view.kind === "who") {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3 py-1">
        {header}
        <p className="text-[1.125rem] font-bold text-ink-soft">Tap who&rsquo;s sick. Tap again when they&rsquo;re better.</p>
        <div className="grid grid-cols-2 gap-3">
          {members.map((m) => {
            const on = sickIds.has(m.id);
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={on}
                onClick={() => run(() => (on ? endSick(m.id) : startSick(m.id)))}
                className="flex min-h-16 items-center gap-3 rounded-2xl border-[0.2rem] px-4 text-left text-[1.25rem] font-extrabold"
                style={on ? { borderColor: strong(m.colour), background: soft(m.colour), color: hand(m.colour) } : { borderColor: "var(--color-frame)", color: "var(--color-ink)" }}
              >
                {on ? <Emoji emoji="🤒" className="size-9" /> : <span aria-hidden className="size-4 rounded-full" style={{ background: strong(m.colour) }} />}
                <span className="flex min-w-0 flex-col leading-tight">
                  <span className="truncate">{m.name}</span>
                  <span className="text-[1.125rem] font-bold text-ink-soft">{on ? "Sick" : "Well"}</span>
                </span>
              </button>
            );
          })}
        </div>
        <button type="button" onClick={() => setView({ kind: "main" })} className="mt-auto flex min-h-14 items-center justify-center rounded-2xl bg-ink text-[1.25rem] font-extrabold text-board">
          Done
        </button>
        {error ? <p role="alert" className="text-[1.125rem] font-bold text-danger">{error}</p> : null}
      </div>
    );
  }

  const sickPeople = sick.flatMap((s) => {
    const m = members.find((x) => x.id === s.memberId);
    return m ? [{ member: m, since: s.startedAt, buttons: buttonsFor(m) }] : [];
  });
  // Cards a page at a time, so the box never scrolls.
  const pages: (typeof sickPeople)[] = [];
  let used = 0;
  for (const p of sickPeople) {
    const cost = 1 + Math.ceil(Math.max(1, p.buttons.length) / 2);
    if (pages.length === 0 || used + cost > ROWS_PER_PAGE) {
      pages.push([]);
      used = 0;
    }
    pages[pages.length - 1].push(p);
    used += cost;
  }
  const shown = Math.min(page, Math.max(0, pages.length - 1));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 py-1">
      {header}
      {sickPeople.length === 0 ? (
        <Quiet members={members} logs={logs} time={time} now={now} />
      ) : (
        (pages[shown] ?? []).map(({ member: m, since, buttons }) => {
          const temp = logs.find((l) => l.member_id === m.id && l.value !== null && trackers.some((t) => t.id === l.tracker_id && t.kind === "number"));
          const tempTracker = temp ? trackers.find((t) => t.id === temp.tracker_id) : undefined;
          const fever = Boolean(temp && tempTracker?.alert_above !== null && tempTracker?.alert_above !== undefined && (temp.value ?? 0) >= tempTracker.alert_above);
          return (
            <section key={m.id} aria-label={`${m.name}, sick`} className="flex flex-col gap-[0.6rem] rounded-[1.1rem] bg-rail px-[0.9rem] py-[0.85rem]">
              <div className="flex items-center gap-[0.6rem]">
                <span aria-hidden className="size-[0.9rem] shrink-0 rounded-full" style={{ background: strong(m.colour) }} />
                <b className="truncate text-[1.4rem] text-ink">{m.name}</b>
                <span className="shrink-0 text-[1.125rem] font-semibold text-ink-soft">sick since {time(since)}</span>
                <span className="flex-1" />
                {temp ? (
                  <span className="tabular shrink-0 text-[1.25rem] font-extrabold" style={{ color: fever ? "var(--color-danger)" : "var(--color-ink-soft)" }}>
                    {readingText(temp.value)}° at {time(temp.logged_at)}
                  </span>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-[0.6rem]">
                {buttons.map((b) => {
                  if (b.kind !== "medicine") {
                    const latest = logs.find((l) => l.tracker_id === b.tracker.id && l.member_id === m.id);
                    const sub = latest ? (b.kind === "number" ? `Last ${readingText(latest.value)}°` : (latest.note ?? "")) : b.kind === "number" ? "Add one" : "Add one";
                    return (
                      <BigButton key={b.key} emoji={trackerEmoji(b.tracker)} name={b.tracker.name} sub={sub} onClick={() => setView({ kind: b.kind === "number" ? "reading" : "note", tracker: b.tracker, member: m })} />
                    );
                  }
                  const doses = logs.filter((l) => l.member_id === m.id && l.choice_id === b.choice.id).map((l) => new Date(l.logged_at));
                  const status = doseStatus(b.choice, doses, now, dayStart);
                  const warn = status.tooSoon || status.atMost;
                  const key = `${m.id}:${b.choice.id}`;
                  const asking = confirming === key;
                  return (
                    <BigButton
                      key={b.key}
                      emoji={b.choice.icon || "💊"}
                      name={b.choice.name}
                      sub={asking ? "Log it anyway?" : status.next ? `OK at ${time(status.next)}` : status.atMost ? `Most for today` : (b.choice.amounts[m.id] ?? "")}
                      warn={warn}
                      onClick={() => (warn && !asking ? setConfirming(key) : give(m, b))}
                    />
                  );
                })}
              </div>
            </section>
          );
        })
      )}
      <span className="flex-1" />
      {error ? <p role="alert" className="text-[1.125rem] font-bold text-danger">{error}</p> : null}
      <Pager page={shown} pages={pages.length} onPage={setPage} className="justify-end" />
    </div>
  );
}

function BigButton({ emoji, name, sub, warn = false, onClick }: { emoji: string; name: string; sub: string; warn?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[4.25rem] min-w-0 items-center gap-[0.6rem] rounded-2xl py-[0.35rem] pr-[0.9rem] pl-[0.6rem] text-left"
      style={{ background: warn ? soft("orange") : "var(--color-board)", boxShadow: `0 0 0 0.12rem ${warn ? strong("orange") : "var(--color-frame)"}` }}
    >
      <Emoji emoji={emoji} className="size-[2.4rem] shrink-0" />
      <span className="flex min-w-0 flex-col leading-[1.1]">
        <b className="truncate text-[1.25rem] text-ink">{name}</b>
        <span className="tabular truncate text-[1.125rem] font-bold" style={{ color: warn ? hand("orange") : "var(--color-ink-soft)" }}>
          {sub}
        </span>
      </span>
    </button>
  );
}

/** Nobody's sick: each person's last dose in grey, nothing that reads like a prompt. */
function Quiet({ members, logs, time, now }: { members: HealthMember[]; logs: HealthLog[]; time: (d: Date | string) => string; now: Date }) {
  const lastOf = (m: HealthMember) => logs.find((l) => l.member_id === m.id && l.choice_id !== null);
  const day = (d: Date) => (d.toDateString() === now.toDateString() ? "" : `${d.toLocaleDateString(undefined, { weekday: "short" })} `);
  const withDoses = members.filter((m) => lastOf(m));
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[1.25rem] font-bold text-ink-soft">Everyone&rsquo;s well.</p>
      {withDoses.map((m) => {
        const l = lastOf(m)!;
        return (
          <p key={m.id} className="flex items-center gap-2 text-[1.125rem] font-semibold text-ink-soft">
            <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: strong(m.colour) }} />
            <b className="text-ink">{m.name}</b>
            <span className="truncate">
              Last: {l.choice_name} · {day(new Date(l.logged_at))}
              {time(l.logged_at)}
            </span>
          </p>
        );
      })}
    </div>
  );
}

/** A temperature (a stepper, no keyboard) or a note. */
function Entry({
  view,
  last,
  onClose,
  onSave,
}: {
  view: Extract<View, { kind: "reading" | "note" }>;
  last: HealthLog | undefined;
  onClose: () => void;
  onSave: (value: number | null, note: string | null) => void;
}) {
  const fahrenheit = view.tracker.unit?.includes("F");
  const [value, setValue] = useState(last?.value ?? (fahrenheit ? 98.6 : 37));
  const [note, setNote] = useState("");
  const nudge = (by: number) => setValue((v) => Math.round((v + by) * 10) / 10);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 py-1">
      <div className="flex min-h-12 items-center gap-3">
        <Emoji emoji={trackerEmoji(view.tracker)} className="size-10" />
        <h3 className="min-w-0 flex-1 truncate text-[1.5rem] font-extrabold text-ink">
          {view.tracker.name} · <span style={{ color: hand(view.member.colour) }}>{view.member.name}</span>
        </h3>
        <button type="button" onClick={onClose} aria-label="Close" className="flex size-12 items-center justify-center rounded-full bg-rail text-ink">
          <X size="1.25rem" weight="bold" aria-hidden />
        </button>
      </div>
      {view.kind === "reading" ? (
        <div className="flex items-center justify-center gap-5">
          <button type="button" onClick={() => nudge(-0.1)} aria-label="Down a tenth" className="flex size-16 items-center justify-center rounded-full bg-panel text-ink">
            <Minus size="1.75rem" weight="bold" aria-hidden />
          </button>
          <span className="tabular min-w-[9rem] text-center text-[3.5rem] font-extrabold text-ink">
            {readingText(value)}
            {view.tracker.unit ? <span className="text-[1.75rem] text-ink-soft"> {view.tracker.unit}</span> : null}
          </span>
          <button type="button" onClick={() => nudge(0.1)} aria-label="Up a tenth" className="flex size-16 items-center justify-center rounded-full bg-panel text-ink">
            <Plus size="1.75rem" weight="bold" aria-hidden />
          </button>
        </div>
      ) : (
        <input
          autoFocus
          value={note}
          maxLength={200}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Cough, tired…"
          className="min-h-14 rounded-2xl border-2 border-frame bg-board px-4 text-[1.375rem] text-ink"
        />
      )}
      <button
        type="button"
        disabled={view.kind === "note" && !note.trim()}
        onClick={() => onSave(view.kind === "reading" ? value : null, view.kind === "note" ? note : null)}
        className="mt-auto flex min-h-16 items-center justify-center rounded-2xl bg-ink text-[1.3rem] font-extrabold text-board disabled:opacity-50"
      >
        Log it
      </button>
    </div>
  );
}

/** Adding a medicine from the box: one short panel, tap choices, one button. */
function AddMedicine({ members, onClose }: { members: HealthMember[]; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [wait, setWait] = useState(360);
  const [most, setMost] = useState(4);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chip = (on: boolean) => `flex min-h-[3.25rem] items-center rounded-full px-[1.1rem] text-[1.2rem] font-bold ${on ? "bg-ink text-board" : "bg-panel text-ink"}`;
  const row = (label: string, body: React.ReactNode) => (
    <div className="flex flex-col gap-[0.45rem]">
      <span className="text-[1.125rem] font-extrabold text-ink-soft">{label}</span>
      <div className="flex flex-wrap gap-2">{body}</div>
    </div>
  );
  const save = async () => {
    setSaving(true);
    setError(null);
    const r = await addMedicine({ name, icon: "💊", waitMinutes: wait, maxPerDay: most, amounts });
    setSaving(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    onClose();
    router.refresh();
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 py-1">
      <div className="flex min-h-12 items-center gap-3">
        <Emoji emoji="💊" className="size-10" />
        <input
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          placeholder="Medicine name"
          aria-label="Medicine name"
          className="min-h-14 min-w-0 flex-1 rounded-2xl border-2 border-frame bg-board px-4 text-[1.5rem] font-extrabold text-ink"
        />
        <button type="button" onClick={onClose} aria-label="Cancel" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-rail text-ink">
          <X size="1.25rem" weight="bold" aria-hidden />
        </button>
      </div>
      {row(
        "Quick picks",
        QUICK_PICKS.map((p) => (
          <button key={p} type="button" aria-pressed={name === p} onClick={() => setName(p)} className={chip(name === p)}>
            {p}
          </button>
        )),
      )}
      {row(
        "Wait between",
        WAITS.map((w) => (
          <button key={w.label} type="button" aria-pressed={wait === w.minutes} onClick={() => setWait(w.minutes)} className={chip(wait === w.minutes)}>
            {w.label}
          </button>
        )),
      )}
      {row(
        "Most a day",
        MOST.map((m) => (
          <button key={m.label} type="button" aria-pressed={most === m.n} onClick={() => setMost(m.n)} className={chip(most === m.n)}>
            {m.label}
          </button>
        )),
      )}
      {row(
        "How much (leave empty for anyone who doesn't take it)",
        members.map((m) => (
          <label key={m.id} className="flex min-h-[3.25rem] items-center gap-2 rounded-[0.9rem] py-1 pr-1 pl-[0.9rem] text-[1.2rem] font-bold text-ink" style={{ background: soft(m.colour) }}>
            <span aria-hidden className="size-3 rounded-full" style={{ background: strong(m.colour) }} />
            {m.name}
            <input
              value={amounts[m.id] ?? ""}
              maxLength={20}
              onChange={(e) => setAmounts((a) => ({ ...a, [m.id]: e.target.value }))}
              placeholder="10 ml"
              aria-label={`How much for ${m.name}`}
              className="tabular min-h-[2.75rem] w-[6.5rem] rounded-[0.6rem] bg-board px-2 text-center font-extrabold"
            />
          </label>
        )),
      )}
      <span className="flex-1" />
      {error ? <p role="alert" className="text-[1.125rem] font-bold text-danger">{error}</p> : null}
      <button type="button" disabled={saving} onClick={save} className="flex min-h-16 shrink-0 items-center justify-center rounded-2xl bg-ink text-[1.3rem] font-extrabold text-board disabled:opacity-60">
        {name.trim() ? `Add ${name.trim()}` : "Add medicine"}
      </button>
    </div>
  );
}
