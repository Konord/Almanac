/*
 * The Meals tabs: Dishes | Backups. Dishes are kept here and planned in
 * the Planner; the grocery list lives in Lists (/meals/groceries goes
 * there). Meal times are meal blocks in Routines (Connor, 2026-11-11).
 * The Menu tab of saved meals went with meals themselves (Connor,
 * 2026-12-15): there are only dishes, each a Main or a Side.
 */
export type MealsTab = "library" | "backups";

export const MENU_TABS: { tab: MealsTab; href: string; label: string; sub: string }[] = [
  { tab: "library", href: "/meals/library", label: "Dishes", sub: "Dishes" },
  { tab: "backups", href: "/meals/backups", label: "Backups", sub: "Backup meals" },
];
