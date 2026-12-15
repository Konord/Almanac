"use client";

import { Pager } from "@/components/pager";
import { useEffect, useRef, useState } from "react";
import { MagnifyingGlass, X } from "@phosphor-icons/react";
import { EMOJI_GROUPS, emojiChoice, emojiImage, emojiPage, eventEmoji, searchEmoji, suggestEmoji, usedMost, type EmojiChoice, type EmojiUse } from "@/lib/emoji";
import { emojiHistory } from "./emoji-actions";

/** How many pictures fit on one page without scrolling (6 rows of 7). */
const PER_PAGE = 42;

/** The opening tab: two rows of suggestions for the name, then three rows of the household's most used. */
const SUGGESTED = 14;
const USED_MOST = 21;

/** Pictures picked on this screen, newest first, so a new favourite shows up before it's even saved. */
const RECENT_KEY = "almanac:emoji-recent";
function readRecent(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((e): e is string => typeof e === "string") : [];
  } catch {
    return [];
  }
}
function rememberPick(emoji: string) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([emoji, ...readRecent()].slice(0, 40)));
  } catch {
    // Private browsing or full storage: Used most just won't know about this pick.
  }
}

/** What the household has used, kept between openings so the picker shows it straight away. */
let lastHistory: EmojiUse[] = [];

/** The tabs: suggestions for the name, then each group, each shown by a picture. */
const TABS: { label: string; emoji: string }[] = [
  { label: "Ideas", emoji: "✨" },
  ...EMOJI_GROUPS.map((label, i) => ({ label, emoji: ["😀", "🧑", "🐶", "🍎", "⚽", "🏡", "💡", "✅"][i] })),
];

function Picture({ emoji, className }: { emoji: string; className: string }) {
  const src = emojiImage(emoji);
  // eslint-disable-next-line @next/next/no-img-element -- small local pictures
  return src ? <img src={src} alt="" aria-hidden draggable={false} className={className} /> : <span className={className}>{emoji}</span>;
}

/**
 * The picture for an event. Shows the chosen picture (or the one Almanac
 * guesses from the name) as a big button; tapping it opens a picker with
 * suggestions for the name and a search box. Sends "icon" with the form
 * (blank = let Almanac guess).
 */
