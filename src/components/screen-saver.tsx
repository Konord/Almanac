"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { screenSaverPlan, type Painting, type SaverPlan } from "@/app/screen-saver/actions";
import { HELPER_URL } from "@/lib/launcher";
import { saverMode, toMinutes, type MatColour, type SaverMode } from "@/lib/screen-saver";
import { localDateOf, localTimeOf } from "@/lib/time";
import { useLauncher } from "./launcher-store";
import { useScreenSaverHere } from "./screen-saver-here";
import { useWallpaperPlaying } from "./wallpaper-playing";
import { YuleFire } from "./youtube-wallpaper";

/*
 * The art screen saver (2026-11-12): a painting in a mat over the whole
 * screen, like a Samsung Frame TV. See src/lib/screen-saver.ts for when it
 * comes on. One tap anywhere goes straight back to Almanac, and that tap
 * never presses anything underneath. The one exception is the brass plate
 * under the painting (2026-12-24): tapping it opens the painting's story in
 * a bubble over the painting, and the next tap anywhere else goes back to
 * Almanac as usual. Overnight it can turn the screen off
 * instead (through the launcher helper on the kitchen PC).
 *
 * It sits in the root layout, so it covers every screen, and it's always
 * there but hidden, so the painting is already loaded when it fades in.
 *
 * At Christmas the Yule log (src/lib/yule-log.ts) shows a crackling fire
 * in the painting's place. The fire is only there while it shows, so the
 * video isn't playing behind Almanac.
 */

/** How often it checks whether to come on. */
const TICK_MS = 5_000;
/** How often it asks for the plan (settings, meal times, the painting). */
const PLAN_MS = 5 * 60_000;
/** Settings › Screen saver's "Try it" button sends this. */
export const PREVIEW_EVENT = "almanac-screen-saver-preview";
/** Settings › Screen saver › Yule log's "Light it now" sends this, with the video and volume to try. */
export const YULE_PREVIEW_EVENT = "almanac-yule-preview";
type YulePreview = { video: string; volume: number };

// The bevel is the same board as the mat, a touch lighter where it's cut, and
// its faces are shaded toward a darker tone of that same board.
const MAT: Record<MatColour, { mat: string; core: string; shade: string }> = {
  white: { mat: "var(--color-mat-white)", core: "var(--color-board)", shade: "var(--color-mat-white-shade)" },
  cream: { mat: "var(--color-mat-cream)", core: "color-mix(in srgb, var(--color-mat-cream) 55%, var(--color-board))", shade: "var(--color-mat-cream-shade)" },
  charcoal: { mat: "var(--color-mat-charcoal)", core: "color-mix(in srgb, var(--color-mat-charcoal) 89%, var(--color-board))", shade: "var(--color-mat-charcoal-shade)" },
};

/** Taps on the label and the story stay on the screen saver (they don't count as using Almanac). */
const KEEP = "[data-saver-keep]";
const kept = (e: Event) => e.target instanceof Element && e.target.closest(KEEP) !== null;

async function screenPower(on: boolean) {
  try {
    await fetch(`${HELPER_URL}/screen`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on }), signal: AbortSignal.timeout(3000) });
  } catch {
    // No helper (or an older one): the screen just stays on, showing black.
  }
}

