"use client";

import { useEffect } from "react";
import { setKitchenScreen, setSoundSetup, sfx } from "@/lib/sfx";
import type { SoundName, SoundSettings } from "@/lib/sounds";
import { useLauncher } from "./launcher-store";

/*
 * The sounds that don't belong to one component (see lib/sounds.ts for the
 * list, lib/sfx.ts for when a sound may play):
 *
 * - <SoundSetup> hands the household's sound settings to the player.
 * - <SoundTaps> listens once, for the whole app, for taps that remove
 *   something: any button named "Remove …" or "Delete …" (the app's one
 *   word for taking things away) plays the paper rip, and "Take … off"
 *   plays the soft pluck. A button named just "Save" plays the two notes.
 *   A button can say
 *   otherwise with data-sound: "none" for a Remove that only asks "are you
 *   sure?", or another sound's name.
 * - <SoundOverlays> plays "open" when something opens over the screen (a
 *   sheet, a card, a picker, the "more" menu: anything with role="dialog"
 *   or role="menu") and "close" when it goes. The tray and the Daily List
 *   slide rather than appear, so they play their own (menu-tray.tsx,
 *   today-panel/drawer.tsx).
 */

export function SoundSetup({ settings, timeZone }: { settings: SoundSettings; timeZone: string }) {
  const { helper } = useLauncher();
  useEffect(() => setSoundSetup({ settings, timeZone }), [settings, timeZone]);
  // Sounds are on by default only on the kitchen PC (where the launcher helper runs).
  useEffect(() => setKitchenScreen(Boolean(helper)), [helper]);
  return null;
}

const NAMES: readonly string[] = ["cross", "done", "untick", "open", "close", "delete", "timer", "shuffle", "save", "app"] satisfies SoundName[];

function soundFor(target: EventTarget | null): SoundName | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest<HTMLElement>('[data-sound], button, a[href], [role="button"]');
  if (!el || el.matches(':disabled, [aria-disabled="true"]')) return null;
  const asked = el.closest<HTMLElement>("[data-sound]")?.dataset.sound;
  if (asked) return NAMES.includes(asked) ? (asked as SoundName) : null;
  const name = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim();
  if (/^(Remove|Delete)\b/.test(name)) return "delete";
  // A plain Save button (a form's own). The header's Save plays it itself once the save went through (unsaved-changes.tsx).
  if (/^Save$/.test(name)) return "save";
  // "Take the peas off", "Take this time away": lighter than removing for good.
  return /^Take\b.*\b(off|away)$/.test(name) ? "untick" : null;
}

export function SoundTaps() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const name = soundFor(e.target);
      if (name) sfx(name);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}

/** Things that open over the screen: sheets, cards, pickers, the "more" menu. */
const OVERLAYS = '[role="dialog"], [role="menu"]';

function overlaysShowing(): number {
  let n = 0;
  // Screens kept alive in the background still have their sheets in the page, hidden: only count what shows.
  for (const el of document.querySelectorAll<HTMLElement>(OVERLAYS)) if (el.checkVisibility?.() ?? el.offsetParent !== null) n += 1;
  return n;
}

export function SoundOverlays() {
  useEffect(() => {
    let showing = overlaysShowing();
    let frame = 0;
    const check = () => {
      frame = 0;
      const now = overlaysShowing();
      if (now > showing) sfx("open");
      else if (now < showing) sfx("close");
      showing = now;
    };
    // The page changes many times in a moment: look once per frame at most.
    const watcher = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(check);
    });
    watcher.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "style", "class"] });
    return () => {
      watcher.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}
