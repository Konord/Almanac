"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Backspace, Check, LockSimple, Plus, SpeakerSimpleSlash, X } from "@phosphor-icons/react";
import { Emoji, ScreenHeader, segItemClass, segTrackClass, editorInputClass, fieldLabelClass, headerActionWidth, primaryActionClass, secondaryActionClass } from "@/components/ui";
import { Pager } from "@/components/pager";
import { VideoFileWallpaper, YouTubeWallpaper } from "@/components/youtube-wallpaper";
import { setWallpaperPlaying } from "@/components/wallpaper-playing";
import { lastDisplayHref } from "@/components/remember-display";
import { PIN, WALLPAPER_ICONS, WALLPAPER_VOLUMES, WALLPAPERS_PER_PAGE, volumeLabel, wallpaperThumbnail, type Wallpaper } from "@/lib/wallpapers";
import { addWallpaper, checkParentPin, lookUpWallpaper, removeWallpaper } from "./actions";

/*
 * Living wallpapers (Connor, 2026-12-30). A page of cards, two rows of
 * five (more turn the page, nothing scrolls); a tap plays one full screen,
 * like a screen saver you turn on: no buttons on it, and one tap ends it
 * and goes back to Almanac's calendar. How loud is picked in the header.
 *
 * "Manage" asks for a parent's PIN, then lets you add a YouTube link or
 * take a wallpaper away. The PIN is kept only while managing, and the
 * database checks it again for every change.
 */

const VOLUME_KEY = "almanac-wallpaper-volume";

function savedVolume(): number {
  try {
    const saved = window.localStorage.getItem(VOLUME_KEY);
    if (saved === null) return 50;
    const v = Number(saved);
    return (WALLPAPER_VOLUMES as readonly number[]).includes(v) ? v : 50;
  } catch {
    return 50;
  }
}

export function WallpapersScreen({ wallpapers, hasPin }: { wallpapers: Wallpaper[]; hasPin: boolean }) {
  const router = useRouter();
  const [playing, setPlaying] = useState<Wallpaper | null>(null);
  // Read after the page has drawn (the server can't see this screen's saved volume).
  const [volume, setVolume] = useState<number | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setVolume(savedVolume()), 0);
    return () => clearTimeout(t);
  }, []);
  const pickVolume = (v: number) => {
    setVolume(v);
    try {
      window.localStorage.setItem(VOLUME_KEY, String(v));
    } catch {
      // Private browsing: just for now.
    }
  };
  const [page, setPage] = useState(0);
  // The parent's PIN while managing (null: not managing).
  const [pin, setPin] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [adding, setAdding] = useState(false);

  const managing = pin !== null;
  const cards = managing ? wallpapers.length + 1 : wallpapers.length;
  const pages = Math.max(1, Math.ceil(cards / WALLPAPERS_PER_PAGE));
  const p = Math.min(page, pages - 1);
  const shown = wallpapers.slice(p * WALLPAPERS_PER_PAGE, (p + 1) * WALLPAPERS_PER_PAGE);
  const addOnThisPage = managing && shown.length < WALLPAPERS_PER_PAGE && p === pages - 1;

  return (
    <>
      <ScreenHeader
        title="Wallpapers"
        sub={managing ? "Managing" : undefined}
        nav={<Pager page={p} pages={pages} onPage={setPage} />}
        tabs={
          <div role="group" aria-label="Sound" className={segTrackClass}>
            {WALLPAPER_VOLUMES.map((v) => (
              <button key={v} type="button" aria-pressed={volume === v} onClick={() => pickVolume(v)} className={segItemClass(volume === v)}>
                {v === 0 ? <SpeakerSimpleSlash size="1.25rem" weight="bold" aria-label="Sound off" /> : volumeLabel(v)}
              </button>
            ))}
          </div>
        }
        action={
          managing ? (
            <button type="button" onClick={() => setPin(null)} className={`${primaryActionClass} ${headerActionWidth}`}>
              <Check size="1.25rem" weight="bold" aria-hidden />
              Done
            </button>
          ) : (
            <button type="button" onClick={() => setAsking(true)} className={`${secondaryActionClass} ${headerActionWidth}`}>
              <LockSimple size="1.25rem" weight="bold" aria-hidden />
              Manage
            </button>
          )
        }
      />

      <ul className="grid min-h-0 flex-1 grid-cols-2 gap-5 lg:grid-cols-5 lg:grid-rows-2">
        {shown.map((w) => (
          <li key={w.id} className="min-h-0">
            <WallpaperCard wallpaper={w} pin={pin} onPlay={() => setPlaying(w)} />
          </li>
        ))}
        {addOnThisPage ? (
          <li className="min-h-0">
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="flex size-full min-h-40 flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] border-[3px] border-dashed border-frame text-2xl font-bold text-ink-muted hover:bg-board"
            >
              <Plus size="3rem" weight="bold" aria-hidden />
              Add a YouTube link
            </button>
          </li>
        ) : null}
        {wallpapers.length === 0 && !managing ? (
          <li className="col-span-full self-center text-center text-2xl text-ink-muted">No wallpapers yet. Tap Manage to add one.</li>
        ) : null}
      </ul>

      {playing ? (
        <Playing
          wallpaper={playing}
          volume={volume ?? 50}
          onStop={() => {
            setPlaying(null);
            router.push(lastDisplayHref());
          }}
        />
      ) : null}
      {asking ? (
        <PinDialog
          hasPin={hasPin}
          onClose={() => setAsking(false)}
          onPin={(ok) => {
            setPin(ok);
            setAsking(false);
          }}
        />
      ) : null}
      {adding && pin ? <AddDialog pin={pin} onClose={() => setAdding(false)} onWrongPin={() => setPin(null)} /> : null}
    </>
  );
}

