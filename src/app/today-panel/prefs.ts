import { cookies } from "next/headers";
import { DAILY_OPEN_COOKIE } from "@/lib/panel-boxes";

/** Whether this screen last had the Daily List pulled out on Week and Month. */
export async function readPanelPrefs(): Promise<{ open: boolean }> {
  const store = await cookies();
  // Set in the browser by the Daily List drawer (drawer.tsx), so opening it needs no trip to the server.
  return { open: store.get(DAILY_OPEN_COOKIE)?.value !== "0" };
}

/**
 * Flipping away from a routine that opened by itself sticks until the next
 * routine starts (Connor, 2026-12-15). The cookie holds the day and the
 * start of the latest routine that was on then: "2026-12-15@420".
 */
export const ROUTINE_AWAY_COOKIE = "almanac-routine-away";

/** The day and start minute of the routines last flipped away from, if any. */
export async function readRoutineAway(): Promise<{ date: string; startMin: number } | null> {
  const value = (await cookies()).get(ROUTINE_AWAY_COOKIE)?.value ?? "";
  const match = /^(\d{4}-\d{2}-\d{2})@(\d{1,4})$/.exec(value);
  return match ? { date: match[1], startMin: Number(match[2]) } : null;
}
