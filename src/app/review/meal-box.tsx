"use client";

import { useState, useTransition } from "react";
import { ArrowLeft, ArrowsClockwise, Plus, Trash, X } from "@phosphor-icons/react";
import { Emoji } from "@/components/ui";
import { newId } from "@/lib/ids";
import { BATCHES } from "@/lib/meals";
import { forAdding, mainDish, mainsUnder, oftenWith, type DraftDish, type PairCounts } from "@/lib/menu";
import type { DraftMeal } from "@/lib/weekly-review";
import type { ReviewData, ReviewDish } from "./data";
import { addQuickDish } from "./dish-actions";
import { Box, CloseButton, Face, Pager, Tile, type Person } from "./parts";

/*
 * The meal picker (Connor, 2026-12-15: dishes only, no meals). Tapping a
 * meal tile fills the middle of the screen.
 *
 *   1. Mains as tiles, with the tags (Tacos, Meat & potatoes…) as chips
 *      across the top. A tag's tab starts with "Pick on the day".
 *   2. The plate: the main, then whatever goes on top with + Add: no
 *      sides, a few, or another main. Sides picked with that main before
 *      come first. Each dish has ×1/×2/×3, Swap and ✕; who's eating.
 *
 * Everything goes into the Planner's draft and waits for Save, except a
 * quick new dish, which changes the dish list itself.
 */

export type MealTarget = {
  /** The meal being changed, or null for an empty tile. */
  meal: DraftMeal | null;
  date: string;
  mealTimeId: string;
  /** "Dinner · Tuesday 17" */
  where: string;
  /** Who a new meal is for: the people with this meal block that day (empty: everyone). */
  eaters: string[];
};

/** "mains": the mains as tiles, filtered by a tag ("all", or a tag's id). */
type Mode = { name: "mains"; tab: string } | { name: "plate" } | { name: "backups" };
const ALL = "all";

const BACKUPS_PER_PAGE = 11;
/** Main tiles per page: 6 across, 2 down (the last page keeps a spot for a new main). */
const MAINS_PER_PAGE = 11;
const CHIPS_PER_PAGE = 8;
const DISHES_PER_PAGE = 5;
const PICKS_PER_PAGE = 8;

