"use server";

import { revalidatePath } from "next/cache";
import { requireHousehold } from "@/lib/household";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDateOf } from "@/lib/time";
import { choreSchedule } from "../chores/plan";
import { doChoreToday } from "../chores/manager-actions";
import { skipChoreNow } from "../chores/skip";

/*
 * What a swipe on a Daily List row offers (Connor, 2026-12-15): an
 * hourglass for "tomorrow", a swap for a chore that can't be done today,
 * and edit. Each returns a problem to show, or null.
 */

function refresh() {
  revalidatePath("/");
  revalidatePath("/calendar");
  revalidatePath("/lists");
  revalidatePath("/chores");
}

/**
 * Tomorrow. A to-do moves to tomorrow. A chore is skipped for today: an
 * occasional one waits until tomorrow and the chore planner finds it a
 * day; a regular one comes back on its next chore day.
 */
export async function putOffToTomorrow(id: string): Promise<string | null> {
  const household = await requireHousehold();
  const today = localDateOf(new Date(), household.settings.timeZone);
  const supabase = await createClient();
  const { data: task, error } = await supabase.from("task_instances").select("id, template_id, due_date, status").eq("id", id).maybeSingle();
  if (error) return error.message;
  if (!task || task.status !== "open") return "That one isn't on the list any more.";
  if (task.template_id) {
    try {
      await skipChoreNow(task.template_id, today);
    } catch (e) {
      return e instanceof Error ? e.message : "That didn't work.";
    }
  } else {
    const from = task.due_date && task.due_date > today ? task.due_date : today;
    const { error: moveError } = await supabase.from("task_instances").update({ due_date: addDays(from, 1) }).eq("id", id);
    if (moveError) return moveError.message;
  }
  refresh();
  return null;
}

/**
 * Swap a chore that can't be done today for another one: this one is
 * skipped for today (see putOffToTomorrow), and the occasional chore the
 * planner had soonest on a later day comes to today instead, preferring
 * one that belongs to today's chore days.
 */
export async function swapChore(id: string): Promise<string | null> {
  const household = await requireHousehold();
  const today = localDateOf(new Date(), household.settings.timeZone);
  const supabase = await createClient();
  const { data: task, error } = await supabase.from("task_instances").select("id, template_id, status").eq("id", id).maybeSingle();
  if (error) return error.message;
  if (!task?.template_id || task.status !== "open") return "Only a chore can be swapped.";

  const { chores, plan } = await choreSchedule(household, today, household.settings.timeZone, false);
  const byId = new Map(chores.map((c) => [c.id, c]));
  const todayDays = new Set((plan.days[0]?.choreDays ?? []).map((d) => d.id));
  const later = plan.days
    .slice(1)
    .flatMap((d) => d.items)
    .filter((item) => item.kind === "generated" && item.id !== task.template_id && !item.pinned)
    .map((item) => byId.get(item.id))
    .filter((c): c is NonNullable<typeof c> => c !== undefined && c.active);
  const pick = later.find((c) => c.chore_day_ids.some((d) => todayDays.has(d))) ?? later[0];
  if (!pick) return "There's no other chore to swap in right now.";

  try {
    await skipChoreNow(task.template_id, today);
  } catch (e) {
    return e instanceof Error ? e.message : "That didn't work.";
  }
  const done = await doChoreToday(pick.id);
  if (!done.ok) return done.error;
  refresh();
  return null;
}
