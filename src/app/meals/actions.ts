"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireHousehold } from "@/lib/household";
import { createClient } from "@/lib/supabase/server";
import { guessAisle } from "@/lib/meals";
import { parseRecipeHtml, parseRecipeText, type ImportedRecipe } from "@/lib/recipe-import";
import { addDays, isLocalDate, isLocalTime, localDateOf } from "@/lib/time";
import { findOrCreateItem, syncHeadsUps } from "./shared";

/*
 * Every Meals change. Like the other screens: each action re-checks the
 * signed-in household, the database's security rules check again, and
 * notable changes go in the activity log.
 */

// ---------------------------------------------------------------------------
// Plumbing
// ---------------------------------------------------------------------------

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

/** Where to go back to: only our own Meals (or Today) pages. */
function returnPath(formData: FormData): string {
  const value = text(formData, "returnTo");
  return /^\/(meals(\/[\w/-]*)?)?(\?[\w=&%.:|,-]*)?$/.test(value) ? value : "/meals";
}

function withParams(path: string, set: Record<string, string | null>): string {
  const [base, query = ""] = path.split("?");
  const params = new URLSearchParams(query);
  for (const [k, v] of Object.entries(set)) {
    if (v === null) params.delete(k);
    else params.set(k, v);
  }
  const q = params.toString();
  return q ? `${base}?${q}` : base;
}

function back(formData: FormData, kind: "error" | "message", message: string, extra: Record<string, string | null> = {}): never {
  redirect(withParams(returnPath(formData), { error: null, message: null, ...extra, [kind]: message }));
}

/** Goes back without a message (and with some params changed, e.g. closing a card). */
function backQuietly(formData: FormData, extra: Record<string, string | null> = {}): never {
  redirect(withParams(returnPath(formData), { error: null, message: null, ...extra }));
}

async function log(householdId: string, action: string, targetType: string, targetId: string, details: Record<string, string>) {
  const supabase = await createClient();
  await supabase.from("activity_log").insert({ household_id: householdId, action, target_type: targetType, target_id: targetId, details });
}

function refresh() {
  revalidatePath("/meals", "layout");
  revalidatePath("/");
  revalidatePath("/lists");
  revalidatePath("/chores");
  revalidatePath("/routines");
}

function readIcon(formData: FormData): string | null {
  const icon = text(formData, "icon");
  if (icon && [...icon].length > 4) back(formData, "error", "The picture should be one emoji, like 🌮.");
  return icon || null;
}

function wholeNumber(value: string, min: number, max: number): number | null {
  if (value === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : NaN;
}

function positive(value: unknown, max = 100000): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n <= max ? Math.round(n * 1000) / 1000 : null;
}

// ---------------------------------------------------------------------------
// The meal card: people, remove, cooked
// ---------------------------------------------------------------------------

/** Who a meal is for (everyone ticked, or nobody, means everyone), and who cooks it. */
export async function setMealPeople(formData: FormData) {
  const household = await requireHousehold();
  const mealId = text(formData, "mealId");
  const chosen = formData.getAll("memberIds").map(String).filter(Boolean);
  const supabase = await createClient();
  // Who's cooking (or nobody yet): they get the prep time on their timeline.
  if (formData.has("cookId")) {
    const { error: cookError } = await supabase.from("meals").update({ cook_id: text(formData, "cookId") || null }).eq("id", mealId);
    if (cookError) back(formData, "error", cookError.message);
    await syncHeadsUps(household.id, mealId, household.settings.timeZone);
  }
  const { count } = await supabase.from("members").select("id", { count: "exact", head: true });
  await supabase.from("meal_members").delete().eq("meal_id", mealId);
  if (chosen.length > 0 && chosen.length < (count ?? 0)) {
    const { error } = await supabase.from("meal_members").insert(chosen.map((member_id) => ({ meal_id: mealId, member_id, household_id: household.id })));
    if (error) back(formData, "error", error.message);
  }
  refresh();
  backQuietly(formData);
}

export async function removeMealForm(formData: FormData) {
  await requireHousehold();
  const supabase = await createClient();
  const { error } = await supabase.from("meals").delete().eq("id", text(formData, "mealId"));
  if (error) back(formData, "error", error.message);
  refresh();
  back(formData, "message", "Taken off the plan.", { meal: null });
}

/**
 * A meal dragged on the calendar: this one meal moves to another time (or
 * day). Its meal block's usual time stays the same (Connor, 2026-11-11).
 */
