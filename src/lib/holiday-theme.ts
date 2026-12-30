/*
 * Holiday themes (Glance spec, "Holiday theme system", 2026-11-15).
 *
 * On a named holiday the big weekday title on Today is replaced by the
 * holiday's name and a large emoji beside it; the weekday moves into the
 * date line ("Friday, December 25"). Christmas and Halloween also change
 * the page colours: the rail, the panels, the Add button, the chosen tab
 * and the Now line. Any other holiday keeps the normal colours.
 *
 * Person colours are never part of a holiday theme, so everyone's things
 * look the same whatever the day.
 *
 * Whole-screen spans (Connor, 2026-12-23): the Christmas look runs from
 * Dec 24 to Dec 30, and New Year's Eve and Day get black and gold (Connor,
 * 2026-12-30); Easter from Good Friday through Easter
 * Monday. Family Day, Thanksgiving and Halloween get their own colours on
 * the day, and so does a family member's birthday. No ribbons, no countdown.
 *
 * Only imports plain .ts files so `node --test` can run the tests.
 */

import { easterSunday } from "./holidays.ts";
import { addDays, type LocalDate } from "./time.ts";

/** The colour tokens a holiday may change (see src/theme/tokens.ts). Nothing else. */
export type HolidayColours = {
  /** The page background behind the panels. The rail colour itself stays light: it also fills quiet buttons inside panels (time pickers, chips), which went unreadable when it turned dark (Connor, 2026-12-30). */
  page: string;
  board: string;
  panel: string;
  frame: string;
  title: string;
  titleSoft: string;
  primary: string;
  primaryInk: string;
  tabOn: string;
  tabOnInk: string;
  now: string;
  nowOnTint: string;
  /** The menu tray's handle bar, light on a dark rail. */
  handle: string;
};

export type HolidayThemeName = "christmas" | "newyear" | "easter" | "familyday" | "thanksgiving" | "halloween" | "birthday" | "valentine" | "arbor" | "canada";

export const HOLIDAY_THEMES: Record<HolidayThemeName, { emoji: string; colours: HolidayColours }> = {
  christmas: {
    emoji: "🎄",
    colours: {
      page: "#1A3C2E", // deep pine
      board: "#FBF6EE",
      panel: "#EFE6D6",
      frame: "#E0D4C2",
      title: "#F7F1E4",
      titleSoft: "#E8E0D0",
      primary: "#A31D2B",
      primaryInk: "#FFFFFF",
      tabOn: "#A31D2B",
      tabOnInk: "#FFFFFF",
      now: "#A31D2B",
      nowOnTint: "#A31D2B",
      handle: "#E8E0D0",
    },
  },
  newyear: {
    emoji: "🥂",
    colours: {
      page: "#15130F", // black
      board: "#FBFAF7",
      panel: "#EEEBE3",
      frame: "#DDD8CC",
      title: "#F2DFA6", // gold
      titleSoft: "#D8D4CC", // silver
      primary: "#C9A227",
      primaryInk: "#15130F",
      tabOn: "#C9A227",
      tabOnInk: "#15130F",
      now: "#7A5C0E",
      nowOnTint: "#7A5C0E",
      handle: "#D8D4CC",
    },
  },
  easter: {
    emoji: "🐣",
    colours: {
      page: "#E0D0F2", // pastel lilac under the egg bands
      board: "#FBF9F4",
      panel: "#F0EBF4",
      frame: "#E0D8E8",
      title: "#4A3A6B",
      titleSoft: "#5B4A7C",
      primary: "#6B44A3",
      primaryInk: "#FFFFFF",
      tabOn: "#6B44A3",
      tabOnInk: "#FFFFFF",
      now: "#5E3A93",
      nowOnTint: "#5E3A93",
      handle: "#5B4A7C",
    },
  },
  familyday: {
    emoji: "🏠",
    colours: {
      page: "#8FB3CC", // soft blue
      board: "#FAFCFD",
      panel: "#E8EEF2",
      frame: "#D5DFE6",
      title: "#12293B",
      titleSoft: "#27425A",
      primary: "#1D5673",
      primaryInk: "#FFFFFF",
      tabOn: "#1D5673",
      tabOnInk: "#FFFFFF",
      now: "#185A75",
      nowOnTint: "#185A75",
      handle: "#27425A",
    },
  },
  thanksgiving: {
    emoji: "🦃",
    colours: {
      page: "#6A3312", // burnt orange-brown
      board: "#FBF7F1",
      panel: "#F1E8DC",
      frame: "#E2D5C4",
      title: "#F8F1E6",
      titleSoft: "#EBDCC5",
      primary: "#A84A16",
      primaryInk: "#FFFFFF",
      tabOn: "#A84A16",
      tabOnInk: "#FFFFFF",
      now: "#8A3B12",
      nowOnTint: "#8A3B12",
      handle: "#EBDCC5",
    },
  },
  birthday: {
    emoji: "🎂",
    colours: {
      page: "#FFFFFF", // white, like wrapping paper
      board: "#FFFFFF",
      panel: "#F1F3F6",
      frame: "#E3E6EA",
      title: "#23262B",
      titleSoft: "#4E535B",
      primary: "#C9231A",
      primaryInk: "#FFFFFF",
      tabOn: "#C9231A",
      tabOnInk: "#FFFFFF",
      now: "#B81F17",
      nowOnTint: "#B81F17",
      handle: "#4E535B",
    },
  },
  valentine: {
    emoji: "💝",
    colours: {
      page: "#FBE3EA", // pale pink
      board: "#FFFDFD",
      panel: "#F8EDF0",
      frame: "#EDD9E0",
      title: "#7A1F3D",
      titleSoft: "#93405A",
      primary: "#C22D5B",
      primaryInk: "#FFFFFF",
      tabOn: "#C22D5B",
      tabOnInk: "#FFFFFF",
      now: "#A82550",
      nowOnTint: "#A82550",
      handle: "#93405A",
    },
  },
  arbor: {
    emoji: "🌳",
    colours: {
      page: "#2E5E3C", // leaf green
      board: "#FBFDF9",
      panel: "#EAF1E4",
      frame: "#D8E4D0",
      title: "#F3F8EE",
      titleSoft: "#D5E6CC",
      primary: "#3A7436",
      primaryInk: "#FFFFFF",
      tabOn: "#3A7436",
      tabOnInk: "#FFFFFF",
      now: "#2F6E3A",
      nowOnTint: "#2F6E3A",
      handle: "#D5E6CC",
    },
  },
  canada: {
    emoji: "🍁",
    colours: {
      page: "#B3202A", // flag red
      board: "#FFFDFD",
      panel: "#F7ECEC",
      frame: "#EBD8D9",
      title: "#FFFFFF",
      titleSoft: "#FBDADD",
      primary: "#7E141C",
      primaryInk: "#FFFFFF",
      tabOn: "#7E141C",
      tabOnInk: "#FFFFFF",
      now: "#7E141C",
      nowOnTint: "#7E141C",
      handle: "#FBDADD",
    },
  },
  halloween: {
    emoji: "🎃",
    colours: {
      page: "#1C1524", // purple-black
      board: "#F7F4F0",
      panel: "#EDE7E0",
      frame: "#DDD5CC",
      title: "#F7F1E4",
      titleSoft: "#E8D6B0",
      primary: "#B34800",
      primaryInk: "#FFFFFF",
      tabOn: "#B34800",
      tabOnInk: "#FFFFFF",
      // Darker than the button so the label still holds 4.5:1 on person tints.
      now: "#9B3A00",
      nowOnTint: "#9B3A00",
      handle: "#E8D6B0",
    },
  },
};

