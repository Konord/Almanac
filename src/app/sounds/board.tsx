"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { ArrowCounterClockwise } from "@phosphor-icons/react";
import { ListRow } from "@/components/list-row";
import { Button, Card } from "@/components/ui";
import { hand } from "@/lib/colours";
import { loadSound, playSound } from "@/lib/sound-player";
import { LETTERS, MOMENTS, candidateUrl, type Moment } from "./candidates";

/** Picks are kept on this screen, so they're still lit after a restart. */
const STORE = "almanac.sound-picks";
/** The cross-off line: 400 ms to draw, then a 180 ms hold (list-row.tsx). */
const AFTER_STROKE = 0.58;

const TODOS: { title: string; colour: string | null }[] = [
  { title: "Water the plants", colour: "blue" },
  { title: "Take out the recycling", colour: "pink" },
  { title: "Pack the swim bag", colour: "teal" },
  { title: "Call the dentist", colour: null },
  { title: "Return library books", colour: "purple" },
  { title: "Feed the cat", colour: "orange" },
];

type Picks = Record<string, number>;

// The picks live in the browser's storage; the board listens for changes.
const NO_PICKS: Picks = {};
let cache: { raw: string | null; picks: Picks } = { raw: null, picks: NO_PICKS };
const listeners = new Set<() => void>();

function readPicks(): Picks {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORE);
  } catch {
    // Private mode: nothing is remembered.
  }
  if (raw === cache.raw) return cache.picks;
  let picks = NO_PICKS;
  try {
    const saved: unknown = JSON.parse(raw ?? "{}");
    if (saved && typeof saved === "object" && !Array.isArray(saved)) picks = saved as Picks;
  } catch {
    // Not ours: start afresh.
  }
  cache = { raw, picks };
  return picks;
}

function writePick(moment: string, index: number) {
  const raw = JSON.stringify({ ...readPicks(), [moment]: index });
  try {
    localStorage.setItem(STORE, raw);
  } catch {
    cache = { raw: cache.raw, picks: JSON.parse(raw) as Picks };
  }
  listeners.forEach((tell) => tell());
}

function listen(tell: () => void) {
  listeners.add(tell);
  return () => void listeners.delete(tell);
}

function ring(moment: Moment, index: number, delay = 0) {
  const url = candidateUrl(moment.id, index);
  const times = moment.rings?.times ?? 1;
  for (let i = 0; i < times; i++) playSound(url, { volume: moment.volume, delay: delay + i * (moment.rings?.gap ?? 0) });
}

export function SoundBoard() {
  const picks = useSyncExternalStore(listen, readPicks, () => NO_PICKS);
  const [left, setLeft] = useState(TODOS.map((_, i) => i));
  const leftNow = useRef(left.length);

  // Fetch every sound up front, so the first tap on each is instant.
  useEffect(() => {
    for (const m of MOMENTS) m.choices.forEach((_, i) => void loadSound(candidateUrl(m.id, i)));
  }, []);

  const pick = (moment: Moment, index: number) => {
    ring(moment, index);
    writePick(moment.id, index);
  };

  const cross = MOMENTS[0];
  const finish = MOMENTS[1];

  /** A tick on the test list: the pencil now, and the flourish after the line if it was the last one. */
  const onTick = (event: MouseEvent<HTMLDivElement>) => {
    if (!(event.target as HTMLElement).closest("button[aria-pressed]")) return;
    // A little different every time, so ten ticks in a row don't sound stamped out.
    playSound(candidateUrl(cross.id, picks.cross ?? 0), { volume: cross.volume * (0.85 + Math.random() * 0.15), rate: 0.94 + Math.random() * 0.12 });
    leftNow.current -= 1;
    if (leftNow.current === 0) ring(finish, picks.finish ?? 0, AFTER_STROKE);
  };

  const reset = () => {
    leftNow.current = TODOS.length;
    setLeft(TODOS.map((_, i) => i));
  };

  const chosen = MOMENTS.filter((m) => picks[m.id] !== undefined);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 lg:flex-row">
      <Card className="lg:flex-[1.9]">
        <div className="flex min-h-0 flex-1 flex-col justify-between gap-2">
          {MOMENTS.map((m) => (
            <div key={m.id} className="flex min-w-0 items-center gap-4">
              <div className="w-[15.5rem] shrink-0">
                <div className="text-[1.5rem] leading-tight font-extrabold text-ink">{m.title}</div>
                <div className="truncate text-[1.125rem] font-bold text-ink-muted">{m.when}</div>
              </div>
              <div className="grid min-w-0 flex-1 grid-cols-5 gap-3">
                {m.choices.map((name, i) => {
                  const on = picks[m.id] === i;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => pick(m, i)}
                      aria-pressed={on}
                      className={`flex min-h-[3.75rem] min-w-0 items-center gap-3 rounded-[var(--radius)] px-3 text-left ${on ? "bg-primary text-primary-ink" : "bg-panel text-ink"}`}
                    >
                      <span className="tabular shrink-0 text-[1.75rem] leading-none font-extrabold">{LETTERS[i]}</span>
                      <span className="min-w-0 truncate text-[1.125rem] leading-tight font-bold">{name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="flex min-h-0 min-w-0 flex-col gap-5 lg:flex-1">
        <Card
          title="Try it"
          className="lg:flex-1"
          aside={
            <Button variant="secondary" onClick={reset}>
              <ArrowCounterClockwise size="1.4rem" weight="bold" aria-hidden />
              Start again
            </Button>
          }
        >
          <p className="mb-2 text-[1.125rem] font-bold text-ink-muted">Cross these off to hear your Cross off pick with the line, and All done after the last one.</p>
          <div onClickCapture={onTick}>
            {left.map((i) => (
              <ListRow
                key={i}
                title={TODOS[i].title}
                ink={hand(TODOS[i].colour)}
                tick={{ action: async () => setLeft((rows) => rows.filter((row) => row !== i)), fields: [] }}
              />
            ))}
          </div>
        </Card>
        <Card title="Your picks">
          <p className="text-[1.25rem] leading-snug font-bold text-ink">
            {chosen.length === 0 ? <span className="text-ink-muted">Nothing picked yet.</span> : chosen.map((m) => `${m.title} ${LETTERS[picks[m.id]]}`).join(" · ")}
          </p>
        </Card>
      </div>
    </div>
  );
}
