/*
 * Dishes only (Connor, 2026-12-15), without the database.
 *
 * There are no meals to set up: a planned meal is just the dishes on its
 * plate. Every dish is a Main or a Side. You pick a main (filtered by a
 * tag like Tacos), then add whatever goes on top: no sides, a few, or
 * another main. Sides picked often with that main before come first.
 */

export type DishLike = { id: string; name: string; role: "main" | "side"; tags: string[]; is_backup?: boolean };

/** A dish on a planned meal, as the Planner keeps it. */
export type DraftDish = {
  recipeId: string;
  /** ×1, ×2 or ×3. */
  batches: number;
};

/** main id → dish id → how many plates they shared. */
export type PairCounts = Record<string, Record<string, number>>;

/** Whole batches only: 1, 2 or 3. */
export function clampBatches(n: unknown): number {
  const v = typeof n === "number" ? Math.round(n) : Number.parseInt(String(n), 10);
  return Number.isFinite(v) ? Math.min(3, Math.max(1, v)) : 1;
}

/** The first dish: what Today, the calendar and Cooking mode call the meal. */
export function mainDish(dishes: { recipeId: string | null }[]): string | null {
  return dishes.find((d) => d.recipeId !== null)?.recipeId ?? null;
}

/** The mains to offer under a tag (every main for null), backups left out, by name. */
export function mainsUnder<D extends DishLike>(dishes: D[], tagId: string | null): D[] {
  return dishes.filter((d) => !d.is_backup && d.role === "main" && (tagId === null || d.tags.includes(tagId))).toSorted((a, b) => a.name.localeCompare(b.name));
}

/**
 * How often dishes went on a plate with each main. Each plate is its
 * dishes in order; the first one is the main the others went with.
 */
export function pairCounts(plates: string[][]): PairCounts {
  const counts: PairCounts = {};
  for (const plate of plates) {
    const [main, ...rest] = plate;
    if (!main) continue;
    const row = (counts[main] ??= {});
    for (const other of new Set(rest)) if (other !== main) row[other] = (row[other] ?? 0) + 1;
  }
  return counts;
}

/**
 * The dishes to add on top of a main, of one role: the ones picked with
 * it most often first, then the rest by name. Backups are left out.
 */
export function forAdding<D extends DishLike>(dishes: D[], role: "main" | "side", main: string | null, pairs: PairCounts): D[] {
  const with_ = (main && pairs[main]) || {};
  return dishes
    .filter((d) => !d.is_backup && d.role === role)
    .toSorted((a, b) => (with_[b.id] ?? 0) - (with_[a.id] ?? 0) || a.name.localeCompare(b.name));
}

/** "Picked 3 times with it": shown on dishes that went with the main at least twice. */
export function oftenWith(main: string | null, dish: string, pairs: PairCounts): number {
  return main ? (pairs[main]?.[dish] ?? 0) : 0;
}

/** "Beef tacos ×2 · Tue": a dish's line on the grocery list's breakdown. */
export function partLabel(dishName: string, batches: number, day: string): string {
  return `${dishName}${batches > 1 ? ` ×${batches}` : ""} · ${day}`;
}