export function MealBox({
  target,
  data,
  members,
  onChange,
  onRemove,
  onAddAnother,
  onClose,
}: {
  target: MealTarget;
  data: ReviewData;
  members: Person[];
  /** Saves the meal into the draft (a new one gets its id here). */
  onChange: (meal: DraftMeal) => void;
  onRemove: (mealId: string) => void;
  /** Another meal in the same meal time, for some people. */
  onAddAnother: () => void;
  onClose: () => void;
}) {
  const meal = target.meal;
  // Dishes made here (quick dishes) until the page catches up.
  const [newDishes, setNewDishes] = useState<ReviewDish[]>([]);
  const dishes = [...data.dishes, ...newDishes.filter((d) => !data.dishes.some((x) => x.id === d.id))];
  const dish = new Map(dishes.map((d) => [d.id, d]));

  const blankId = data.categories.find((c) => c.is_leftovers)?.id ?? null;
  const startMode: Mode =
    // A meal planned as just a tag ("Tacos", or a usual day) opens on that tag's tab (Connor, 2026-12-15).
    !meal ? { name: "mains", tab: ALL } : meal.dishes.length > 0 ? { name: "plate" } : meal.categoryId && meal.categoryId !== blankId ? { name: "mains", tab: meal.categoryId } : { name: "mains", tab: ALL };
  const [mode, setMode] = useState<Mode>(startMode);
  const [page, setPage] = useState(0);
  const [chipPage, setChipPage] = useState(0);
  const [adding, setAdding] = useState(false);
  const go = (m: Mode) => {
    setMode(m);
    setPage(0);
    setAdding(false);
  };

  // Leftovers isn't a tag dishes carry: it has its own chip, a plain placeholder.
  const tags = data.categories.filter((c) => !c.is_leftovers);
  const blank = blankId ? data.categories.find((c) => c.id === blankId) : undefined;
  const category = new Map(data.categories.map((c) => [c.id, c]));
  const backups = dishes.filter((r) => r.is_backup);

  const base = (): DraftMeal => meal ?? { id: `new-${newId()}`, date: target.date, mealTimeId: target.mealTimeId, categoryId: null, dishes: [], memberIds: target.eaters };

  /** Leftovers: a blank on the plan. No dishes, so no cooking, heads-ups or groceries. */
  const pickBlank = () => {
    if (!blankId) return;
    onChange({ ...base(), categoryId: blankId, dishes: [] });
    onClose();
  };

  /** A main on the plate: it replaces the main there, and anything added on top stays. */
  const pickMain = (main: ReviewDish, tagId: string | null) => {
    const now = base();
    const keepTag = now.categoryId && now.categoryId !== blankId ? now.categoryId : null;
    onChange({ ...now, categoryId: tagId ?? keepTag, dishes: [{ recipeId: main.id, batches: now.dishes[0]?.batches ?? 1 }, ...now.dishes.slice(1)] });
    go({ name: "plate" });
  };

  /** "Tacos, pick on the day": the tag goes on the plan; the main is picked later. */
  const justTag = (tagId: string) => {
    onChange({ ...base(), categoryId: tagId, dishes: [] });
    onClose();
  };

  const mainId = meal ? mainDish(meal.dishes) : null;
  const main = mainId ? dish.get(mainId) : undefined;
  const title = meal ? (main?.name ?? category.get(meal.categoryId ?? "")?.name ?? meal.name ?? "Meal") : `What's for ${target.where.split(" · ")[0].toLowerCase()}?`;
  const icon = meal ? (main?.icon ?? category.get(meal.categoryId ?? "")?.icon ?? "🍽️") : "🍽️";

  // --- The middle -----------------------------------------------------------

  let body: React.ReactNode = null;
  let pages = 1;
  if (mode.name === "mains") {
    const tab = mode.tab;
    const tabTag = tab === ALL ? undefined : category.get(tab);
    const options = mainsUnder(dishes, tabTag?.id ?? null);
    const chips = [{ id: ALL, name: "All", icon: null as string | null, count: mainsUnder(dishes, null).length }, ...tags.map((c) => ({ id: c.id, name: c.name, icon: c.icon, count: mainsUnder(dishes, c.id).length }))];
    const chipPages = Math.max(1, Math.ceil(chips.length / CHIPS_PER_PAGE));
    const chipAt = Math.min(chipPage, chipPages - 1);
    // A tag's tab starts with "pick on the day"; every last page ends with a new main.
    const tiles: React.ReactNode[] = [
      ...(tabTag
        ? [
            <button
              key="tag"
              type="button"
              onClick={() => justTag(tabTag.id)}
              aria-pressed={meal?.categoryId === tabTag.id && meal.dishes.length === 0}
              className="flex min-h-0 min-w-0 flex-col items-center justify-center gap-1.5 rounded-[1.375rem] border-[3px] border-dashed border-meal-ink bg-[color-mix(in_srgb,var(--color-meal)_40%,white)] p-3 text-center"
            >
              <Emoji emoji={tabTag.icon} className="size-14" />
              <span className="line-clamp-2 text-xl leading-tight font-extrabold text-ink">{tabTag.name}</span>
              <span className="text-base font-bold text-ink-muted">Pick on the day</span>
            </button>,
          ]
        : []),
      ...options.map((d) => <DishTile key={d.id} dish={d} on={mainId === d.id} onClick={() => pickMain(d, tabTag?.id ?? null)} />),
    ];
    pages = Math.max(1, Math.ceil((tiles.length + 1) / (MAINS_PER_PAGE + 1)));
    const at = Math.min(page, pages - 1);
    const shown = tiles.slice(at * MAINS_PER_PAGE, (at + 1) * MAINS_PER_PAGE);
    body = (
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <div className="flex shrink-0 items-center gap-2" role="group" aria-label="Tags">
          <div className="flex min-w-0 flex-1 flex-wrap gap-2">
            {chips.slice(chipAt * CHIPS_PER_PAGE, (chipAt + 1) * CHIPS_PER_PAGE).map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={tab === c.id}
                onClick={() => go({ name: "mains", tab: c.id })}
                className={`flex min-h-12 items-center gap-2 rounded-full px-4 text-[1.25rem] font-bold ${tab === c.id ? "bg-ink text-board" : "bg-rail text-ink-soft"}`}
              >
                {c.icon ? <Emoji emoji={c.icon} className="size-7" /> : null}
                <span className="max-w-[12rem] truncate">{c.name}</span>
                <span className={`tabular ${tab === c.id ? "text-board/70" : "text-ink-muted"}`}>{c.count}</span>
              </button>
            ))}
          </div>
          {/* Leftovers on every page: a plain placeholder, no dishes (Connor, 2026-12-15). */}
          {blank ? (
            <button
              type="button"
              onClick={pickBlank}
              aria-pressed={meal?.categoryId === blank.id}
              className="flex min-h-12 shrink-0 items-center gap-2 rounded-full border-2 border-dashed border-frame px-4 text-[1.25rem] font-bold text-ink-soft"
            >
              <Emoji emoji={blank.icon} className="size-7" />
              {blank.name}
            </button>
          ) : null}
          {chipPages > 1 ? <Pager page={chipAt} pages={chipPages} setPage={setChipPage} /> : null}
        </div>
        {adding ? (
          <QuickDish
            role="main"
            tagId={tabTag?.id ?? null}
            onCancel={() => setAdding(false)}
            onMade={(d) => {
              setNewDishes((x) => [...x, d]);
              pickMain(d, tabTag?.id ?? null);
            }}
          />
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-6 grid-rows-2 gap-3.5">
            {shown}
            {at === pages - 1 ? <NewTile label="New main" onClick={() => setAdding(true)} /> : null}
          </div>
        )}
      </div>
    );
  } else if (mode.name === "backups") {
    pages = Math.max(1, Math.ceil(backups.length / BACKUPS_PER_PAGE));
    const shown = backups.slice(page * BACKUPS_PER_PAGE, (page + 1) * BACKUPS_PER_PAGE);
    body = (
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-bold tracking-wide text-ink-muted uppercase">Backup meals</h3>
        {backups.length === 0 ? <p className="text-lg text-ink-muted">No backup meals yet.</p> : null}
        <div className="grid grid-cols-3 gap-3.5 sm:grid-cols-6">
          {shown.map((r) => (
            <Tile
              key={r.id}
              icon={r.icon}
              label={r.name}
              on={mainId === r.id}
              onClick={() => {
                onChange({ ...base(), categoryId: null, dishes: [{ recipeId: r.id, batches: 1 }] });
                onClose();
              }}
            />
          ))}
        </div>
      </div>
    );
  } else if (meal) {
    body = <Plate meal={meal} dishes={dishes} dish={dish} pairs={data.pairs} members={members} onChange={onChange} onDish={(d) => setNewDishes((x) => [...x, d])} onPickMain={() => go({ name: "mains", tab: meal.categoryId && meal.categoryId !== blankId ? meal.categoryId : ALL })} />;
  }

  const back =
    mode.name === "plate"
      ? { label: "Change main", to: { name: "mains", tab: meal?.categoryId && meal.categoryId !== blankId ? meal.categoryId : ALL } as Mode }
      : mode.name === "backups"
        ? { label: "Mains", to: { name: "mains", tab: ALL } as Mode }
        : null;

  return (
    <Box label={`${title}, ${target.where}`} width="w-[90rem]" onClose={onClose}>
      <div className="flex shrink-0 items-center gap-4">
        {back ? (
          <button type="button" onClick={() => go(back.to)} className="flex min-h-[var(--touch-target)] items-center gap-2 rounded-2xl bg-rail px-5 text-lg font-bold text-ink hover:bg-panel">
            <ArrowLeft size="1.25rem" weight="bold" aria-hidden />
            {back.label}
          </button>
        ) : null}
        <Emoji emoji={icon} className="size-16" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-4xl font-extrabold tracking-[-0.02em] text-ink">{title}</h2>
          <p className="text-lg font-bold text-ink-muted">{target.where}</p>
        </div>
        <CloseButton onClick={onClose} />
      </div>

      <div className={`flex min-h-0 flex-col ${mode.name === "mains" || mode.name === "plate" ? "h-[41rem]" : ""}`}>{body}</div>

      <div className="flex shrink-0 flex-wrap items-center gap-3 border-t border-frame pt-4.5">
        {/* "Use a backup meal" is hidden for now (Connor, 2026-11-10); it returns with backup meals. */}
        {meal ? (
          <button type="button" onClick={onAddAnother} className="flex min-h-[var(--touch-target)] items-center gap-2 rounded-2xl bg-rail px-5 text-lg font-bold text-ink hover:bg-panel">
            <Plus size="1.25rem" weight="bold" aria-hidden />
            Another meal for some people
          </button>
        ) : null}
        <div className="flex-1" />
        {mode.name === "plate" ? null : <Pager page={page} pages={pages} setPage={setPage} />}
        {meal ? (
          <button
            type="button"
            onClick={() => {
              onRemove(meal.id);
              onClose();
            }}
            className="flex min-h-[var(--touch-target)] items-center gap-2 rounded-2xl bg-[color-mix(in_srgb,var(--color-danger)_9%,white)] px-5 text-lg font-bold text-danger"
          >
            <Trash size="1.25rem" weight="bold" aria-hidden />
            Take off the plan
          </button>
        ) : null}
        {meal ? (
          <button type="button" onClick={onClose} className="flex min-h-[var(--touch-target)] items-center rounded-2xl bg-ink px-6 text-lg font-bold text-board">
            Done
          </button>
        ) : null}
      </div>
    </Box>
  );
}