export function EmojiPicker({
  initial,
  nameField = "title",
  letter = false,
  fullScreen = false,
  onChange,
  nameText,
  fieldName = "icon",
  label,
  className = "",
  fallback,
  bare = false,
}: {
  /** Pictures only, no names under them (a phone's narrow screen). */
  bare?: boolean;
  initial?: string;
  /** For screens that keep their own changes (no form): called with each pick. */
  onChange?: (emoji: string) => void;
  /** The name to suggest pictures for, when there's no form field to follow. */
  nameText?: string;
  /** The form field the picture is sent as (empty: none). */
  fieldName?: string;
  /** What the button says to screen readers, e.g. "Picture for Brush teeth". */
  label?: string;
  /** Extra classes for the button, e.g. a smaller size. */
  className?: string;
  /** The form field holding the name, for suggestions. */
  nameField?: string;
  /** For a person: with no picture they show the first letter of their name, not a guess. */
  letter?: boolean;
  /** Cover the whole screen instead of just the card it sits in. */
  fullScreen?: boolean;
  /** With no picture and no good guess from the name: show this (the same as the list it's in). */
  fallback?: string;
}) {
  const [icon, setIcon] = useState(initial ?? "");
  const [open, setOpen] = useState(false);
  const [formTitle, setTitle] = useState("");
  const title = nameText ?? formTitle;
  const [query, setQuery] = useState("");
  /** 0 = Suggested, then 1 + the group number. */
  const [tab, setTab] = useState(0);
  const [page, setPage] = useState(0);
  const marker = useRef<HTMLInputElement>(null);
  const [history, setHistory] = useState<EmojiUse[]>(lastHistory);
  const [recent, setRecent] = useState<string[]>([]);

  // On opening: the household's pictures, fresh from the database (the last ones show meanwhile).
  useEffect(() => {
    if (!open) return;
    let live = true;
    emojiHistory()
      .then((uses) => {
        lastHistory = uses;
        if (live) setHistory(uses);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [open]);

  // Follow the name typed in the same form, for the guess and the suggestions.
  useEffect(() => {
    if (nameText !== undefined) return;
    const form = marker.current?.form;
    const field = form?.elements.namedItem(nameField) as HTMLInputElement | null;
    if (!field) return;
    const read = () => setTitle(field.value);
    read();
    field.addEventListener("input", read);
    return () => field.removeEventListener("input", read);
  }, [nameField, nameText]);

  const shown = icon || eventEmoji(null, title, fallback);
  const pick = (emoji: string) => {
    setIcon(emoji);
    onChange?.(emoji);
    if (emoji) rememberPick(emoji);
    setOpen(false);
    setQuery("");
    setTab(0);
    setPage(0);
  };

  // What the grid shows: search results, a tab's page, or nothing (Suggested has its own).
  const q = query.trim();
  const found = q ? searchEmoji(q, 10_000) : null;
  const browsing = found ? null : tab > 0 ? emojiPage(tab - 1, page, PER_PAGE) : null;
  const pages = found ? Math.max(1, Math.ceil(found.length / PER_PAGE)) : (browsing?.pages ?? 1);
  const shownPage = Math.min(page, pages - 1);

  return (
    <>
      <input ref={marker} type="hidden" name={fieldName || undefined} value={icon} />
      <button
        type="button"
        onClick={() => {
          setRecent(readRecent());
          setOpen(true);
        }}
        aria-label={label ?? (icon ? "Change the picture" : letter ? "Pick a picture (showing the first letter for now)" : "Pick a picture (Almanac is guessing one from the name)")}
        className={`flex size-[var(--touch-target)] shrink-0 items-center justify-center self-end rounded-[var(--radius)] border-2 border-frame bg-board hover:border-ink ${className}`}
      >
        {letter && !icon ? (
          <span className="text-2xl font-extrabold text-ink-muted">{[...title.trim()][0]?.toUpperCase() ?? "?"}</span>
        ) : (
          <Picture emoji={shown} className={`size-9 ${icon ? "" : "opacity-60"}`} />
        )}
      </button>

      {open ? (
        <div role="dialog" aria-label="Pick a picture" className={`${fullScreen ? "fixed inset-y-0 right-0 z-50 w-full max-w-[46rem] shadow-2xl" : "absolute inset-0 z-20"} flex flex-col gap-4 bg-board ${bare ? "px-4 py-4" : "px-8 py-6"}`}>
          <div className="flex items-center gap-3">
            <h3 className="flex-1 text-2xl font-extrabold text-ink">Pick a picture</h3>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="flex size-[var(--touch-target)] items-center justify-center rounded-full bg-rail text-ink"
            >
              <X size="1.5rem" weight="bold" aria-hidden />
            </button>
          </div>

          <label className="flex min-h-[var(--touch-target)] items-center gap-3 rounded-[var(--radius)] border-2 border-frame px-4 focus-within:border-accent">
            <MagnifyingGlass size="1.5rem" aria-hidden className="text-ink-muted" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Search"
              className="min-w-0 flex-1 bg-transparent text-lg text-ink outline-none"
              autoFocus
            />
          </label>

          <div role="tablist" className="flex shrink-0 gap-1 rounded-[var(--radius)] bg-rail p-1">
            {TABS.map((t, i) => (
              <button
                key={t.label}
                type="button"
                role="tab"
                aria-selected={!q && tab === i}
                onClick={() => {
                  setTab(i);
                  setPage(0);
                  setQuery("");
                }}
                className={`flex min-h-[var(--touch-target)] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[calc(var(--radius)-0.25rem)] py-1 ${
                  !q && tab === i ? "bg-board text-ink shadow-sm" : "text-ink-muted hover:text-ink"
                }`}
              >
                <Picture emoji={t.emoji} className="size-7" />
                {bare ? null : <span className="w-full truncate text-center text-xs font-bold">{t.label}</span>}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1">
            {found ? (
              <Grid
                label={`Matching "${q}"`}
                choices={found.slice(shownPage * PER_PAGE, (shownPage + 1) * PER_PAGE)}
                bare={bare}
                current={icon}
                onPick={pick}
                empty="Nothing found"
              />
            ) : browsing ? (
              <Grid label={EMOJI_GROUPS[tab - 1]} choices={browsing.choices} current={icon} onPick={pick} bare={bare} />
            ) : (
              <div className="flex flex-col gap-3">
                <Grid
                  label={title.trim() ? `Suggested for "${title.trim()}"` : "Suggested"}
                  choices={suggestEmoji(title, SUGGESTED, history)}
                  current={icon}
                  onPick={pick}
                  showWhy
                  bare={bare}
                />
                <Grid
                  label="Used most"
                  choices={usedMost(history, recent, USED_MOST).flatMap((e) => emojiChoice(e) ?? [])}
                  current={icon}
                  onPick={pick}
                  bare={bare}
                  empty="The pictures you use most will show here."
                />
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={() => pick("")}
              className={`inline-flex min-h-[var(--touch-target)] items-center gap-2 rounded-[var(--radius)] px-5 text-lg font-bold ${
                icon ? "bg-rail text-ink" : "bg-ink text-board"
              }`}
            >
              {letter ? (
                <>No picture, just the letter</>
              ) : (
                <>
                  <Picture emoji={eventEmoji(null, title)} className="size-7" />
                  Let Almanac pick from the name
                </>
              )}
            </button>
            {pages > 1 ? (
              <Pager page={shownPage} pages={pages} onPage={setPage} className="ml-auto" />
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

function Grid({
  label,
  choices,
  current,
  onPick,
  showWhy = false,
  empty,
  bare = false,
}: {
  bare?: boolean;
  label: string;
  choices: (EmojiChoice & { why?: string })[];
  current: string;
  onPick: (emoji: string) => void;
  showWhy?: boolean;
  empty?: string;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h4 className="text-base font-bold text-ink">{label}</h4>
      {choices.length === 0 ? <p className="text-lg text-ink-muted">{empty}</p> : null}
      <div className="grid grid-cols-7 gap-1.5">
        {choices.map((c) => (
          <button
            key={c.emoji}
            type="button"
            onClick={() => onPick(c.emoji)}
            aria-pressed={current === c.emoji}
            title={c.name}
            className={`flex min-w-0 flex-col items-center gap-1 rounded-[var(--radius)] border-2 px-1 py-1.5 ${
              current === c.emoji ? "border-ink bg-rail" : "border-transparent hover:bg-rail"
            }`}
          >
            <Picture emoji={c.emoji} className="size-10" />
            {bare ? null : <span className="line-clamp-2 min-h-[2lh] w-full text-center text-xs leading-tight break-words text-ink-soft">{showWhy && c.why && c.why !== "everyday" ? c.why : c.name}</span>}
          </button>
        ))}
      </div>
    </section>
  );
}