export function ScreenSaver() {
  const here = useScreenSaverHere();
  const { helper } = useLauncher();
  const enabled = here === "on" || (here === null && Boolean(helper));
  // A living wallpaper playing full screen counts as an open app: never covered.
  const wallpaper = useWallpaperPlaying();
  const appOpen = Boolean(helper && helper.open) || wallpaper;

  const [plan, setPlan] = useState<SaverPlan | null>(null);
  const [mode, setMode] = useState<SaverMode>("none");
  const [preview, setPreview] = useState(false);
  const [yulePreview, setYulePreview] = useState<YulePreview | null>(null);
  // When the screen was last touched (counted from when the page opened).
  const lastTouch = useRef(0);
  const swallowUntil = useRef(0);
  const startedAt = useRef<string | null>(null);
  const powered = useRef(true);
  const shownNow = useRef(false);
  const wakeNow = useRef<() => void>(() => {});

  const refresh = useCallback(async () => {
    try {
      setPlan(await screenSaverPlan(startedAt.current));
    } catch {
      // Keep the last plan; try again next time.
    }
  }, []);

  // The plan, while this screen uses the screen saver.
  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, PLAN_MS);
    return () => clearInterval(t);
  }, [enabled, refresh]);

  // Any touch, key or wheel counts as someone using the screen.
  useEffect(() => {
    lastTouch.current = Date.now();
    const touched = (e: Event) => {
      // Taps on the label, the story and the fire's "Tap for sound" button don't wake Almanac.
      if (kept(e)) return;
      lastTouch.current = Date.now();
      // A key wakes it too (a pointer wakes it through the cover's own handler).
      if (e.type === "keydown" && shownNow.current) wakeNow.current();
    };
    // The tap that wakes the screen must not also press what's underneath.
    const swallow = (e: Event) => {
      if (Date.now() < swallowUntil.current && !kept(e)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("pointerdown", touched, { capture: true, passive: true });
    window.addEventListener("keydown", touched, { capture: true, passive: true });
    window.addEventListener("wheel", touched, { capture: true, passive: true });
    window.addEventListener("click", swallow, { capture: true });
    return () => {
      window.removeEventListener("pointerdown", touched, { capture: true });
      window.removeEventListener("keydown", touched, { capture: true });
      window.removeEventListener("wheel", touched, { capture: true });
      window.removeEventListener("click", swallow, { capture: true });
    };
  }, []);

  // Settings' "Try it" shows the painting straight away, until a tap.
  useEffect(() => {
    const show = () => {
      setPreview(true);
      void refresh();
    };
    const fire = (e: Event) => {
      const d = (e as CustomEvent<YulePreview>).detail;
      if (d) setYulePreview(d);
    };
    window.addEventListener(PREVIEW_EVENT, show);
    window.addEventListener(YULE_PREVIEW_EVENT, fire);
    return () => {
      window.removeEventListener(PREVIEW_EVENT, show);
      window.removeEventListener(YULE_PREVIEW_EVENT, fire);
    };
  }, [refresh]);

  // Every few seconds: should it be on?
  const modeNow = useRef<SaverMode>("none");
  useEffect(() => {
    const tick = () => {
      let next: SaverMode = "none";
      const now = new Date();
      if (enabled && plan) {
        const date = localDateOf(now, plan.timeZone);
        next = saverMode({
          minute: toMinutes(localTimeOf(now, plan.timeZone)),
          weekday: new Date(`${date}T12:00:00Z`).getUTCDay(),
          idleMs: now.getTime() - lastTouch.current,
          settings: plan.settings,
          meals: plan.meals,
          appOpen,
        });
        // "Each time it starts": a new painting for each start.
        if (modeNow.current === "none" && next !== "none" && plan.settings.every === "start") {
          startedAt.current = now.toISOString();
          void refresh();
        }
      }
      modeNow.current = next;
      setMode(next);
    };
    tick();
    const t = setInterval(tick, TICK_MS);
    return () => clearInterval(t);
  }, [enabled, plan, appOpen, refresh]);

  // Overnight "screen off": ask the helper to turn the monitor off, and on again after.
  const off = mode === "off" && !preview && !yulePreview;
  useEffect(() => {
    if (off && powered.current) {
      powered.current = false;
      void screenPower(false);
    } else if (!off && !powered.current) {
      powered.current = true;
      void screenPower(true);
    }
  }, [off]);

  const painting = plan?.painting ?? null;
  const yule = yulePreview ?? (mode === "yule" && plan ? { video: plan.settings.yule.video, volume: plan.settings.yule.volume } : null);
  const showArt = !yule && (preview || mode === "art") && painting !== null;
  const shown = showArt || off || yule !== null;
  // Black behind the fire and the screen off, and still black while either fades away.
  const [dark, setDark] = useState(false);
  if (shown && dark !== (off || yule !== null)) setDark(off || yule !== null);

  // The story beside the painting, put away whenever the painting goes or changes.
  const [reading, setReading] = useState<string | null>(null);
  const storyOpen = showArt && painting !== null && reading === painting.src;

  const wake = () => {
    setReading(null);
    lastTouch.current = Date.now();
    swallowUntil.current = Date.now() + 700;
    setPreview(false);
    setYulePreview(null);
    modeNow.current = "none";
    setMode("none");
  };
  useEffect(() => {
    wakeNow.current = wake;
    shownNow.current = shown;
  });

  const mat = MAT[plan?.settings.mat ?? "white"];
  const label = plan?.settings.label ?? true;
  return (
    <div
      aria-hidden={!shown}
      onPointerDown={
        shown
          ? (e) => {
              if (e.target instanceof Element && e.target.closest(KEEP)) return;
              e.preventDefault();
              e.stopPropagation();
              swallowUntil.current = Date.now() + 700;
            }
          : undefined
      }
      onPointerUp={shown ? (e) => (e.target instanceof Element && e.target.closest(KEEP) ? undefined : wake()) : undefined}
      className={`fixed inset-0 z-[1000] grid place-items-center transition-opacity duration-700 ${shown ? "opacity-100" : "pointer-events-none opacity-0"} ${dark ? "bg-black" : "art-mat"}`}
      style={{ "--mat": mat.mat, "--core": mat.core, "--shade": mat.shade } as CSSProperties}
    >
      {yule && !off ? <YuleFire key={yule.video} video={yule.video} volume={yule.volume} /> : null}
      {painting && !off && !yule ? (
        <ArtView key={painting.src} painting={painting} label={label} storyOpen={storyOpen} onStory={(open) => setReading(open ? painting.src : null)} />
      ) : null}
    </div>
  );
}

/** The painting in its mat opening, with the brass plate under it and the story over it. */
export function ArtView({ painting, label, storyOpen, onStory }: { painting: Painting; label: boolean; storyOpen: boolean; onStory: (open: boolean) => void }) {
  return (
    <div className={`art-fade-in flex flex-col items-center ${label ? "art-labelled" : ""}`}>
      <div className="art-opening relative shrink-0">
        <Image src={painting.src} width={painting.width} height={painting.height} sizes="92vw" quality={90} alt="" draggable={false} loading="eager" />
        {storyOpen ? <Story painting={painting} /> : null}
      </div>
      {label ? <Plate painting={painting} onTap={() => onStory(!storyOpen)} /> : null}
    </div>
  );
}

/** Who made it and when, as one line: "Claude Monet, 1868–1869". */
function byLine(p: Painting): string {
  return [p.label.artist, p.label.year].filter(Boolean).join(", ");
}

/**
 * The museum plate under the painting (Connor, 2026-12-24): brushed brass
 * with notched ends and two screws, the title and the painter engraved in
 * one plain face. Tapping the plate opens the story (and taps on the plate
 * stay on the screen saver); any other tap goes back to Almanac as always.
 * A painting with no story file still opens the bubble, saying so, so a tap
 * on the plate never closes the screen saver by surprise.
 */
function Plate({ painting, onTap }: { painting: Painting; onTap: () => void }) {
  const by = byLine(painting);
  const words = (
    <>
      <span className="art-engraved block truncate">{painting.label.title}</span>
      {by ? <span className="art-engraved block truncate">{by}</span> : null}
    </>
  );
  return (
    <div className="art-plate-shadow">
      <button type="button" data-saver-keep onClick={onTap} aria-label={`About ${painting.label.title}`} className="art-plate">
        {words}
      </button>
    </div>
  );
}

/** The story, in a soft dark bubble over the painting. Any tap closes it (and the screen saver) as usual. */
function Story({ painting }: { painting: Painting }) {
  const by = byLine(painting);
  return (
    <div className="art-story-bubble">
      <p className="text-[1.375rem] leading-snug">{painting.label.title}</p>
      {by ? <p className="mb-[0.4rem] text-[1.125rem] opacity-80">{by}</p> : null}
      {painting.story ? (
        painting.story.map((p, i) => (
          <p key={i} className="text-[1.1875rem] leading-[1.55]">
            {p}
          </p>
        ))
      ) : (
        <p className="text-[1.1875rem] leading-[1.55] opacity-80">No story saved for this painting yet.</p>
      )}
    </div>
  );
}
