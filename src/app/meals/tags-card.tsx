"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash, X } from "@phosphor-icons/react";
import { Pager } from "@/components/pager";
import { Emoji, secondaryActionClass } from "@/components/ui";
import { EmojiPicker } from "@/components/emoji-picker";
import { LeaveDialog, SaveButton } from "@/components/unsaved-changes";
import { newId } from "@/lib/ids";
import { saveTags, type TagChanges } from "./tag-actions";

/*
 * Edit tags (Connor, 2026-12-15): the tags dishes carry (Tacos, Meat &
 * potatoes, Quick…), which the Planner filters mains by and usual days
 * point at. Kept here since the Menu tab went. Tap a tag to rename it or
 * change its picture; + Tag adds one; one Save for the whole card.
 */

export type EditableTag = { id: string; name: string; icon: string | null; isLeftovers: boolean };

/** 4 across, 3 down; the last page keeps a spot for + Tag. */
const PER_PAGE = 12;

export function TagsCard({ tags, counts, closeHref }: { tags: EditableTag[]; counts: Record<string, number>; closeHref: string }) {
  const router = useRouter();
  const [draft, setDraft] = useState<EditableTag[]>(tags);
  const [open, setOpen] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(tags);

  // Leftovers is the blank meal, not a tag dishes carry: it sits last.
  const ordered = [...draft.filter((t) => !t.isLeftovers), ...draft.filter((t) => t.isLeftovers)];
  const pages = Math.max(1, Math.ceil((ordered.length + 1) / PER_PAGE));
  const p = Math.min(page, pages - 1);
  const shown = ordered.slice(p * PER_PAGE, (p + 1) * PER_PAGE);
  const editing = draft.find((t) => t.id === open) ?? null;

  const change = (id: string, patch: Partial<EditableTag>) => {
    setError(null);
    setDraft((d) => d.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };
  const add = () => {
    const id = `new-${newId()}`;
    setError(null);
    setDraft((d) => [...d, { id, name: "", icon: null, isLeftovers: false }]);
    setOpen(id);
    setPage(Math.floor(draft.filter((t) => !t.isLeftovers).length / PER_PAGE));
  };
  const remove = (id: string) => {
    setError(null);
    setDraft((d) => d.filter((t) => t.id !== id));
    setOpen(null);
  };
  const undo = () => {
    setDraft(tags);
    setOpen(null);
    setError(null);
  };
  const close = () => router.replace(closeHref, { scroll: false });

  const save = async (thenClose: boolean) => {
    const changes: TagChanges = {};
    const before = new Map(tags.map((t) => [t.id, t]));
    for (const t of draft) {
      const was = before.get(t.id);
      if (!was || was.name !== t.name || was.icon !== t.icon) changes[t.id] = { name: t.name, icon: t.icon };
    }
    for (const t of tags) if (!draft.some((d) => d.id === t.id)) changes[t.id] = null;
    setSaving(true);
    const result = await saveTags(changes);
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      setClosing(false);
      return;
    }
    setOpen(null);
    if (thenClose) close();
    else router.refresh();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 lg:p-8">
      <button type="button" aria-label="Close" onClick={() => (dirty ? setClosing(true) : close())} className="absolute inset-0 bg-[rgb(35_38_43/0.18)]" />
      <section role="dialog" aria-label="Tags" className="relative flex h-[44rem] max-h-full w-full max-w-[60rem] flex-col overflow-hidden rounded-[var(--radius-dialog)] bg-board shadow-dialog">
        <div className="flex shrink-0 items-center gap-4 px-[1.65rem] pt-6 pb-2">
          <Emoji emoji="🏷️" className="size-12" />
          <h2 className="min-w-0 flex-1 truncate text-[2.25rem] leading-none font-extrabold tracking-[-0.03em] text-ink">Tags</h2>
          <SaveButton dirty={dirty} saving={saving} error={error} onSave={() => save(false)} onUndo={undo} />
          <button
            type="button"
            aria-label="Close"
            onClick={() => (dirty ? setClosing(true) : close())}
            className="flex size-[var(--touch-target)] shrink-0 items-center justify-center rounded-full bg-panel text-ink"
          >
            <X size="1.5rem" weight="bold" aria-hidden />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden px-[1.65rem] pt-3 pb-[1.4rem]">
          <div className="grid min-h-0 flex-1 grid-cols-4 grid-rows-3 gap-3">
            {shown.map((t) => {
              const on = t.id === open;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setOpen(on ? null : t.id)}
                  aria-pressed={on}
                  className={`flex min-h-0 min-w-0 flex-col items-center justify-center gap-1 rounded-[var(--radius-card)] border-2 px-2 text-center ${on ? "border-ink bg-rail" : t.isLeftovers ? "border-dashed border-frame bg-board" : "border-frame bg-board hover:bg-rail"}`}
                >
                  <Emoji emoji={t.icon ?? "🏷️"} className="size-12" />
                  <span className="line-clamp-1 text-[1.35rem] leading-tight font-extrabold text-ink">{t.name || "No name"}</span>
                  <span className="text-base font-bold text-ink-muted">{t.isLeftovers ? "No dishes" : `${counts[t.id] ?? 0} dishes`}</span>
                </button>
              );
            })}
            {p === pages - 1 ? (
              <button type="button" onClick={add} className="flex min-h-0 flex-col items-center justify-center gap-1 rounded-[var(--radius-card)] border-2 border-dashed border-frame text-[1.35rem] font-bold text-ink-soft hover:bg-rail">
                <Plus size="2rem" weight="bold" aria-hidden />
                Tag
              </button>
            ) : null}
          </div>

          <div className="flex min-h-[4.5rem] shrink-0 items-center gap-3">
            {editing ? (
              <>
                <EmojiPicker
                  key={editing.id}
                  initial={editing.icon ?? ""}
                  fieldName=""
                  nameText={editing.name}
                  onChange={(icon) => change(editing.id, { icon: icon || null })}
                  label={`Picture for ${editing.name || "this tag"}`}
                  className="size-12! self-center!"
                  fullScreen
                />
                <input
                  value={editing.name}
                  onChange={(e) => change(editing.id, { name: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") setOpen(null);
                  }}
                  maxLength={40}
                  aria-label="Tag name"
                  placeholder="Name"
                  autoFocus
                  className="h-12 min-w-0 flex-1 rounded-[var(--radius-small)] border-2 border-frame bg-board px-3 text-[1.5rem] font-extrabold text-ink outline-none focus:border-ink"
                />
                {editing.isLeftovers ? (
                  <span className="px-1 text-base font-bold text-ink-muted">Leftovers stays</span>
                ) : (
                  <button type="button" onClick={() => remove(editing.id)} className="flex min-h-12 items-center gap-1.5 rounded-[var(--radius-small)] px-3 text-lg font-bold text-danger hover:bg-rail">
                    <Trash size="1.25rem" aria-hidden />
                    Remove
                  </button>
                )}
              </>
            ) : (
              <div className="flex-1" />
            )}
            <Pager page={p} pages={pages} onPage={setPage} />
            {editing ? (
              <button type="button" onClick={() => setOpen(null)} className={secondaryActionClass}>
                Done
              </button>
            ) : null}
          </div>
        </div>
      </section>
      {closing ? <LeaveDialog what="some tags" saving={saving} onSave={() => save(true)} onStay={() => setClosing(false)} onLeave={close} /> : null}
    </div>
  );
}
