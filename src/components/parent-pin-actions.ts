"use server";

import { requireHousehold } from "@/lib/household";
import { createClient } from "@/lib/supabase/server";
import { PIN } from "@/lib/wallpapers";

/*
 * Checking a parent's PIN (Wallpapers' Manage, 2026-12-30; Settings on the
 * kitchen screen, 2026-12-30). The PIN is checked in the database against
 * every parent's PIN in the household.
 */

export async function checkParentPin(pin: string): Promise<boolean> {
  await requireHousehold();
  if (!PIN.test(pin)) return false;
  const supabase = await createClient();
  const { data } = await supabase.rpc("verify_parent_pin", { pin });
  return data === true;
}