function LiveBadge({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full bg-danger px-3 py-1 text-base font-extrabold tracking-[0.06em] text-board uppercase ${className}`}>
      <span aria-hidden className="size-2.5 rounded-full bg-board" />
      Live
    </span>
  );
}

function WallpaperCard({ wallpaper: w, pin, onPlay }: { wallpaper: Wallpaper; pin: string | null; onPlay: () => void }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const thumb = wallpaperThumbnail(w);

  return (
    <div className="relative flex size-full min-h-40 flex-col overflow-hidden rounded-[var(--radius-card)] bg-board shadow-raised">
      <button type="button" onClick={onPlay} disabled={pin !== null} aria-label={`Play ${w.name}`} className="flex min-h-0 flex-1 flex-col text-left disabled:cursor-default">
        <span className="relative min-h-0 flex-1 overflow-hidden bg-ink">
          {!thumb && w.file ? (
            // No picture beside the file: a frame from 30 seconds in.
            <video src={`${w.file}#t=30`} muted playsInline preload="metadata" className="absolute inset-0 size-full object-cover" />
          ) : thumb ? (
            // YouTube's own still of the video.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={thumb}
              alt=""
              draggable={false}
              onError={(e) => {
                const img = e.currentTarget;
                if (img.src.endsWith("/hq720.jpg")) img.src = img.src.replace("/hq720.jpg", "/mqdefault.jpg");
              }}
              className="absolute inset-0 size-full object-cover"
            />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center bg-rail">
              <Emoji emoji={w.icon ?? "📺"} className="size-24" />
            </span>
          )}
          {w.live ? <LiveBadge className="absolute top-3 left-3" /> : null}
        </span>
        <span className="flex shrink-0 items-center gap-3 px-4 py-3">
          {w.icon ? <Emoji emoji={w.icon} className="size-10" /> : null}
          <span className="min-w-0 truncate text-2xl font-bold text-ink">{w.name}</span>
        </span>
      </button>

      {pin !== null && w.file ? (
        <span className="absolute top-3 right-3 rounded-full bg-board px-3 py-1.5 text-base font-bold text-ink-muted shadow-raised">In the folder</span>
      ) : null}
      {pin !== null && !w.file && !confirm ? (
        <button
          type="button"
          aria-label={`Take ${w.name} away`}
          onClick={() => setConfirm(true)}
          className="absolute top-3 right-3 flex size-[var(--touch-target)] items-center justify-center rounded-full bg-board text-ink shadow-raised"
        >
          <X size="1.5rem" weight="bold" aria-hidden />
        </button>
      ) : null}
      {pin !== null && confirm ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-board/95 p-4 text-center">
          <p className="text-2xl font-bold text-ink">Take {w.name} away?</p>
          {problem ? <p className="text-lg font-bold text-danger">{problem}</p> : null}
          <div className="flex gap-3">
            <button type="button" onClick={() => setConfirm(false)} className={secondaryActionClass}>
              Keep it
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const r = await removeWallpaper(pin, w.id);
                setBusy(false);
                if (r.ok) router.refresh();
                else setProblem(r.problem);
              }}
              className={`${primaryActionClass} bg-danger!`}
            >
              Take away
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * One wallpaper over the whole screen, like a screen saver: no buttons,
 * and one tap (or a key) ends it. The tap that ends it never presses
 * anything on the screen underneath.
 */
