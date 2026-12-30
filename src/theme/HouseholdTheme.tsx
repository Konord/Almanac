import { getHousehold } from "@/lib/household";
import { createClient } from "@/lib/supabase/server";
import { localDateOf } from "@/lib/time";
import { HOLIDAY_READY_ATTR, HOLIDAY_THEMES, themeOn } from "@/lib/holiday-theme";
import { HOLIDAY_PATTERNS, patternVariables } from "@/lib/holiday-patterns";
import { loadSpecialDays } from "@/app/holidays/data";
import { brightTheme, colorVariables, SIZE_TOKEN_KEYS, themeToCssVariables, type Theme, type ThemeTokens } from "./tokens";

/**
 * Applies the household's active theme by writing its tokens as CSS
 * variables, plus the handwriting setting and, on Christmas or Halloween
 * (when holiday themes are on), the holiday colours for today. If anything is
 * missing it quietly keeps the built-in theme the layout applied.
 */
export async function HouseholdTheme() {
  const household = await getHousehold();
  if (!household) return null;

  const rules: string[] = [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("themes")
    .select("slug, name, tokens")
    .eq("slug", household.settings.activeTheme)
    .maybeSingle();
  if (data) {
    const theme: Theme = { slug: data.slug, name: data.name, tokens: mergeTokens(data.tokens) };
    rules.push(...cssRules(themeToCssVariables(theme)));
  }

  // A themed holiday (or span, or a family birthday) today changes the page colours, never the person colours.
  const today = localDateOf(new Date(), household.settings.timeZone);
  const [specialDays, { data: members }] = await Promise.all([loadSpecialDays(today, today), supabase.from("members").select("name")]);
  const theme = themeOn(today, specialDays.get(today) ?? [], (members ?? []).map((m) => m.name), household.settings.holidayThemes);
  // Only on screens that opted in (see HOLIDAY_READY_ATTR): the others still have content straight on the rail.
  const holiday = theme ? cssRules(colorVariables(HOLIDAY_THEMES[theme].colours)) : [];
  // The pattern behind the page is our own fixed CSS (an inline SVG tile or gradients), so it skips the plain-value check.
  if (theme) holiday.push(...Object.entries(patternVariables(HOLIDAY_PATTERNS[theme])).map(([name, value]) => `${name}: ${value};`));

  // Handwriting off: family-written things use the normal font too.
  if (!household.settings.handwriting) rules.push("--almanac-font-hand: var(--font-sans);");

  const css = [
    rules.length ? `:root { ${rules.join(" ")} }` : "",
    holiday.length ? `:root:has([${HOLIDAY_READY_ATTR}]) { ${holiday.join(" ")} }` : "",
  ].join("\n");
  return css.trim() ? <style>{css}</style> : null;
}

/** Plain colour/size values only, so a stored theme can't inject other CSS. */
function cssRules(vars: Record<string, string>): string[] {
  return Object.entries(vars)
    .filter(([, value]) => /^[#a-zA-Z0-9.(),% -]+$/.test(value))
    .map(([name, value]) => `${name}: ${value};`);
}

/** The built-in theme with a household's own changes (if any) on top. */
function mergeTokens(raw: unknown): ThemeTokens {
  const base = brightTheme.tokens;
  if (!raw || typeof raw !== "object") return base;
  const value = raw as Partial<ThemeTokens>;
  const merged: ThemeTokens = {
    ...base,
    colors: { ...base.colors, ...(value.colors && typeof value.colors === "object" ? value.colors : {}) },
  };
  for (const key of SIZE_TOKEN_KEYS) {
    const v = value[key];
    if (typeof v === "string") merged[key] = v;
  }
  return merged;
}