/**
 * The colours only go on screens that are ready for a dark rail: a screen
 * opts in by drawing <HolidayColoursHere /> (an empty marker). Screens
 * still being redesigned keep the normal colours on a holiday.
 */
export const HOLIDAY_READY_ATTR = "data-holiday-colours";

/** A holiday on today's date, as the holidays list gives it. */
export type HolidayToday = { kind: "holiday" | "birthday"; name: string; icon: string | null };

export type HolidayHero = {
  /** The holiday's name, shown in place of the weekday. */
  title: string;
  /** The big picture beside the title. */
  emoji: string | null;
  /** Christmas or Halloween colours, or null to keep the normal look. */
  theme: HolidayThemeName | null;
};

/** Which shipped colour theme a holiday's name asks for, if any. */
export function themeFor(name: string): HolidayThemeName | null {
  const n = name.toLowerCase();
  if (/\bchristmas\b/.test(n) && !/\beve\b/.test(n)) return "christmas";
  if (/\bhalloween\b/.test(n)) return "halloween";
  if (/\bfamily day\b/.test(n)) return "familyday";
  if (/\bthanksgiving\b/.test(n)) return "thanksgiving";
  if (/\bvalentine/.test(n)) return "valentine";
  if (/\barbor day\b/.test(n)) return "arbor";
  if (/\bcanada day\b/.test(n)) return "canada";
  return null;
}

/**
 * The colours for a whole day, or null for the normal look. The spans go by
 * the date; the other holidays by their name in the holidays list.
 * `family` is the household's people: only their birthdays dress the screen.
 */
export function themeOn(date: LocalDate, specials: readonly HolidayToday[], family: readonly string[], enabled: boolean): HolidayThemeName | null {
  if (!enabled) return null;
  const md = date.slice(5);
  if (md === "12-31" || md === "01-01") return "newyear";
  if (md >= "12-24") return "christmas";
  const easter = easterSunday(Number(date.slice(0, 4)));
  if (date >= addDays(easter, -2) && date <= addDays(easter, 1)) return "easter";
  for (const s of specials) {
    const t = s.kind === "holiday" ? themeFor(s.name) : null;
    if (t) return t;
  }
  const names = new Set(family.map((n) => n.trim().toLowerCase()));
  if (specials.some((s) => s.kind === "birthday" && names.has(s.name.trim().toLowerCase()))) return "birthday";
  return null;
}

/**
 * Today's hero: the first holiday today (birthdays don't count), or null.
 * With holiday themes switched off in Settings there is no hero at all.
 */
export function holidayHero(specials: readonly HolidayToday[], enabled: boolean): HolidayHero | null {
  if (!enabled) return null;
  const holiday = specials.find((s) => s.kind === "holiday");
  if (!holiday) return null;
  const theme = themeFor(holiday.name);
  return { title: holiday.name, emoji: holiday.icon ?? (theme ? HOLIDAY_THEMES[theme].emoji : null), theme };
}

/**
 * The faint grey of days already gone on Week and Month. Mixed from the panel
 * colour, not the rail: on a holiday the rail turns dark (deep pine at
 * Christmas) and past days went murky. The panel stays light in every theme.
 */
export const PAST_DAY_WASH = "color-mix(in srgb, var(--color-panel) 30%, var(--color-board))";