/** "New main" / "Quick dish": a dashed tile at the end of a list. */
function NewTile({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-0 min-w-0 flex-col items-center justify-center gap-1 rounded-[1.25rem] border-[3px] border-dashed border-check-border bg-rail px-2 text-center text-ink hover:bg-panel"
    >
      <Plus size="2.25rem" weight="bold" aria-hidden className="text-ink-muted" />
      <span className="text-lg font-extrabold">{label}</span>
      <span className="text-sm text-ink-muted">Just a name</span>
    </button>
  );
}

/** A main as a picture tile. */
function DishTile({ dish, on, onClick }: { dish: ReviewDish; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`flex min-h-0 min-w-0 flex-col items-center justify-center gap-2 rounded-[1.375rem] border-[3px] p-3 text-center ${on ? "border-meal-ink bg-meal" : "border-frame bg-board hover:bg-rail"}`}
    >
      <Emoji emoji={dish.icon ?? "🍽️"} className="size-16" />
      <span className="line-clamp-2 text-xl leading-tight font-extrabold text-ink">{dish.name}</span>
    </button>
  );
}

/** A dish with just a name, saved straight away, then put on the plate. */
function QuickDish({ role, tagId, onCancel, onMade }: { role: "main" | "side"; tagId: string | null; onCancel: () => void; onMade: (d: ReviewDish) => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const make = () =>
    start(async () => {
      const result = await addQuickDish({ name, role, tagId });
      if (!result.ok) return setError(result.error);
      onMade(result.dish);
    });
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-rail p-4">
      <label className="flex flex-col gap-1.5 text-base font-bold text-ink">
        New {role}
        <input
          autoFocus
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (name.trim() && !pending) make();
          }}
          placeholder={role === "side" ? "Green beans" : "Pork chops"}
          className="min-h-[var(--touch-target)] rounded-[var(--radius)] border-2 border-frame bg-board px-4 text-xl text-ink outline-none focus:border-accent"
        />
      </label>
      {error ? <span className="text-base font-bold text-danger">{error}</span> : null}
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="min-h-[var(--touch-target)] flex-1 rounded-2xl bg-board text-lg font-bold text-ink">
          Back
        </button>
        <button type="button" disabled={!name.trim() || pending} onClick={make} className="min-h-[var(--touch-target)] flex-1 rounded-2xl bg-ink text-lg font-bold text-board disabled:opacity-50">
          {pending ? "Adding…" : "Add"}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The plate