export async function moveMealThisDay(input: { mealId: string; date: string; time: string }): Promise<{ error?: string }> {
  const household = await requireHousehold();
  if (!isLocalDate(input.date) || !isLocalTime(input.time)) return { error: "That time didn't work. Try again." };
  const supabase = await createClient();
  const { data: meal, error } = await supabase.from("meals").update({ date: input.date, eat_at: input.time }).eq("id", input.mealId).select("id, status").maybeSingle();
  if (error) return { error: error.message };
  if (!meal) return { error: "That meal isn't on the plan any more." };
  await syncHeadsUps(household.id, meal.id, household.settings.timeZone);
  await log(household.id, "meal_moved", "meal", meal.id, { date: input.date, time: input.time });
  revalidatePath("/", "layout");
  return {};
}

/** Finished cooking: remember it, and plan any leftovers for tomorrow's lunch. */
export async function markCooked(formData: FormData) {
  const household = await requireHousehold();
  const mealId = text(formData, "mealId");
  const leftovers = text(formData, "leftovers") === "lunch";
  const supabase = await createClient();
  const { data: meal, error } = await supabase.from("meals").update({ status: "cooked" }).eq("id", mealId).select("id, date, recipe_id").single();
  if (error) back(formData, "error", error.message);
  const { data: dishes } = await supabase.from("meal_dishes").select("position, kind_id, recipe_id, batches, spot_position").eq("meal_id", mealId).order("position");
  const cooked = [...new Set([meal.recipe_id, ...(dishes ?? []).map((d) => d.recipe_id)].filter((r): r is string => Boolean(r)))];
  if (cooked.length) await supabase.from("recipes").update({ last_cooked_on: meal.date }).in("id", cooked);
  if (leftovers && meal.recipe_id) {
    const { data: lunch } = await supabase.from("meal_times").select("id").ilike("name", "lunch").limit(1).maybeSingle();
    const { data: cat } = await supabase.from("meal_categories").select("id").eq("is_leftovers", true).maybeSingle();
    if (lunch && cat) {
      // Leftovers are a blank: no dishes, so no cooking and nothing to shop for.
      await supabase.from("meals").insert({
        household_id: household.id,
        date: addDays(meal.date, 1),
        meal_time_id: lunch.id,
        category_id: cat.id,
        sort_order: 99,
      });
    }
  }
  await supabase.from("task_instances").delete().eq("meal_id", mealId).eq("status", "open").eq("must_do", false);
  await log(household.id, "meal_cooked", "meal", mealId, {});
  refresh();
  redirect(`/?message=${encodeURIComponent(leftovers ? "Enjoy! Leftovers are on tomorrow's lunch." : "Enjoy!")}`);
}

// ---------------------------------------------------------------------------
// Dishes
// ---------------------------------------------------------------------------

/** Main or Side from a form (anything else is a main). */
function readRole(formData: FormData): "main" | "side" {
  return text(formData, "role") === "side" ? "side" : "main";
}

export type DishSaveResult = { ok: true } | { ok: false; error: string };

type IngredientRow = { amount?: unknown; unit?: unknown; name?: unknown; note?: unknown; putAway?: unknown };
type HelperRow = { kind?: unknown; minutes?: unknown; temperature?: unknown; label?: unknown };
type StepRow = { text?: unknown; helpers?: HelperRow[] };

/**
 * Saves a whole dish at once: its basics, ingredients, steps and notes
 * (Connor, 2026-11-10: one Save for the dish, not one per tab). The dish
 * editor sends everything; nothing is saved unless all of it checks out.
 */
