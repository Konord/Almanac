"use client";

import { Info, X } from "@phosphor-icons/react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { screenSaverPlan, type Painting, type SaverPlan } from "@/app/screen-saver/actions";
import { HELPER_URL } from "@/lib/launcher";
import { saverMode, toMinutes, type MatColour, type SaverMode } from "@/lib/screen-saver";
import { localDateOf, localTimeOf } from "@/lib/time";
import { useLauncher } from "./launcher-store";
import { useScreenSaverHere } from "./screen-saver-here";
import { YuleFire } from "./yule-log";

/*
 * The art screen saver (2026-11-12): a painting in a mat over the whole
 * screen, like a Samsung Frame TV. See src/lib/screen-saver.ts for when it
 * comes on. One tap anywhere goes straight back to Almanac, and that tap
 * never presses anything underneath. The one exception is the museum label
 * on the mat (2026-12-23): its About button opens the painting's story
 * beside it, and Close puts it away again. Overnight it can turn the screen off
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
// The label's words: dark on the white and cream boards, light on charcoal.
const MAT: Record<MatColour, { mat: string; core: string; shade: string; ink: string; muted: string }> = {
  white: { mat: "var(--color-mat-white)", core: "var(--color-board)", shade: "var(--color-mat-white-shade)", ink: "var(--color-ink)", muted: "var(--color-ink-muted)" },
  cream: { mat: "var(--color-mat-cream)", core: "color-mix(in srgb, var(--color-mat-cream) 55%, var(--color-board))", shade: "var(--color-mat-cream-shade)", ink: "var(--color-ink)", muted: "var(--color-ink-muted)" },
  charcoal: { mat: "var(--color-mat-charcoal)", core: "color-mix(in srgb, var(--color-mat-charcoal) 89%, var(--color-board))", shade: "var(--color-mat-charcoal-shade)", ink: "var(--color-mat-white)", muted: "color-mix(in srgb, var(--color-mat-white) 78%, var(--color-mat-charcoal))" },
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
  const appOpen = Boolean(helper && helper.open);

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
  const storyOpen = showArt && painting !== null && reading === painting.src && painting.story !== null;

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
      style={{ "--mat": mat.mat, "--core": mat.core, "--shade": mat.shade, "--label-ink": mat.ink, "--label-muted": mat.muted } as CSSProperties}
    >
      {yule && !off ? <YuleFire key={yule.video} video={yule.video} volume={yule.volume} /> : null}
      {painting && !off && !yule ? (
        <ArtView key={painting.src} painting={painting} label={label} storyOpen={storyOpen} onStory={(open) => setReading(open ? painting.src : null)} />
      ) : null}
    </div>
  );
}

/** The painting in its mat opening, with the label under it or the story beside it. */
export function ArtView({ painting, label, storyOpen, onStory }: { painting: Painting; label: boolean; storyOpen: boolean; onStory: (open: boolean) => void }) {
  return (
    <div className={`art-fade-in flex items-center ${storyOpen ? "art-reading gap-[4vw]" : "flex-col"} ${label ? "art-labelled" : ""}`}>
      <div className="art-opening shrink-0">
        <Image src={painting.src} width={painting.width} height={painting.height} sizes={storyOpen ? "58vw" : "92vw"} quality={90} alt="" draggable={false} loading="eager" />
      </div>
      {storyOpen ? <Story painting={painting} onClose={() => onStory(false)} /> : label ? <Label painting={painting} onAbout={painting.story ? () => onStory(true) : null} /> : null}
    </div>
  );
}

/** Who made it and when, as one line: "Claude Monet, 1868–1869". */
function byLine(p: Painting): string {
  return [p.label.artist, p.label.year].filter(Boolean).join(", ");
}

/** The museum label under the painting, small and quiet on the mat. */
function Label({ painting, onAbout }: { painting: Painting; onAbout: (() => void) | null }) {
  const by = byLine(painting);
  return (
    <div className="art-label flex max-w-[92vw] items-center gap-[1.25rem]">
      <p className="min-w-0 truncate text-[1.25rem] leading-tight" style={{ color: "var(--label-muted)" }}>
        <span className="font-bold italic" style={{ color: "var(--label-ink)" }}>
          {painting.label.title}
        </span>
        {by ? <span> · {by}</span> : null}
      </p>
      {onAbout ? (
        <button
          type="button"
          data-saver-keep
          onClick={onAbout}
          className="flex min-h-12 shrink-0 items-center gap-2 rounded-full border-2 px-4 text-[1.125rem] font-bold"
          style={{ color: "var(--label-ink)", borderColor: "color-mix(in srgb, var(--label-muted) 45%, transparent)" }}
        >
          <Info size="1.375rem" weight="bold" aria-hidden />
          About
        </button>
      ) : null}
    </div>
  );
}

/** The painting's story, beside it on the mat like the card on a gallery wall. */
function Story({ painting, onClose }: { painting: Painting; onClose: () => void }) {
  const by = byLine(painting);
  return (
    <div data-saver-keep className="art-story flex flex-col gap-[1.1rem] overflow-hidden" style={{ color: "var(--label-ink)" }}>
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-[1.875rem] leading-tight font-bold italic">{painting.label.title}</h2>
          {by ? (
            <p className="mt-1 text-[1.25rem]" style={{ color: "var(--label-muted)" }}>
              {by}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close the story"
          className="flex size-12 shrink-0 items-center justify-center rounded-full border-2"
          style={{ borderColor: "color-mix(in srgb, var(--label-muted) 45%, transparent)" }}
        >
          <X size="1.375rem" weight="bold" aria-hidden />
        </button>
      </div>
      {painting.story!.map((p, i) => (
        <p key={i} className="text-[1.25rem] leading-[1.55]">
          {p}
        </p>
      ))}
    </div>
  );
}
