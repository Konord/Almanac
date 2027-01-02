"use client";

import { useEffect, useState, useTransition } from "react";
import { Plus, X } from "@phosphor-icons/react";
import { Pager } from "@/components/pager";
import { Emoji, editorInputClass, primaryActionClass } from "@/components/ui";
import { addStaple, readStaples, setStaple, type Staple } from "./staples";

/*
 * Staples (Connor, 2027-01-02): the things always in the house that a
 * recipe never puts on the grocery list. Tap one to take it off the
 * staples; type a name to add one. A starter list (salt, pepper, oils,
 * vinegars, ketchup, mustard, baking things, dried spices) is already
 * marked. Nothing scrolls: the list fills columns and pages.
 */

const COLUMNS = 5;
const ROWS = 11;

export function StaplesSheet({ onClose, onChange }: { onClose: () => void; onChange?: (ids: string[]) => void }) {
  const [staples, setStaples] = useState<Staple[] | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [busy, start] = useTransition();

  const use = (result: Awaited<ReturnType<typeof readStaples>>) => {
    if (!result.ok) return setError(result.error);
    setError(null);
    setStaples(result.staples);
    onChange?.(result.staples.map((s) => s.id));
  };
  useEffect(() => {
    let live = true;
    void readStaples().then((r) => {
      if (live) use(r);
    });
    return () => {
      live = false;
    };
    // Read once when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const perPage = COLUMNS * ROWS;
  const pages = Math.max(1, Math.ceil((staples?.length ?? 0) / perPage));
  const p = Math.min(page, pages - 1);
  const shown = (staples ?? []).slice(p * perPage, (p + 1) * perPage);

  const add = () => {
    const clean = name.trim();
    if (!clean) return;
    start(async () => {
      const result = await addStaple(clean);
      use(result);
      if (result.ok) setName("");
    });
  };

  return (
    <>
      <button type="button" aria-label="Close staples" onClick={onClose} className="fixed inset-0 z-[60] bg-[rgb(35_38_43/0.18)]" />
      <div
        role="dialog"
        aria-label="Staples"
        className="fixed inset-x-[5rem] top-[3rem] bottom-[4rem] z-[60] flex flex-col gap-[0.9rem] rounded-[1.875rem] bg-board px-[1.6rem] pt-[1.35rem] pb-[1.25rem] shadow-[0_0_2.5rem_rgb(30_35_45/0.25)]"
      >
        <div className="flex shrink-0 items-start gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-[2.25rem] leading-none font-extrabold tracking-[-0.03em] text-ink">Staples</h2>
            <p className="mt-1 text-[1.35rem] font-bold text-ink-soft">Always in the house. Recipes never put these on the grocery list. Tap one to take it off.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex size-[var(--touch-target)] shrink-0 items-center justify-center rounded-full bg-panel text-ink">
            <X size="1.5rem" weight="bold" aria-hidden />
          </button>
        </div>

        <form
          className="flex shrink-0 items-center gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            placeholder="Add a staple (garlic salt, rice…)"
            aria-label="Add a staple"
            className={`${editorInputClass} max-w-[34rem] flex-1`}
          />
          <button type="submit" disabled={busy || !name.trim()} className={`${primaryActionClass} disabled:opacity-50`}>
            <Plus size="1.25rem" weight="bold" aria-hidden />
            Add
          </button>
          <span className="flex-1" />
          {error ? (
            <span role="alert" className="line-clamp-2 max-w-[30rem] text-right text-[1.15rem] leading-tight font-bold text-danger">
              {error}
            </span>
          ) : null}
          <span className="tabular text-[1.35rem] font-extrabold text-ink">{staples ? `${staples.length} staples` : "…"}</span>
        </form>

        <ul className="grid min-h-0 flex-1 content-start gap-x-[1.2rem]" style={{ gridTemplateColumns: `repeat(${COLUMNS}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${ROWS}, auto)`, gridAutoFlow: "column" }}>
          {shown.map((s) => (
            <li key={s.id} className="border-b border-frame">
              <button
                type="button"
                disabled={busy}
                onClick={() => start(async () => use(await setStaple(s.id, false)))}
                aria-label={`Take ${s.name} off the staples`}
                className="flex min-h-[3.5rem] w-full min-w-0 items-center gap-[0.6rem] text-left"
              >
                {s.icon ? <Emoji emoji={s.icon} className="size-[2rem] shrink-0" /> : null}
                <span className="min-w-0 flex-1 truncate text-[1.35rem] font-bold text-ink">{s.name}</span>
                <X size="1.2rem" weight="bold" aria-hidden className="shrink-0 text-ink-muted" />
              </button>
            </li>
          ))}
        </ul>

        <div className="flex shrink-0 items-center justify-end gap-3">
          {pages > 1 ? <Pager page={p} pages={pages} onPage={setPage} /> : null}
          <button type="button" onClick={onClose} className={primaryActionClass}>
            Done
          </button>
        </div>
      </div>
    </>
  );
}
