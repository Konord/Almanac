"use server";

import { revalidatePath } from "next/cache";
import { requireHousehold } from "@/lib/household";
import { createClient } from "@/lib/supabase/server";

/*
 * The Health box's one-tap actions (Connor, 2026-12-23): marking someone
 * sick or better, undoing or moving back a dose just logged, and adding a
 * medicine right where it's used. Logging itself is logHealth.
 */

type Result = { ok: true } | { ok: false; error: string };

function refresh() {
  revalidatePath("/habits/health");
  revalidatePath("/calendar");
  revalidatePath("/");
}

/** Marks a person sick from now (a tap on their name under "Who's sick"). */
export async function startSick(memberId: string): Promise<Result> {
  const household = await requireHousehold();
  const supabase = await createClient();
  const { data: open } = await supabase.from("sick_days").select("id").eq("member_id", memberId).is("ended_at", null).maybeSingle();
  if (open) return { ok: true };
  const { error } = await supabase.from("sick_days").insert({ household_id: household.id, member_id: memberId });
  if (error) return { ok: false, error: error.message };
  refresh();
  return { ok: true };
}

/** They're better: their sick day ends now. */
export async function endSick(memberId: string): Promise<Result> {
  await requireHousehold();
  const supabase = await createClient();
  const { error } = await supabase.from("sick_days").update({ ended_at: new Date().toISOString() }).eq("member_id", memberId).is("ended_at", null);
  if (error) return { ok: false, error: error.message };
  refresh();
  return { ok: true };
}

/** Undo: takes away an entry just logged. */
export async function undoHealthLog(id: string): Promise<Result> {
  await requireHousehold();
  const supabase = await createClient();
  const { error } = await supabase.from("health_logs").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  refresh();
  return { ok: true };
}

/** "Earlier?": moves an entry just logged back in time (up to a day). */
export async function moveHealthLogBack(id: string, minutes: number): Promise<Result> {
  await requireHousehold();
  const supabase = await createClient();
  const { data: log } = await supabase.from("health_logs").select("logged_at").eq("id", id).maybeSingle();
  if (!log) return { ok: false, error: "That entry is gone." };
  const back = Math.min(Math.max(0, Math.round(minutes)), 24 * 60);
  const when = new Date(new Date(log.logged_at).getTime() - back * 60_000).toISOString();
  const { error } = await supabase.from("health_logs").update({ logged_at: when }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  refresh();
  return { ok: true };
}

export type NewMedicine = {
  name: string;
  icon: string | null;
  waitMinutes: number | null;
  maxPerDay: number | null;
  /** How much each person takes, by member id; a person left out doesn't take it. */
  amounts: Record<string, string>;
};

/**
 * Adds a medicine from the Health box. It goes into the household's first
 * medicine tracker (made, as "Medicine", if there's none yet), and everyone
 * given an amount is added to that tracker.
 */
export async function addMedicine(m: NewMedicine): Promise<Result> {
  const household = await requireHousehold();
  const supabase = await createClient();
  const name = m.name.trim().slice(0, 40);
  if (!name) return { ok: false, error: "Give it a name." };
  const people = Object.entries(m.amounts).filter(([, a]) => a.trim());
  if (people.length === 0) return { ok: false, error: "Give at least one person an amount." };

  let { data: tracker } = await supabase.from("health_trackers").select("id").eq("kind", "medicine").order("sort_order").limit(1).maybeSingle();
  if (!tracker) {
    const made = await supabase.from("health_trackers").insert({ household_id: household.id, name: "Medicine", icon: "💊", kind: "medicine", sort_order: 0 }).select("id").single();
    if (made.error) return { ok: false, error: made.error.message };
    tracker = made.data;
  }
  const { data: have } = await supabase.from("health_tracker_members").select("member_id").eq("tracker_id", tracker.id);
  const missing = people.map(([id]) => id).filter((id) => !(have ?? []).some((h) => h.member_id === id));
  if (missing.length) {
    const { error } = await supabase.from("health_tracker_members").insert(missing.map((member_id) => ({ tracker_id: tracker.id, member_id, household_id: household.id })));
    if (error) return { ok: false, error: error.message };
  }
  const { count } = await supabase.from("health_choices").select("id", { count: "exact", head: true }).eq("tracker_id", tracker.id);
  const { data: choice, error } = await supabase
    .from("health_choices")
    .insert({
      household_id: household.id,
      tracker_id: tracker.id,
      name,
      icon: m.icon || null,
      wait_minutes: m.waitMinutes && m.waitMinutes > 0 ? m.waitMinutes : null,
      max_per_day: m.maxPerDay && m.maxPerDay > 0 ? m.maxPerDay : null,
      sort_order: count ?? 0,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.message };
  const { error: amountError } = await supabase
    .from("health_choice_amounts")
    .insert(people.map(([member_id, amount]) => ({ choice_id: choice.id, member_id, household_id: household.id, amount: amount.trim().slice(0, 20) })));
  if (amountError) return { ok: false, error: amountError.message };
  refresh();
  return { ok: true };
}