function Playing({ wallpaper: w, volume, onStop }: { wallpaper: Wallpaper; volume: number; onStop: () => void }) {
  const stop = useRef(onStop);
  useEffect(() => {
    stop.current = onStop;
  });
  useEffect(() => {
    setWallpaperPlaying(true);
    const key = () => stop.current();
    window.addEventListener("keydown", key);
    return () => {
      setWallpaperPlaying(false);
      window.removeEventListener("keydown", key);
    };
  }, []);

  return (
    // Ends on the click, the last event of a tap, so nothing underneath gets it once this is gone.
    <div
      role="dialog"
      aria-label={w.name}
      className="fixed inset-0 z-[900] bg-black"
      onClick={(e) => {
        // A tap on the "Tap for sound" button is the player's own.
        if (e.target instanceof Element && e.target.closest("[data-saver-keep]")) return;
        onStop();
      }}
    >
      {w.file ? (
        <VideoFileWallpaper src={w.file} volume={volume} />
      ) : (
        <YouTubeWallpaper video={w.videoId} channel={w.channelId} volume={volume} cantPlay="This one can't be played right now. It may have stopped streaming." />
      )}
    </div>
  );
}

/** A floating card in the middle of the screen. */
function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[800] flex items-center justify-center">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-[rgb(35_38_43/0.25)]" />
      <section role="dialog" aria-label={title} className="relative flex max-h-[calc(100dvh-2rem)] w-[46rem] max-w-[calc(100vw-1rem)] flex-col gap-5 rounded-[var(--radius-dialog)] bg-board px-[1.65rem] pt-6 pb-[1.4rem] shadow-dialog">
        <div className="flex items-center justify-between gap-4">
          <h2 className="min-w-0 truncate text-[2.25rem] leading-none font-extrabold tracking-[-0.03em] text-ink">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="flex size-[var(--touch-target)] shrink-0 items-center justify-center rounded-full bg-panel text-ink">
            <X size="1.5rem" weight="bold" aria-hidden />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

/** Asks for a parent's PIN with a number pad. */
function PinDialog({ hasPin, onClose, onPin }: { hasPin: boolean; onClose: () => void; onPin: (pin: string) => void }) {
  const [digits, setDigits] = useState("");
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!hasPin) {
    return (
      <Dialog title="Parent PIN" onClose={onClose}>
        <p className="text-xl text-ink">No parent has a PIN yet. Set one in Settings › People, then come back here.</p>
        <Link href="/household" className={`${primaryActionClass} self-end`}>
          Go to Settings
        </Link>
      </Dialog>
    );
  }

  const submit = async () => {
    if (!PIN.test(digits)) return;
    setBusy(true);
    const ok = await checkParentPin(digits);
    setBusy(false);
    if (ok) onPin(digits);
    else {
      setWrong(true);
      setDigits("");
    }
  };
  const key = "flex h-[4.5rem] items-center justify-center rounded-2xl bg-rail text-3xl font-bold text-ink active:bg-panel disabled:opacity-40";

  return (
    <Dialog title="Parent PIN" onClose={onClose}>
      <div className="flex flex-col items-center gap-2">
        <div className="flex h-10 items-center gap-3" aria-label={`${digits.length} digits`}>
          {Array.from({ length: Math.max(4, digits.length) }, (_, i) => (
            <span key={i} className={`size-5 rounded-full ${i < digits.length ? "bg-ink" : "border-2 border-frame"}`} />
          ))}
        </div>
        <p className={`text-lg ${wrong ? "font-bold text-danger" : "text-ink-muted"}`}>{wrong ? "That isn't a parent's PIN. Try again." : "Adding or taking away a wallpaper needs a parent."}</p>
      </div>
      <div className="mx-auto grid w-[26rem] grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} type="button" className={key} disabled={digits.length >= 8} onClick={() => (setWrong(false), setDigits(digits + d))}>
            {d}
          </button>
        ))}
        <button type="button" aria-label="Delete a digit" className={key} onClick={() => setDigits(digits.slice(0, -1))}>
          <Backspace size="2rem" aria-hidden />
        </button>
        <button type="button" className={key} disabled={digits.length >= 8} onClick={() => (setWrong(false), setDigits(digits + "0"))}>
          0
        </button>
        <button type="button" aria-label="OK" className={`${key} bg-primary! text-primary-ink!`} disabled={busy || !PIN.test(digits)} onClick={submit}>
          <Check size="2rem" weight="bold" aria-hidden />
        </button>
      </div>
    </Dialog>
  );
}

