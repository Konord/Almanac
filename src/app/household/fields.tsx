"use client";

import type { ReactNode } from "react";
import type { Icon } from "@phosphor-icons/react";
import { Card, fieldLabelClass } from "@/components/ui";

/*
 * Small building blocks for the Settings tabs, in the Glance look
 * (g-final-settings.html): a white card with a printed title, a muted
 * label above each field, and chips for a choice of many.
 */

/**
 * A Settings card: the same icon card as the rest of the app (Card), so
 * every Settings tab looks alike (Settings cleanup, 2026-12-30).
 */
export function SettingsCard({ title, icon, tint, aside, children, className = "" }: { title: ReactNode; icon?: Icon; tint?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card title={title} icon={icon} tint={tint} aside={aside} className={className}>
      {children}
    </Card>
  );
}

/** The small row of sub-tabs inside a Settings tab (Screen saver, Display, Connected), with room for one button at the right. */
export function SubTabs<T extends string>({ label, tabs, value, onChange, aside }: { label: string; tabs: readonly { id: T; label: string; icon: Icon }[]; value: T; onChange: (v: T) => void; aside?: ReactNode }) {
  return (
    <div className="flex shrink-0 items-center gap-3">
      <nav aria-label={label} className="flex gap-1 rounded-2xl bg-panel p-1.25">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            aria-pressed={value === t.id}
            className={`flex min-h-[var(--touch-target)] items-center gap-2 rounded-xl px-5 text-lg font-bold ${value === t.id ? "bg-board text-ink shadow-[0_1px_3px_rgba(30,35,45,0.12)]" : "text-ink-muted"}`}
          >
            <t.icon size="1.375rem" aria-hidden />
            {t.label}
          </button>
        ))}
      </nav>
      {aside}
    </div>
  );
}

/** A labelled field (the mock's `.field`): muted label on top, the control under it. */
export function Field({ label, children, className = "" }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`flex min-w-0 flex-col gap-[0.35rem] ${className}`}>
      <span className={fieldLabelClass}>{label}</span>
      {children}
    </div>
  );
}

/** One tap choices as chips (the mock's `.boxes`), for when there are too many for a Toggle. */
export function Choice<T extends string | number>({ label, options, value, onChange }: { label: string; options: readonly { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-[0.35rem]">
      <legend className={`mb-[0.35rem] ${fieldLabelClass}`}>{label}</legend>
      <div className="flex flex-wrap gap-[0.45rem]">
        {options.map((o) => (
          <button key={String(o.value)} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)} className={chipClass(o.value === value)}>
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** An on/off chip (Today panel boxes, Choice). */
export function chipClass(on: boolean): string {
  return `flex min-h-12 items-center rounded-full border-2 px-4 text-[1.25rem] font-bold text-ink ${on ? "border-ink bg-rail" : "border-frame bg-board"}`;
}
