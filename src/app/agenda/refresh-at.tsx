"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Asks for a fresh Agenda the moment the next card's time is over, so it
 * slips off the top and the next thing takes the top spot (Connor,
 * 2026-12-15: no Now line). Draws nothing.
 */
export function RefreshAt({ times }: { times: string[] }) {
  const router = useRouter();
  const next = times.map((t) => new Date(t).getTime()).reduce((a, b) => Math.min(a, b), Infinity);
  useEffect(() => {
    if (!Number.isFinite(next)) return;
    // A second late, so the server sees it as over; timers past ~24 days don't work, and a day is plenty.
    const wait = Math.min(Math.max(next - Date.now() + 1000, 1000), 24 * 60 * 60_000);
    const id = setTimeout(() => router.refresh(), wait);
    return () => clearTimeout(id);
  }, [next, router]);
  return null;
}
