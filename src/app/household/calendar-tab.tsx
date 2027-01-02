"use client";

import { useState } from "react";
import { CalendarBlank, CaretLeft, CaretRight, Confetti, EyeSlash, SquaresFour } from "@phosphor-icons/react";
import { SoftLink, Toggle, fieldLabelClass, secondaryActionClass } from "@/components/ui";
import { TimeField } from "@/components/touch-pickers";
import { FIXED_BOXES, type PanelBox } from "@/lib/panel-boxes";
import type { SettingsDraft } from "./draft";
import { Field, SettingsCard, chipClass } from "./fields";

/*
 * Settings › Calendar (Settings cleanup, 2026-12-30): how the calendar
 * screens look, the holiday look, and the Today panel's boxes in the order
 * the panel's arrows go through them (Connor: "set order").
 */

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** A time field a little smaller than other fields, so it fits beside the weekdays. */
const timePickClass = "px-3! text-[1.25rem]!";
const WIDGET_IDS = new Set<string>(Object.keys(FIXED_BOXES));

export function CalendarTab({ draft, set, boxes }: { draft: SettingsDraft; set: (c: Partial<SettingsDraft>) => void; boxes: PanelBox[] }) {
  return (
    <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="flex min-h-0 flex-col gap-4">
        <SettingsCard title="Calendar" icon={CalendarBlank} tint="blue">
          <div className="grid grid-cols-2 gap-x-4">
            <Field label="Week starts on">
              <Toggle label="Week starts on" value={String(draft.weekStartsOn)} onChange={(v) => set({ weekStartsOn: v === "1" ? 1 : 0 })} options={[{ value: "0", label: "Sunday" }, { value: "1", label: "Monday" }]} />
            </Field>
            <Field label="Month shows">
              <Toggle label="Month shows" value={draft.monthStyle} onChange={(monthStyle) => set({ monthStyle })} options={[{ value: "rolling", label: "Next 5 weeks" }, { value: "calendar", label: "The month" }]} />
            </Field>
          </div>
          <div className="mt-[0.6rem] grid grid-cols-[minmax(0,1fr)_10rem] gap-x-4">
            {/* The Planner's week starts on this day too (Connor, 2027-01-02: Saturday's planning includes Saturday's dinner). */}
            <Field label="Plan on (the Planner's week starts that day)">
              <Toggle label="Plan on" value={String(draft.reviewWeekday)} onChange={(v) => set({ reviewWeekday: Number(v) })} options={WEEKDAYS.map((d, i) => ({ value: String(i), label: d }))} />
            </Field>
            <Field label="At">
              <TimeField value={draft.reviewTime} onChange={(t) => set({ reviewTime: t })} step={5} aria-label="Planner time" className={timePickClass} />
            </Field>
          </div>
          <div className="mt-[0.6rem] grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-x-4">
            <Field label="Write to-dos, meals and notes in">
              <Toggle
                label="Write to-dos, meals and notes in"
                value={draft.handwriting ? "hand" : "plain"}
                onChange={(v) => set({ handwriting: v === "hand" })}
                options={[{ value: "hand", label: <span className="font-hand text-[1.35rem]">Handwriting</span> }, { value: "plain", label: "Plain letters" }]}
              />
            </Field>
            <Field label="Habits show as">
              <Toggle label="Habits show as" value={draft.habitsView} onChange={(habitsView) => set({ habitsView })} options={[{ value: "lines", label: "Lines" }, { value: "rings", label: "Rings" }]} />
            </Field>
          </div>
        </SettingsCard>

        <SettingsCard title="Holidays" icon={Confetti} tint="pink" className="lg:flex-1">
          <Field label="Holiday colours and pictures">
            <Toggle label="Holiday colours and pictures" value={draft.holidayThemes ? "on" : "off"} onChange={(v) => set({ holidayThemes: v === "on" })} options={[{ value: "on", label: "On" }, { value: "off", label: "Off" }]} />
          </Field>
          {/* Holidays and event templates are managed here, not on the calendar (Connor, 2026-11-16). */}
          <div className="mt-auto flex items-center gap-3 pt-[0.8rem]">
            <SoftLink href="/holidays">Holidays and birthdays</SoftLink>
            <SoftLink href="/templates">Event templates</SoftLink>
          </div>
        </SettingsCard>
      </div>

      <PanelOrder value={draft.panelBoxes} onChange={(panelBoxes) => set({ panelBoxes })} boxes={boxes} />
    </div>
  );
}

