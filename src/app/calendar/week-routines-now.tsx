"use client";

import { useEffect, useState } from "react";
import { localTimeOf } from "@/lib/time";

/**
 * The red Now line in today's column of the Week's Routines view, inside
 * one stretch of hours (`from` to `to`, minutes since midnight). It moves
 * down by itself and shows only while now is inside the stretch.
 */
export function NowMark({ from, to, timeZone }: { from: number; to: number; timeZone: string }) {
  // -1 until the browser takes over: the server doesn't know when the page is looked at.
  const [now, setNow] = useState(-1);
  useEffect(() => {
    const tick = () => {
      const [h, m] = localTimeOf(new Date(), timeZone).split(":").map(Number);
      setNow(h * 60 + m);
    };
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [timeZone]);
  if (now < from || now >= to) return null;
  return (
    <span aria-hidden className="pointer-events-none absolute inset-x-0 z-10 flex -translate-y-1/2 items-center" style={{ top: `${((now - from) / (to - from)) * 100}%` }}>
      <span className="ml-[-0.35rem] size-[0.9rem] shrink-0 rounded-full bg-now" />
      <span className="h-[0.2rem] flex-1 bg-now" />
    </span>
  );
}