type Found = Extract<Awaited<ReturnType<typeof lookUpWallpaper>>, { ok: true }>["found"];

/** Adds a wallpaper from a pasted YouTube link. */
function AddDialog({ pin, onClose, onWrongPin }: { pin: string; onClose: () => void; onWrongPin: () => void }) {
  const router = useRouter();
  const [link, setLink] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<string>("📺");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const look = async () => {
    if (!link.trim()) return;
    setBusy(true);
    setProblem(null);
    const r = await lookUpWallpaper(link);
    setBusy(false);
    if (!r.ok) {
      setFound(null);
      setProblem(r.problem);
      return;
    }
    setFound(r.found);
    // YouTube titles run long ("Sheep Pasture at Farm Sanctuary powered by EXPLORE.org | …"): keep the first part.
    if (!name.trim() && r.found.title) setName(r.found.title.split(/ \| | powered by | - /i)[0].replace(/^[^\p{L}\p{N}]+/u, "").trim().slice(0, 40));
  };

  const save = async () => {
    if (!found) return;
    setBusy(true);
    const r = await addWallpaper({ pin, name, icon, video: found.video, channel: found.channel, live: found.live });
    setBusy(false);
    if (r.ok) {
      router.refresh();
      onClose();
    } else if (/PIN/.test(r.problem)) {
      onWrongPin();
      onClose();
    } else setProblem(r.problem);
  };

  const blocked = found?.embeddable === false;
  return (
    <Dialog title="Add a wallpaper" onClose={onClose}>
      <label className="flex flex-col gap-[0.35rem]">
        <span className={fieldLabelClass}>YouTube link (a video, a live stream, or a channel that streams)</span>
        <div className="flex gap-3">
          <input
            type="url"
            inputMode="url"
            value={link}
            placeholder="https://www.youtube.com/watch?v=…"
            onChange={(e) => {
              setLink(e.target.value);
              setFound(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && void look()}
            className={editorInputClass}
          />
          <button type="button" disabled={busy || !link.trim()} onClick={look} className={secondaryActionClass}>
            Check
          </button>
        </div>
      </label>
      <p className={`min-h-[1.5em] text-lg ${problem || blocked ? "font-bold text-danger" : "text-ink-muted"}`}>
        {problem ??
          (found
            ? blocked
              ? "YouTube doesn't let this one play outside YouTube. Try another."
              : found.channel
                ? "Shows whatever this channel is streaming live."
                : found.live
                  ? "A live stream."
                  : "A video. It starts again when it ends."
            : "Check the link first.")}
      </p>
      <label className="flex flex-col gap-[0.35rem]">
        <span className={fieldLabelClass}>Name</span>
        <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className={editorInputClass} />
      </label>
      <fieldset className="flex flex-col gap-[0.35rem]">
        <legend className={`mb-[0.35rem] ${fieldLabelClass}`}>Picture</legend>
        <div className="flex flex-wrap gap-2">
          {WALLPAPER_ICONS.map((e) => (
            <button
              key={e}
              type="button"
              aria-pressed={icon === e}
              onClick={() => setIcon(e)}
              className={`flex size-[3.25rem] items-center justify-center rounded-2xl border-[3px] ${icon === e ? "border-ink bg-rail" : "border-transparent"}`}
            >
              <Emoji emoji={e} className="size-9" />
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex justify-end gap-3">
        <button type="button" onClick={onClose} className={secondaryActionClass}>
          Cancel
        </button>
        <button type="button" disabled={busy || !found || blocked || !name.trim()} onClick={save} className={`${primaryActionClass} disabled:opacity-40`}>
          <Plus size="1.25rem" weight="bold" aria-hidden />
          Add
        </button>
      </div>
    </Dialog>
  );
}