export async function saveDish(formData: FormData): Promise<DishSaveResult> {
  const household = await requireHousehold();
  const id = text(formData, "id");
  const fail = (error: string): DishSaveResult => ({ ok: false, error });

  // Basics
  const name = text(formData, "name");
  if (!name) return fail("A dish needs a name.");
  const serves = wholeNumber(text(formData, "serves") || "4", 1, 50);
  const handsOn = wholeNumber(text(formData, "handsOnMinutes"), 0, 1440);
  const total = wholeNumber(text(formData, "totalMinutes"), 0, 2880);
  if (Number.isNaN(serves) || serves === null) return fail("Serves should be 1 to 50.");
  if (Number.isNaN(handsOn) || Number.isNaN(total)) return fail("Minutes should be whole numbers, like 25.");
  const role = readRole(formData);
  const tagIds = formData.getAll("tagIds").map(String).filter(Boolean);
  // Notes
  const source = text(formData, "sourceUrl");
  if (source && !/^https?:\/\//i.test(source)) return fail("The recipe link should start with https://");
  // Ingredients and steps (JSON from the editor)
  let ingredients: IngredientRow[];
  let stepRows: StepRow[];
  try {
    ingredients = JSON.parse(text(formData, "ingredients") || "[]") as IngredientRow[];
    stepRows = JSON.parse(text(formData, "steps") || "[]") as StepRow[];
  } catch {
    return fail("Couldn't read the ingredients or steps. Try again.");
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("recipes")
    .update({
      name: name.slice(0, 80),
      icon: readIcon(formData),
      serves,
      hands_on_minutes: handsOn,
      total_minutes: total,
      notes: text(formData, "notes").slice(0, 4000) || null,
      source_url: source || null,
      role,
    })
    .eq("id", id);
  if (error) return fail(error.message);
  // Tags (Tacos, Meat & potatoes, Quick): what the Planner filters by.
  const { error: tagsGone } = await supabase.from("recipe_categories").delete().eq("recipe_id", id);
  if (tagsGone) return fail(tagsGone.message);
  if (tagIds.length) {
    const { error: tagError } = await supabase.from("recipe_categories").insert(tagIds.map((category_id) => ({ recipe_id: id, category_id, household_id: household.id })));
    if (tagError) return fail(tagError.message);
  }

  // Ingredients: the whole list is replaced.
  const cleanIngredients = [];
  for (const r of ingredients.slice(0, 80)) {
    const itemName = String(r.name ?? "").trim();
    if (!itemName) continue;
    cleanIngredients.push({
      household_id: household.id,
      recipe_id: id,
      item_id: await findOrCreateItem(supabase, household.id, itemName),
      amount: positive(r.amount),
      unit: String(r.unit ?? "").trim().slice(0, 20) || null,
      note: String(r.note ?? "").trim().slice(0, 80) || null,
      put_away_if_skipped: r.putAway === true,
      position: cleanIngredients.length,
    });
  }
  const { error: ingredientsGone } = await supabase.from("recipe_ingredients").delete().eq("recipe_id", id);
  if (ingredientsGone) return fail(ingredientsGone.message);
  if (cleanIngredients.length) {
    const { error: ingredientsError } = await supabase.from("recipe_ingredients").insert(cleanIngredients);
    if (ingredientsError) return fail(ingredientsError.message);
  }

  // Steps, with the helpers you kept: the whole list is replaced.
  const { error: stepsGone } = await supabase.from("recipe_steps").delete().eq("recipe_id", id);
  if (stepsGone) return fail(stepsGone.message);
  const steps = stepRows
    .map((r) => ({ text: String(r.text ?? "").trim().slice(0, 400), helpers: r.helpers ?? [] }))
    .filter((r) => r.text)
    .slice(0, 60);
  if (steps.length) {
    const { data, error: stepsError } = await supabase
      .from("recipe_steps")
      .insert(steps.map((st, i) => ({ household_id: household.id, recipe_id: id, position: i, text: st.text })))
      .select("id, position");
    if (stepsError) return fail(stepsError.message);
    const idAt = new Map(data.map((d) => [d.position, d.id]));
    const helperRows = steps.flatMap((st, i) =>
      st.helpers.flatMap((h) => {
        const kind = String(h.kind);
        if (!["timer", "heads_up", "oven", "doneness"].includes(kind)) return [];
        const minutes = positive(h.minutes, 4320);
        const temperature = positive(h.temperature, 600);
        const label = String(h.label ?? "").trim().slice(0, 80) || null;
        if ((kind === "timer" || kind === "heads_up") && !minutes) return [];
        if ((kind === "oven" || kind === "doneness") && !temperature) return [];
        return [
          {
            household_id: household.id,
            step_id: idAt.get(i)!,
            kind,
            minutes: minutes === null ? null : Math.round(minutes),
            temperature: temperature === null ? null : Math.round(temperature),
            label: kind === "heads_up" ? (label ?? "Get ready") : label,
          },
        ];
      }),
    );
    if (helperRows.length) {
      const { error: helperError } = await supabase.from("step_helpers").insert(helperRows);
      if (helperError) return fail(helperError.message);
    }
  }

  // Heads-ups for meals already planned with this dish.
  const today = localDateOf(new Date(), household.settings.timeZone);
  const { data: planned } = await supabase.from("meals").select("id").eq("recipe_id", id).eq("status", "planned").gte("date", addDays(today, -1));
  for (const m of planned ?? []) await syncHeadsUps(household.id, m.id, household.settings.timeZone);
  await log(household.id, "recipe_saved", "recipe", id, { name });
  refresh();
  return { ok: true };
}

export async function removeRecipe(formData: FormData) {
  const household = await requireHousehold();
  const id = text(formData, "id");
  const name = text(formData, "name");
  const supabase = await createClient();
  const { error } = await supabase.from("recipes").delete().eq("id", id);
  if (error) back(formData, "error", error.message);
  await log(household.id, "recipe_removed", "recipe", id, { name });
  refresh();
  back(formData, "message", `Removed ${name}.`, { recipe: null, tab: null });
}

/**
 * Adds a dish: typed in (just a name), pasted, or read from a web link.
 * Every way makes the dish and opens it in the dish editor to fill in or
 * check over (Connor, 2026-11-11: one way in for every dish).
 */
export async function importRecipe(formData: FormData) {
  const household = await requireHousehold();
  const mode = text(formData, "mode");
  const role = readRole(formData);
  let recipe: ImportedRecipe | null = null;
  if (mode === "type") {
    if (!text(formData, "name")) back(formData, "error", "A dish needs a name.");
    recipe = { name: "", serves: null, handsOnMinutes: null, totalMinutes: null, ingredients: [], steps: [], sourceUrl: null };
  } else if (mode === "link") {
    const url = text(formData, "url");
    if (!/^https?:\/\/[^\s]+$/i.test(url)) back(formData, "error", "Paste the whole link, starting with https://");
    try {
      const res = await fetch(url, { headers: { "User-Agent": "Almanac recipe import", Accept: "text/html" }, signal: AbortSignal.timeout(10000) });
      if (!res.ok) back(formData, "error", `That page didn't open (${res.status}). Try pasting the recipe instead.`);
      recipe = parseRecipeHtml((await res.text()).slice(0, 3_000_000), url);
    } catch (e) {
      if (e instanceof Error && e.message === "NEXT_REDIRECT") throw e;
      if (e && typeof e === "object" && "digest" in e) throw e;
      back(formData, "error", "Couldn't reach that page. Try pasting the recipe instead.");
    }
    if (!recipe) back(formData, "error", "That page doesn't have a recipe Almanac can read. Try pasting it instead.");
  } else {
    const raw = text(formData, "text");
    if (raw.length < 10) back(formData, "error", "Paste the recipe first.");
    recipe = parseRecipeText(raw.slice(0, 20000));
  }
  const name = text(formData, "name") || recipe.name || "New recipe";
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recipes")
    .insert({
      household_id: household.id,
      name: name.slice(0, 80),
      icon: null,
      role,
      serves: recipe.serves && recipe.serves <= 50 ? recipe.serves : 4,
      hands_on_minutes: recipe.handsOnMinutes && recipe.handsOnMinutes <= 1440 ? recipe.handsOnMinutes : null,
      total_minutes: recipe.totalMinutes && recipe.totalMinutes <= 2880 ? recipe.totalMinutes : null,
      source_url: recipe.sourceUrl,
    })
    .select("id")
    .single();
  if (error) back(formData, "error", error.message);
  const ingredients = [];
  for (const [i, ing] of recipe.ingredients.slice(0, 80).entries()) {
    ingredients.push({
      household_id: household.id,
      recipe_id: data.id,
      item_id: await findOrCreateItem(supabase, household.id, ing.name),
      amount: ing.amount,
      unit: ing.unit,
      note: ing.note,
      put_away_if_skipped: guessAisle(ing.name) === "Meat",
      position: i,
    });
  }
  if (ingredients.length) await supabase.from("recipe_ingredients").insert(ingredients);
  if (recipe.steps.length) {
    await supabase.from("recipe_steps").insert(recipe.steps.slice(0, 60).map((s, i) => ({ household_id: household.id, recipe_id: data.id, position: i, text: s })));
  }
  await log(household.id, mode === "type" ? "recipe_added" : "recipe_imported", "recipe", data.id, { name, from: mode });
  refresh();
  if (mode === "type") redirect(`/meals/library?show=${role}&recipe=${data.id}&tab=basics`);
  redirect(
    `/meals/library?show=${role}&recipe=${data.id}&tab=steps&message=${encodeURIComponent(
      `Brought in ${recipe.ingredients.length} ingredients and ${recipe.steps.length} steps. Check them, and keep the helpers you want.`,
    )}`,
  );
}

export async function setItemAisle(formData: FormData) {
  await requireHousehold();
  const aisle = text(formData, "aisle");
  if (!aisle) back(formData, "error", "Pick an aisle.");
  const supabase = await createClient();
  const { error } = await supabase.from("items").update({ aisle: aisle.slice(0, 30) }).eq("id", text(formData, "id"));
  if (error) back(formData, "error", error.message);
  refresh();
  backQuietly(formData);
}

