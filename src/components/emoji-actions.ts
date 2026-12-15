"use server";

import { getHousehold } from "@/lib/household";
import { createClient } from "@/lib/supabase/server";
import type { EmojiUse } from "@/lib/emoji";

/** The things that have a picture and a name, and which column holds the name. */
const SOURCES = [
  ["events", "title"],
  ["event_templates", "title"],
  ["task_templates", "name"],
  ["task_lists", "name"],
  ["routine_steps", "text"],
  ["chore_days", "name"],
  ["habits", "name"],
  ["health_trackers", "name"],
  ["recipes", "name"],
  ["menu_meals", "name"],
  ["items", "name"],
  ["holidays", "name"],
  ["birthdays", "name"],
  ["day_types", "name"],
  ["breaks", "name"],
] as const;

/** At most this many from each kind of thing, newest first. */
const PER_SOURCE = 300;

/**
 * Every picture this household has given something, newest first, for the
 * emoji picker's "Used most" row and its suggestions ("you used 🏊 for Swim
 * practice"). Read fresh each time the picker opens; nothing new is stored.
 */
export async function emojiHistory(): Promise<EmojiUse[]> {
  const household = await getHousehold();
  if (!household) return [];
  const supabase = await createClient();
  const lists = await Promise.all(
    SOURCES.map(async ([table, column]) => {
      const { data } = await supabase
        .from(table)
        .select(`${column}, icon, updated_at`)
        .eq("household_id", household.id)
        .not("icon", "is", null)
        .order("updated_at", { ascending: false })
        .limit(PER_SOURCE);
      return ((data ?? []) as unknown as Record<string, string | null>[]).map((row) => ({
        name: row[column] ?? "",
        emoji: row.icon ?? "",
        at: row.updated_at ?? "",
      }));
    }),
  );
  return lists
    .flat()
    .filter((use) => use.emoji.trim())
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .map(({ name, emoji }) => ({ name, emoji: emoji.trim() }));
}
