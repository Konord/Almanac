/*
 * The time zones and currencies Settings offers as one-tap chips, so
 * neither has to be typed on the screen keyboard (Settings cleanup step 1,
 * 2026-12-30). A household already set to something else keeps it: it
 * shows as one more chip.
 *
 * Kept free of other imports so `node --test` can run the tests.
 */

export type PlaceChoice = { value: string; label: string };

/** Canada's time zones, west to east. */
export const TIME_ZONES: readonly PlaceChoice[] = [
  { value: "America/Vancouver", label: "Pacific" },
  { value: "America/Edmonton", label: "Mountain" },
  { value: "America/Winnipeg", label: "Central" },
  { value: "America/Toronto", label: "Eastern" },
  { value: "America/Halifax", label: "Atlantic" },
  { value: "America/St_Johns", label: "Newfoundland" },
];

export const CURRENCIES: readonly PlaceChoice[] = [
  { value: "CAD", label: "CAD $" },
  { value: "USD", label: "USD $" },
  { value: "EUR", label: "EUR €" },
  { value: "GBP", label: "GBP £" },
];

/** The choices, plus the current value at the end if it isn't one of them (its last part, "Europe/Paris" → "Paris"). */
export function withCurrent(choices: readonly PlaceChoice[], current: string): PlaceChoice[] {
  if (!current || choices.some((c) => c.value === current)) return [...choices];
  const label = current.split("/").pop()?.replace(/_/g, " ") ?? current;
  return [...choices, { value: current, label }];
}
