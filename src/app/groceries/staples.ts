"use server";

import { requireHousehold } from "@/lib/household";
import { createClient } from "@/lib/supabase/server";
import { findOrCreateItem } from "../meals/shared";

/*
 * Staples (Connor, 2027-01-02): things always in the house, like salt,
 * pepper, oil and ketchup. A recipe never puts them on the grocery list:
 * Finalize on the Planner leaves them off (you can still add one for a
 * week there). A starter list marks the usual ones; this is how to change
 * which items are staples.
 */

export type Staple = { id: string; name: string; icon: string | null };
export type StaplesResult = { ok: true; staples: Staple[] } | { ok: false; error: string };

async function list(): Promise<StaplesResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("items").select("id, name, icon").eq("is_staple", true).order("name");
  if (error) return { ok: false, error: error.message };
  return { ok: true, staples: data ?? [] };
}

/** Every staple, by name. */
export async function readStaples(): Promise<StaplesResult> {
  await requireHousehold();
  return list();
}

/** Makes an item a staple, or takes it off the staples. */
export async function setStaple(itemId: string, on: boolean): Promise<StaplesResult> {
  await requireHousehold();
  const supabase = await createClient();
  const { error } = await supabase.from("items").update({ is_staple: on }).eq("id", itemId);
  if (error) return { ok: false, error: error.message };
  return list();
}

/** Adds a staple by name ("Garlic salt"), making the item if it's new. */
export async function addStaple(name: string): Promise<StaplesResult> {
  const household = await requireHousehold();
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 60);
  if (!clean) return { ok: false, error: "Type what you always have." };
  const supabase = await createClient();
  try {
    const id = await findOrCreateItem(supabase, household.id, clean);
    const { error } = await supabase.from("items").update({ is_staple: true }).eq("id", id);
    if (error) return { ok: false, error: error.message };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't add it." };
  }
  return list();
}
