"use server";

import { revalidatePath } from "next/cache";
import { requireHousehold } from "@/lib/household";
import { createClient } from "@/lib/supabase/server";
import type { ReviewDish } from "./data";

/*
 * A quick dish from the Planner's picker ("Green beans"): it changes the
 * dish list rather than the week, so it's saved straight away. The week's
 * own changes still wait for the Planner's Save.
 */

export type QuickDishResult = { ok: true; dish: ReviewDish } | { ok: false; error: string };

/** A dish with just a name, a Main or a Side; its ingredients can be added in Meals → Dishes. */
export async function addQuickDish(input: { name: string; role: "main" | "side"; tagId: string | null }): Promise<QuickDishResult> {
  const household = await requireHousehold();
  const name = input.name.trim().replace(/\s+/g, " ").slice(0, 80);
  if (!name) return { ok: false, error: "The dish needs a name." };
  const role = input.role === "side" ? "side" : "main";
  const supabase = await createClient();
  const { data, error } = await supabase.from("recipes").insert({ household_id: household.id, name, role, serves: 4 }).select("id, serves").single();
  if (error) return { ok: false, error: error.message };
  let tags: string[] = [];
  if (input.tagId) {
    const { data: tag } = await supabase.from("meal_categories").select("id").eq("id", input.tagId).eq("is_leftovers", false).maybeSingle();
    if (tag) {
      const { error: tagError } = await supabase.from("recipe_categories").insert({ recipe_id: data.id, category_id: tag.id, household_id: household.id });
      if (tagError) return { ok: false, error: tagError.message };
      tags = [tag.id];
    }
  }
  await supabase.from("activity_log").insert({ household_id: household.id, action: "dish_added", target_type: "recipe", target_id: data.id, details: { name, from: "review" } });
  revalidatePath("/", "layout");
  return { ok: true, dish: { id: data.id, name, icon: null, role, tags, is_backup: false, serves: data.serves } };
}