// ---------------------------------------------------------------------------

function Plate({
  meal,
  dishes,
  dish,
  pairs,
  members,
  onChange,
  onDish,
  onPickMain,
}: {
  meal: DraftMeal;
  dishes: ReviewDish[];
  dish: Map<string, ReviewDish>;
  pairs: PairCounts;
  members: Person[];
  onChange: (meal: DraftMeal) => void;
  onDish: (d: ReviewDish) => void;
  onPickMain: () => void;
}) {
  /** The dish being swapped, or null: the right side adds dishes on top. */
  const [swapping, setSwapping] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(meal.dishes.length / DISHES_PER_PAGE));
  const p = Math.min(page, pages - 1);
  const mainId = mainDish(meal.dishes);

  const setDishes = (next: DraftDish[]) => onChange({ ...meal, dishes: next });
  const patch = (i: number, change: Partial<DraftDish>) => setDishes(meal.dishes.map((d, j) => (j === i ? { ...d, ...change } : d)));
  const remove = (i: number) => {
    setDishes(meal.dishes.filter((_, j) => j !== i));
    setSwapping(null);
  };
  /** Adding: a dish already on the plate comes off again; anything else goes on the end. */
  const toggle = (id: string) => {
    const at = meal.dishes.findIndex((d) => d.recipeId === id);
    if (at >= 0) return remove(at);
    const next = [...meal.dishes, { recipeId: id, batches: 1 }];
    setDishes(next);
    setPage(Math.floor((next.length - 1) / DISHES_PER_PAGE));
  };
  const swap = (id: string) => {
    if (swapping === null) return;
    setDishes(meal.dishes.map((d, j) => (j === swapping ? { ...d, recipeId: id } : d)));
    setSwapping(null);
  };

  const toggleEater = (id: string) => {
    const now = meal.memberIds.length === 0 ? [] : meal.memberIds;
    const next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
    onChange({ ...meal, memberIds: next.length >= members.length ? [] : next });
  };

  return (
    <div className="flex min-h-0 flex-1 gap-8 pt-1">
      <div className="flex w-[46rem] shrink-0 flex-col gap-2.5">
        {meal.dishes.length === 0 ? (
          <button type="button" onClick={onPickMain} className="flex min-h-[4.5rem] items-center gap-3.5 rounded-[1.25rem] border-2 border-dashed border-frame bg-rail px-3.5 text-xl font-extrabold text-ink">
            <Emoji emoji="🍽️" className="size-12" />
            Pick a main
          </button>
        ) : null}
        {meal.dishes.slice(p * DISHES_PER_PAGE, (p + 1) * DISHES_PER_PAGE).map((d, k) => {
          const i = p * DISHES_PER_PAGE + k;
          const r = dish.get(d.recipeId);
          const active = swapping === i;
          // The first dish is the meal's main, whatever it is; the rest say what they are.
          const label = i === 0 ? "Main" : r?.role === "main" ? "Another main" : "Side";
          return (
            <div
              key={`${i}-${d.recipeId}`}
              className={`flex min-h-[4.5rem] items-center gap-3.5 rounded-[1.25rem] border-2 bg-board px-3.5 py-1.5 ${active ? "border-accent shadow-[0_0_0_3px_var(--color-person-blue-soft)]" : "border-frame"}`}
            >
              <Emoji emoji={r?.icon ?? "🍽️"} className="size-12" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={`text-sm font-extrabold tracking-wide uppercase ${active ? "text-accent" : "text-ink-muted"}`}>{active ? `${label} · swapping` : label}</span>
                <span className="truncate text-xl font-extrabold text-ink">{r?.name ?? "A dish"}</span>
              </span>
              <div className="flex rounded-2xl bg-panel p-1" role="group" aria-label={`Batches of ${r?.name ?? "this dish"}`}>
                {BATCHES.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={d.batches === n}
                    onClick={() => patch(i, { batches: n })}
                    className={`min-h-12 min-w-14 rounded-xl text-lg font-extrabold ${d.batches === n ? "bg-board text-ink shadow-[0_1px_3px_rgba(30,35,45,0.15)]" : "text-ink-muted"}`}
                  >
                    ×{n}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setSwapping(active ? null : i)}
                className={`flex min-h-[var(--touch-target)] items-center gap-2 rounded-2xl px-4 text-lg font-bold ${active ? "bg-accent text-board" : "bg-rail text-ink hover:bg-panel"}`}
              >
                <ArrowsClockwise size="1.25rem" weight="bold" aria-hidden />
                Swap
              </button>
              <button type="button" aria-label={`Take ${r?.name ?? "this dish"} off`} onClick={() => remove(i)} className="flex size-12 items-center justify-center rounded-full text-ink-muted hover:bg-rail">
                <X size="1.25rem" weight="bold" aria-hidden />
              </button>
            </div>
          );
        })}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {swapping !== null ? (
            <button type="button" onClick={() => setSwapping(null)} className="flex min-h-[var(--touch-target)] items-center gap-1.5 rounded-2xl bg-rail px-4 text-lg font-bold text-ink hover:bg-panel">
              <Plus size="1.125rem" weight="bold" aria-hidden />
              Add
            </button>
          ) : null}
          <div className="flex-1" />
          <Pager page={p} pages={pages} setPage={setPage} />
        </div>
        <div className="mt-auto flex flex-col gap-2">
          <span className="text-sm font-bold tracking-wide text-ink-muted uppercase">Who&rsquo;s eating?</span>
          <div className="flex flex-wrap gap-2">
            {members.map((m) => {
              const on = meal.memberIds.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => toggleEater(m.id)}
                  aria-pressed={on}
                  className={`flex min-h-[var(--touch-target)] items-center gap-2 rounded-full border-2 pr-4 pl-1.5 text-lg font-bold ${on ? "border-ink bg-rail text-ink" : "border-frame text-ink"}`}
                >
                  <Face person={m} size="size-5" />
                  {m.name}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 border-l-2 border-frame pl-8">
        <DishPicker
          key={swapping ?? "add"}
          swapping={swapping === null ? null : (dish.get(meal.dishes[swapping]?.recipeId ?? "") ?? null)}
          startRole={swapping === null ? "side" : (dish.get(meal.dishes[swapping]?.recipeId ?? "")?.role ?? "side")}
          main={mainId}
          mainName={mainId ? (dish.get(mainId)?.name ?? null) : null}
          onPlate={new Set(meal.dishes.map((d) => d.recipeId))}
          dishes={dishes}
          pairs={pairs}
          onDish={onDish}
          onPick={(id) => (swapping === null ? toggle(id) : swap(id))}
        />
      </div>
    </div>
  );
}

/**
 * The right side of the plate: Sides or Mains to add on top (tap again to
 * take one off), or to swap one dish for. Sides picked with this main
 * before come first.
 */
function DishPicker({
  swapping,
  startRole,
  main,
  mainName,
  onPlate,
  dishes,
  pairs,
  onPick,
  onDish,
}: {
  /** The dish being swapped, or null when adding. */
  swapping: ReviewDish | null;
  startRole: "main" | "side";
  main: string | null;
  mainName: string | null;
  onPlate: Set<string>;
  dishes: ReviewDish[];
  pairs: PairCounts;
  onPick: (recipeId: string) => void;
  onDish: (d: ReviewDish) => void;
}) {
  const [role, setRole] = useState<"main" | "side">(startRole);
  const [page, setPage] = useState(0);
  const [adding, setAdding] = useState(false);
  const list = forAdding(dishes, role, main, pairs);
  const pages = Math.max(1, Math.ceil((list.length + 1) / (PICKS_PER_PAGE + 1)));
  const p = Math.min(page, pages - 1);
  const shown = list.slice(p * PICKS_PER_PAGE, (p + 1) * PICKS_PER_PAGE);
  const heading = swapping ? `Swap ${swapping.name}` : mainName ? `Add to ${mainName}` : "Add a dish";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto min-w-0 truncate text-2xl font-extrabold text-ink">{heading}</span>
        <div className="flex gap-1 rounded-2xl bg-panel p-1" role="group" aria-label="Sides or mains">
          {(["side", "main"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => (setRole(r), setPage(0), setAdding(false))}
              aria-pressed={role === r}
              className={`min-h-12 rounded-xl px-4 text-base font-bold ${role === r ? "bg-ink text-board" : "text-ink-soft"}`}
            >
              {r === "side" ? "Sides" : "Mains"}
            </button>
          ))}
        </div>
      </div>
      {adding ? (
        <QuickDish
          role={role}
          tagId={null}
          onCancel={() => setAdding(false)}
          onMade={(d) => {
            onDish(d);
            setAdding(false);
            onPick(d.id);
          }}
        />
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-3 grid-rows-[repeat(3,minmax(0,1fr))] gap-3">
          {shown.map((d) => {
            const on = onPlate.has(d.id);
            const times = oftenWith(main, d.id, pairs);
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => onPick(d.id)}
                aria-pressed={on}
                className={`flex min-h-0 min-w-0 flex-col items-center justify-center gap-1.5 rounded-[1.25rem] border-[3px] px-2 text-center ${on ? "border-accent bg-[color-mix(in_srgb,var(--color-accent)_7%,white)]" : "border-frame bg-board hover:bg-rail"}`}
              >
                <Emoji emoji={d.icon ?? "🍽️"} className="size-14" />
                <span className="line-clamp-2 text-lg leading-tight font-extrabold text-ink">{d.name}</span>
                {on ? (
                  <span className="text-sm font-bold text-accent">On the plate</span>
                ) : times >= 2 && d.id !== main ? (
                  <span className="truncate text-sm font-bold text-ink-muted">Often with it</span>
                ) : null}
              </button>
            );
          })}
          {p === pages - 1 ? <NewTile label={role === "side" ? "New side" : "New main"} onClick={() => setAdding(true)} /> : null}
        </div>
      )}
      {!adding && pages > 1 ? (
        <div className="flex shrink-0 justify-end">
          <Pager page={p} pages={pages} setPage={setPage} />
        </div>
      ) : null}
    </div>
  );
}
