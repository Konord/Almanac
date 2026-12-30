"use client";

import { useState, useTransition } from "react";
import { Check } from "@phosphor-icons/react";
import { sfx } from "@/lib/sfx";
import { lastOpenRow } from "./list-row";

/*
 * A Daily List row shared by several people (Connor, 2026-12-23): the same
 * routine step at the same time shows once, with a tick circle per person
 * in their colour, instead of one row each. Tapping a circle ticks that
 * person; the row stays while anyone still has it to do.
 */

export type PersonTick = {
  key: string;
  name: string;
  /** The person's strong colour (a CSS value). */
  colour: string;
  action: (formData: FormData) => Promise<void>;
  fields: [string, string][];
};

export function PersonTicks({ title, people }: { title: string; people: PersonTick[] }) {
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [, startTransition] = useTransition();
  const tap = (p: PersonTick, button: HTMLElement) => {
    if (ticked.has(p.key)) return;
    // A pencil scratch for each person; the flourish when the last person finishes the list's last row.
    sfx("cross");
    if (ticked.size === people.length - 1 && lastOpenRow(button)) sfx("done", { delay: 0.3 });
    setTicked((s) => new Set(s).add(p.key));
    const data = new FormData();
    for (const [name, value] of p.fields) data.append(name, value);
    startTransition(async () => {
      await p.action(data);
    });
  };
  return (
    <span data-ticks-open={ticked.size < people.length} className="flex shrink-0 items-center">
      {people.map((p) => {
        const on = ticked.has(p.key);
        return (
          <button
            key={p.key}
            type="button"
            onClick={(e) => tap(p, e.currentTarget)}
            aria-label={`Tick off ${title} for ${p.name}`}
            aria-pressed={on}
            className="flex size-12 shrink-0 items-center justify-center"
          >
            <span
              className="flex size-10 items-center justify-center rounded-full border-[0.2rem] text-white"
              style={{ borderColor: p.colour, background: on ? p.colour : undefined }}
            >
              {on ? <Check size="1.5rem" weight="bold" aria-hidden /> : null}
            </span>
          </button>
        );
      })}
    </span>
  );
}
