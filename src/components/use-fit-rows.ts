"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

/*
 * How many rows of a list fit in the room it has (Connor, 2026-11-11:
 * "menus should scale with the screen size; only spill over when full").
 * The list must be stretched to the room it has (flex-1 min-h-0), not sized
 * by its rows. Its shortest row is measured, and the count follows the screen
 * as it changes. Until it's measured (on the server), `fallback` is used.
 */
export function useFitRows<T extends HTMLElement>(fallback: number): [(el: T | null) => void, number] {
  const [el, setEl] = useState<T | null>(null);
  const [count, setCount] = useState(fallback);
  const ref = useCallback((node: T | null) => setEl(node), []);
  const countRef = useRef(count);
  useLayoutEffect(() => {
    countRef.current = count;
  }, [count]);

  useLayoutEffect(() => {
    if (!el) return;
    /*
     * A count that overflowed is never tried again until the list changes
     * size. Without this, a list whose rows differ in height (a two-line
     * name, a short "+ N more" row) could flip between two counts forever
     * and freeze the screen (the Planner's Plans, 2027-01-02).
     */
    let tooMany = Infinity;
    let room0 = -1;
    const measure = () => {
      // The shortest row is the usual one (an open row can take the room of two).
      const heights = [...el.children].map((c) => c.getBoundingClientRect().height).filter((h) => h > 0);
      if (heights.length === 0) return;
      const row = Math.min(...heights);
      const style = getComputedStyle(el);
      const gap = parseFloat(style.rowGap) || 0;
      const room = el.clientHeight - (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0);
      if (Math.abs(room - room0) > 0.5) {
        room0 = room;
        tooMany = Infinity;
      }
      // Rows can be taller than the shortest one (a name on two lines, UI
      // audit H6): count the rows showing that fit whole, then add as many
      // usual rows as the room left over takes.
      let used = 0;
      let fitted = 0;
      for (const h of heights) {
        const next = used + (fitted > 0 ? gap : 0) + h;
        if (next > room + 0.5) break;
        used = next;
        fitted += 1;
      }
      const overflowing = fitted < heights.length;
      if (overflowing) tooMany = Math.min(tooMany, countRef.current);
      const extra = overflowing ? 0 : Math.floor((room - used) / (row + gap));
      setCount(Math.max(1, Math.min(fitted + Math.max(0, extra), tooMany - 1)));
    };
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    // Different rows (another page, a longer name) can need a new count.
    const rows = new MutationObserver(measure);
    rows.observe(el, { childList: true, subtree: true, characterData: true });
    return () => {
      watcher.disconnect();
      rows.disconnect();
    };
  }, [el]);

  return [ref, count];
}