/**
 * The Today panel's boxes: the shown ones in their order (tap one, then
 * move it earlier or later, or hide it), and the hidden ones to tap in,
 * widgets apart from lists. A box tapped in goes last.
 */
function PanelOrder({ value, onChange, boxes }: { value: string[]; onChange: (v: string[]) => void; boxes: PanelBox[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const nameOf = new Map(boxes.map((b) => [b.id, b.name]));
  const shown = value.filter((id) => nameOf.has(id));
  const hidden = boxes.filter((b) => !shown.includes(b.id));
  const at = picked ? shown.indexOf(picked) : -1;

  const move = (by: -1 | 1) => {
    const to = at + by;
    if (at < 0 || to < 0 || to >= shown.length) return;
    const next = [...shown];
    [next[at], next[to]] = [next[to], next[at]];
    onChange(next);
  };
  const hide = () => {
    if (at < 0 || shown.length <= 1) return;
    onChange(shown.filter((id) => id !== picked));
    setPicked(null);
  };
  const hiddenRow = (label: string, row: PanelBox[]) =>
    row.length ? (
      <div className="flex flex-col gap-[0.35rem]">
        <span className={fieldLabelClass}>{label}</span>
        <div className="flex flex-wrap gap-[0.45rem]">
          {row.map((b) => (
            <button key={b.id} type="button" onClick={() => onChange([...shown, b.id])} className={`${chipClass(false)} text-ink-muted!`}>
              + {b.name}
            </button>
          ))}
        </div>
      </div>
    ) : null;

  return (
    <SettingsCard title="Today panel" icon={SquaresFour} tint="teal">
      <p className="text-lg text-ink-muted">The panel&apos;s arrows go through these in this order. Tap one to move or hide it.</p>
      <ol aria-label="Shown on the Today panel, in order" className="mt-[0.6rem] flex flex-wrap gap-[0.45rem]">
        {shown.map((id, i) => (
          <li key={id}>
            <button
              type="button"
              aria-pressed={picked === id}
              onClick={() => setPicked(picked === id ? null : id)}
              className={`${chipClass(true)} gap-2 ${picked === id ? "bg-ink! text-board!" : ""}`}
            >
              <span className={`tabular text-[1.05rem] ${picked === id ? "text-board" : "text-ink-muted"}`}>{i + 1}</span>
              {nameOf.get(id)}
            </button>
          </li>
        ))}
      </ol>
      <div className="mt-[0.8rem] flex gap-2">
        <button type="button" disabled={at <= 0} onClick={() => move(-1)} className={`${secondaryActionClass} disabled:opacity-40`}>
          <CaretLeft size="1.25rem" weight="bold" aria-hidden />
          Earlier
        </button>
        <button type="button" disabled={at < 0 || at >= shown.length - 1} onClick={() => move(1)} className={`${secondaryActionClass} disabled:opacity-40`}>
          Later
          <CaretRight size="1.25rem" weight="bold" aria-hidden />
        </button>
        <button type="button" disabled={at < 0 || shown.length <= 1} onClick={hide} className={`${secondaryActionClass} disabled:opacity-40`}>
          <EyeSlash size="1.25rem" weight="bold" aria-hidden />
          Hide
        </button>
      </div>
      <div className="mt-auto flex flex-col gap-[0.6rem] border-t border-frame pt-[0.8rem]">
        {hidden.length === 0 ? <p className="text-lg text-ink-muted">Everything is on the panel.</p> : null}
        {hiddenRow("Not shown: widgets", hidden.filter((b) => WIDGET_IDS.has(b.id)))}
        {hiddenRow("Not shown: lists", hidden.filter((b) => !WIDGET_IDS.has(b.id)))}
      </div>
    </SettingsCard>
  );
}
