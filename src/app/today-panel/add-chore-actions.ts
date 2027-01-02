"use server";

import { revalidatePath } from "next/cache";
import { draftProblem, ruleColumns, type DraftChoreDay, type DraftOccasional } from "@/lib/chore-manager";
import { requireHousehold } from "@/lib/household";
import { createClient } from "@/lib/supabase/server";
import { localDateOf } from "@/lib/time";
import { doChoreToday } from "../chores/manager-actions";
import { nextChores, type NextChore } from "../chores/next-chore";
import { choreSchedule } from "../chores/plan";
import type { ManagerMember } from "../chores/manager";

/*
 * The Daily List's "+" (Connor, 2027-01-02): bring an occasional chore
 * forward to today, picked from the next few that fit today, or make a
 * new occasional chore that starts today. Either way it goes straight on
 * today's Daily List and after that it's an ordinary occasional chore.
 */

/** How many chores "+ Occasional chore" offers (Connor: "5 or 6"). */
const CHOICES = 6;

export type AddChoreChoices = {
  choices: NextChore[];
  /** For the new-chore editor: the chore days to pick from, and the people. */
  days: DraftChoreDay[];
  members: ManagerMember[];
  weekStartsOn: 0 | 1;
};

/** What the "+" offers, loaded when it's tapped (so the Daily List itself stays quick). */
export async function loadAddChore(): Promise<AddChoreChoices> {
  const household = await requireHousehold();
  const today = localDateOf(new Date(), household.settings.timeZone);
  const schedule = await choreSchedule(household, today, household.settings.timeZone, false);
  // Chores already on today's list (made into tasks) aren't offered again.
  const supabase = await createClient();
  const { data: open } = await supabase.from("task_instances").select("template_id").eq("status", "open").eq("due_date", today).not("template_id", "is", null);
  const skip = (open ?? []).flatMap((t) => (t.template_id ? [t.template_id] : []));
  const days = [...schedule.choreDays].sort((a, b) => a.sort_order - b.sort_order);
  return {
    choices: nextChores(schedule, skip, CHOICES),
    days: days.map((d) => ({
      id: d.id,
      name: d.name,
      icon: d.icon,
      weekdays: d.weekdays,
      span: d.span,
      restrictive: d.restrictive,
      max_tasks: d.max_tasks,
      max_big: d.max_big,
      is_free: d.is_free,
      errands: Boolean(d.errands),
    })),
    members: schedule.members,
    weekStartsOn: household.settings.weekStartsOn,
  };
}

/** Puts a picked occasional chore on today's Daily List. Returns a problem to show, or null. */
export async function addOccasionalToday(choreId: string): Promise<string | null> {
  const done = await doChoreToday(choreId);
  return done.ok ? null : done.error;
}

/**
 * Saves a new occasional chore that starts today (its first time is
 * today) and puts it on today's Daily List. Returns a problem to show,
 * or null.
 */
export async function addNewChoreToday(chore: DraftOccasional, days: DraftChoreDay[]): Promise<string | null> {
  const household = await requireHousehold();
  const today = localDateOf(new Date(), household.settings.timeZone);
  const fresh: DraftOccasional = { ...chore, active: true, first_due: today };
  const problem = draftProblem({ days, regular: [], occasional: [fresh] });
  if (problem) return problem;

  const supabase = await createClient();
  const { data: dayRows, error: dayError } = await supabase.from("chore_days").select("id");
  if (dayError) return dayError.message;
  const known = new Set((dayRows ?? []).map((d) => d.id));
  if (fresh.chore_day_ids.some((id) => !known.has(id))) return `One of ${fresh.name.trim()}'s chore days is gone. Pick its days again.`;

  const { data: last } = await supabase.from("task_templates").select("sort_order").eq("kind", "generated").order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { data: saved, error } = await supabase
    .from("task_templates")
    .insert({
      household_id: household.id,
      kind: "generated",
      name: fresh.name.trim(),
      icon: fresh.icon || null,
      tags: fresh.tags,
      at_time: fresh.at_time || null,
      default_assignee_id: fresh.assignee_id,
      notes: fresh.notes?.trim() || null,
      active: true,
      visibility: fresh.visibility,
      // After the Chore Manager's occasional chores.
      sort_order: Math.max(100, (last?.sort_order ?? 99) + 1),
      ...ruleColumns(fresh),
      first_due: today,
    } as never)
    .select("id")
    .single();
  if (error) return error.message;
  const id = (saved as { id: string }).id;

  const undo = async (message: string) => {
    await supabase.from("task_templates").delete().eq("id", id);
    return message;
  };
  if (fresh.chore_day_ids.length > 0) {
    const { error: linkError } = await supabase
      .from("task_template_chore_days")
      .insert([...new Set(fresh.chore_day_ids)].map((chore_day_id) => ({ household_id: household.id, template_id: id, chore_day_id })));
    if (linkError) return undo(linkError.message);
  }
  if (fresh.heads_ups.length > 0) {
    const { error: headsError } = await supabase.from("heads_ups").insert(
      fresh.heads_ups.map((h, at) => ({
        household_id: household.id,
        chore_id: id,
        label: h.label.trim(),
        minutes_before: h.minutes_before,
        makes: h.makes,
        sort_order: at,
      })),
    );
    if (headsError) return undo(headsError.message);
  }

  const done = await doChoreToday(id);
  if (!done.ok) return undo(done.error);
  revalidatePath("/review");
  return null;
}
