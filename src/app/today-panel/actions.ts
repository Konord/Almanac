"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireHousehold } from "@/lib/household";
import { BOX_ID } from "@/lib/panel-boxes";
import { boxedHref } from "@/lib/panel-boxes";
import { ROUTINE_AWAY_COOKIE } from "./prefs";

/**
 * Which box the Today panel shows is in the page's address (?box=), not
 * remembered: arriving on a calendar page always shows the Daily List
 * (Connor, 2026-11-26), and flipping to another box only lasts while you
 * stay on that page.
 */

/** Only our own calendar and Today pages, never another website. */
function safe(value: string): string {
  return /^\/(calendar)?(\?[\w=&%.:-]*)?$/.test(value) ? value : "/calendar";
}

/** Shows "Up next", the daily list ("today") or one list in the working part of the panel. */
export async function pickPanelTab(formData: FormData) {
  await requireHousehold();
  const tab = String(formData.get("tab") ?? "");
  const back = safe(String(formData.get("returnTo") ?? ""));
  redirect(BOX_ID.test(tab) ? boxedHref(back, tab) : back);
}

/**
 * Closes the routine that opened by itself and goes back to the boxes; it
 * stays closed until a routine starts later than `startMin` today.
 */
export async function leaveRoutines(formData: FormData) {
  await requireHousehold();
  const date = String(formData.get("date") ?? "");
  const startMin = Number(formData.get("startMin") ?? NaN);
  if (/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isInteger(startMin) && startMin >= 0 && startMin < 24 * 60) {
    (await cookies()).set(ROUTINE_AWAY_COOKIE, `${date}@${startMin}`, { path: "/", maxAge: 60 * 60 * 24 * 2, sameSite: "lax" });
  }
  redirect(safe(String(formData.get("returnTo") ?? "")));
}
