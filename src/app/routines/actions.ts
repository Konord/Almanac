"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireHousehold } from "@/lib/household";
import { routineProgress } from "@/lib/routines";
import { createClient } from "@/lib/supabase/server";
import { isLocalDate } from "@/lib/time";

/*
 * Like the other screens: each action re-checks the signed-in household,
 * the database's security rules check again, and changes are logged.
 */

/** Where to go back to: the routines screen or the Today screen. */
function returnPath(formData: FormData): string {
  const value = String(formData.get("returnTo") ?? "");
  // Only our own pages, never another website.
  return /^\/(routines(\/manage|\/habits)?|calendar)?(\?[\w=&%.:-]*)?$/.test(value) ? value : "/routines";
}

function back(formData: FormData, kind: "error" | "message", text: string): never {
  const path = returnPath(formData);
  const [base, query = ""] = path.split("?");
  const params = new URLSearchParams(query);
  params.delete("error");
  params.delete("message");
  params.set(kind, text);
  redirect(`${base}?${params.toString()}`);
}

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

async function log(householdId: string, action: string, targetType: string, targetId: string, details: Record<string, string>) {
  const supabase = await createClient();
  await supabase.from("activity_log").insert({
    household_id: householdId,
    action,
    target_type: targetType,
    target_id: targetId,
    details,
  });
}

function refresh() {
  revalidatePath("/routines");
  revalidatePath("/");
}

// ---------------------------------------------------------------------------
// Who has which routine
// ---------------------------------------------------------------------------

export async function setAssignmentActive(formData: FormData) {
  await requireHousehold();
  const id = text(formData, "id");
  const active = text(formData, "active") === "true";
  const supabase = await createClient();
  const { error } = await supabase.from("routine_assignments").update({ active }).eq("id", id);
  if (error) back(formData, "error", error.message);
  refresh();
  back(formData, "message", active ? "Routine back on." : "Routine paused.");
}

export async function removeAssignment(formData: FormData) {
  await requireHousehold();
  const id = text(formData, "id");
  const supabase = await createClient();
  const { error } = await supabase.from("routine_assignments").delete().eq("id", id);
  if (error) back(formData, "error", error.message);
  refresh();
  back(formData, "message", "Removed.");
}

// ---------------------------------------------------------------------------
// Ticking steps off
// ---------------------------------------------------------------------------

/** True for a Together routine: one checklist for everyone on it. */
async function isTogether(templateId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("routine_templates").select("together").eq("id", templateId).maybeSingle();
  return data?.together ?? false;
}

/** Ticks a step, or unticks it if it was already ticked. */
export async function toggleStep(formData: FormData) {
  const household = await requireHousehold();
  const memberId = text(formData, "memberId");
  const stepId = text(formData, "stepId");
  const templateId = text(formData, "templateId");
  const date = text(formData, "date");
  if (!isLocalDate(date)) back(formData, "error", "That date doesn't look right.");

  const supabase = await createClient();
  // A Together routine's ticks belong to the routine (no member), so anyone's tap counts for everyone.
  const owner = (await isTogether(templateId)) ? null : memberId;
  const mine = supabase.from("routine_checks").select("id").eq("step_id", stepId).eq("check_date", date);
  const { data: existing } = await (owner ? mine.eq("member_id", owner) : mine.is("member_id", null)).maybeSingle();

  if (existing) {
    const { error } = await supabase.from("routine_checks").delete().eq("id", existing.id);
    if (error) back(formData, "error", error.message);
  } else {
    const { error } = await supabase
      .from("routine_checks")
      .insert({ household_id: household.id, member_id: owner, step_id: stepId, check_date: date });
    if (error) back(formData, "error", error.message);

    // Note when someone starts or finishes a routine (the doc's activity hooks).
    const ticks = supabase.from("routine_checks").select("step_id").eq("check_date", date);
    const [{ data: steps }, { data: checks }, { data: template }] = await Promise.all([
      supabase.from("routine_steps").select("id, position, target_time, essential").eq("template_id", templateId),
      owner ? ticks.eq("member_id", owner) : ticks.is("member_id", null),
      supabase.from("routine_templates").select("name").eq("id", templateId).maybeSingle(),
    ]);
    const routineSteps = steps ?? [];
    const ids = new Set(routineSteps.map((s) => s.id));
    const done = new Set((checks ?? []).map((c) => c.step_id).filter((id) => ids.has(id)));
    const details = { member_id: memberId, date, name: template?.name ?? "" };
    if (done.size === 1) await log(household.id, "routine_started", "routine", templateId, details);
    if (routineProgress(routineSteps, done).complete) await log(household.id, "routine_done", "routine", templateId, details);
  }

  refresh();
  redirect(returnPath(formData));
}

/**
 * Ticks several steps at once: the daily list's one row for a whole
 * routine ticks every step of it that's still open.
 */
export async function tickSteps(formData: FormData) {
  const household = await requireHousehold();
  const memberId = text(formData, "memberId");
  const templateId = text(formData, "templateId");
  const date = text(formData, "date");
  const stepIds = formData.getAll("stepId").map(String).filter(Boolean);
  if (!isLocalDate(date)) back(formData, "error", "That date doesn't look right.");
  if (stepIds.length === 0) redirect(returnPath(formData));

  const supabase = await createClient();
  if (await isTogether(templateId)) {
    // Shared ticks: add the ones that aren't there yet.
    const { data: have } = await supabase.from("routine_checks").select("step_id").is("member_id", null).eq("check_date", date).in("step_id", stepIds);
    const missing = stepIds.filter((id) => !(have ?? []).some((c) => c.step_id === id));
    if (missing.length > 0) {
      const { error } = await supabase.from("routine_checks").insert(missing.map((step_id) => ({ household_id: household.id, member_id: null, step_id, check_date: date })));
      if (error) back(formData, "error", error.message);
    }
  } else {
    const { error } = await supabase.from("routine_checks").upsert(
      stepIds.map((step_id) => ({ household_id: household.id, member_id: memberId, step_id, check_date: date })),
      { onConflict: "member_id,step_id,check_date", ignoreDuplicates: true },
    );
    if (error) back(formData, "error", error.message);
  }
  const { data: template } = await supabase.from("routine_templates").select("name").eq("id", templateId).maybeSingle();
  await log(household.id, "routine_done", "routine", templateId, { member_id: memberId, date, name: template?.name ?? "" });
  refresh();
  redirect(returnPath(formData));
}

export async function endRoutine(formData: FormData) {
  const household = await requireHousehold();
  const memberId = text(formData, "memberId");
  const templateId = text(formData, "templateId");
  const date = text(formData, "date");
  const reopen = text(formData, "reopen") === "true";
  if (!isLocalDate(date)) back(formData, "error", "That date doesn't look right.");
  const supabase = await createClient();
  // A Together routine ended by anyone is ended for everyone, so opening it again clears every end.
  const ends = supabase.from("routine_ends").delete().eq("template_id", templateId).eq("end_date", date);
  const { error } = reopen
    ? await ((await isTogether(templateId)) ? ends : ends.eq("member_id", memberId))
    : await supabase
        .from("routine_ends")
        .upsert({ household_id: household.id, member_id: memberId, template_id: templateId, end_date: date }, { onConflict: "member_id,template_id,end_date" });
  if (error) back(formData, "error", error.message);
  if (!reopen) await log(household.id, "routine_ended", "routine", templateId, { member_id: memberId, date });
  refresh();
  redirect(returnPath(formData));
}
