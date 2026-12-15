"use server";

import { revalidatePath } from "next/cache";
import { requireHousehold } from "@/lib/household";
import { createClient } from "@/lib/supabase/server";

/*
 * Saving the dish tags (Tacos, Meat & potatoes, Quick…) from the Dishes
 * tab's Edit tags card: every change waits for the card's one Save.
 * Leftovers is the blank meal: it can be renamed, never removed.
 */

/** Tags that changed: new or renamed ones, and null for removed ones. */
export type TagChanges = Record<string, { name: string; icon: string | null } | null>;
export type SaveTagsResult = { ok: true } | { ok: false; error: string };

const isNew = (id: string) => id.startsWith("new-");

export async function saveTags(changes: TagChanges): Promise<SaveTagsResult> {
  const household = await requireHousehold();
  const supabase = await createClient();
  const { data: existing, error: readError } = await supabase.from("meal_categories").select("id, name");
  if (readError) return { ok: false, error: readError.message };
  const taken = new Map((existing ?? []).map((c) => [c.name.trim().toLowerCase(), c.id]));

  for (const [id, tag] of Object.entries(changes).slice(0, 100)) {
    if (tag === null) {
      if (isNew(id)) continue;
      const { error } = await supabase.from("meal_categories").delete().eq("id", id).eq("is_leftovers", false);
      if (error) return { ok: false, error: error.message };
      taken.forEach((v, k) => v === id && taken.delete(k));
      continue;
    }
    const name = tag.name.trim().replace(/\s+/g, " ").slice(0, 40);
    if (!name) return { ok: false, error: "Give each tag a name, like Tacos." };
    const other = taken.get(name.toLowerCase());
    if (other && other !== id) return { ok: false, error: `There's already a ${name} tag.` };
    const row = { name, icon: tag.icon && tag.icon.length <= 16 ? tag.icon : null };
    if (isNew(id)) {
      const { data, error } = await supabase.from("meal_categories").insert({ ...row, household_id: household.id, sort_order: 100 }).select("id").single();
      if (error) return { ok: false, error: error.message };
      taken.set(name.toLowerCase(), data.id);
    } else {
      const { error } = await supabase.from("meal_categories").update(row).eq("id", id);
      if (error) return { ok: false, error: error.message };
      taken.set(name.toLowerCase(), id);
    }
  }
  await supabase.from("activity_log").insert({ household_id: household.id, action: "tags_saved", target_type: "household", target_id: household.id, details: { tags: String(Object.keys(changes).length) } });
  revalidatePath("/", "layout");
  return { ok: true };
}
