"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { nowText } from "@/lib/time-text";

/**
 * The red Now line crossing the event that's happening, at how far through
 * it we are (Connor, 2026-12-15: "the red bar should cut through it as the
 * event moves along"). It moves by itself; when the event ends, the page
 * is asked again so the card fades and the line goes back between cards.
 */
export function NowThrough({
  startsAt,
  endsAt,
  locale,
  timeZone,
  label = true,
}: {
  startsAt: string;
  endsAt: string;
  locale: string;
  timeZone: string;
  /** The "Now 7:05" pill on the right. Routine cards go without (Connor, 2026-12-15: rather lose the time than the line). */
  label?: boolean;
}) {
  const router = useRouter();
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();
  // 0 until the browser takes over: the server doesn't know when the page is looked at.
  const [now, setNow] = useState(0);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 15_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    if (now !== 0 && now >= end) router.refresh();
  }, [now, end, router]);

  if (now === 0 || now < start || now >= end) return null;
  const share = (now - start) / (end - start);
  return (
    <span aria-hidden className="pointer-events-none absolute inset-x-0 z-10 flex -translate-y-1/2 items-center" style={{ top: `${Math.min(0.97, Math.max(0.03, share)) * 100}%` }}>
      <span className="ml-[-0.35rem] size-[0.9rem] shrink-0 rounded-full bg-now" />
      <span className="h-[0.2rem] flex-1 bg-now" />
      {label ? (
        <span className="tabular mr-3 shrink-0 rounded-full bg-now px-3 py-[0.15rem] text-[1.125rem] leading-tight font-extrabold text-white">Now {nowText(locale, timeZone, new Date(now))}</span>
      ) : null}
    </span>
  );
}
