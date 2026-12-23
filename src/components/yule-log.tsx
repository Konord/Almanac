"use client";

import { useEffect, useRef, useState } from "react";
import { SpeakerSimpleHigh } from "@phosphor-icons/react";

/*
 * The Yule log's fire (2026-12-23): a YouTube fire video over the whole
 * screen, looping, with its crackle. See src/lib/yule-log.ts.
 *
 * It uses YouTube's own player script (the IFrame Player API), loaded only
 * when the fire first shows. The video is a little larger than the screen
 * so YouTube's title and logo fall off the edges, and the screen stays
 * black until the fire is actually burning, so no loading spinner shows.
 *
 * Browsers only play sound by themselves on a page someone has touched.
 * The kitchen screen is touched all day, and its kiosk browser is started
 * with --autoplay-policy=no-user-gesture-required, but if the sound is
 * still held back the fire burns silently with a "Tap for sound" button.
 */

type Player = {
  playVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  mute(): void;
  unMute(): void;
  setVolume(volume: number): void;
  getPlayerState(): number;
  destroy(): void;
};
type PlayerEvent = { data: number; target: Player };
type YouTubeApi = {
  Player: new (
    el: HTMLElement,
    options: {
      videoId: string;
      host?: string;
      playerVars: Record<string, string | number>;
      events: { onReady?: (e: PlayerEvent) => void; onStateChange?: (e: PlayerEvent) => void; onError?: (e: PlayerEvent) => void };
    },
  ) => Player;
};
declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const PLAYING = 1;
const ENDED = 0;

let api: Promise<YouTubeApi> | null = null;
function loadApi(): Promise<YouTubeApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  api ??= new Promise<YouTubeApi>((resolve, reject) => {
    const before = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      before?.();
      if (window.YT) resolve(window.YT);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    s.onerror = () => {
      api = null;
      s.remove();
      reject(new Error("YouTube didn't load"));
    };
    document.head.appendChild(s);
  });
  return api;
}

export function YuleFire({ video, volume }: { video: string; volume: number }) {
  const holder = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const [burning, setBurning] = useState(false);
  const [needsTap, setNeedsTap] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    let check: ReturnType<typeof setTimeout> | undefined;
    loadApi()
      .then((YT) => {
        if (gone || !holder.current) return;
        const el = document.createElement("div");
        holder.current.replaceChildren(el);
        player.current = new YT.Player(el, {
          videoId: video,
          host: "https://www.youtube-nocookie.com",
          playerVars: { autoplay: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, rel: 0, playsinline: 1, loop: 1, playlist: video, origin: window.location.origin },
          events: {
            onReady: (e) => {
              if (volume > 0) {
                e.target.unMute();
                e.target.setVolume(volume);
              } else e.target.mute();
              e.target.playVideo();
              // Sound held back by the browser: it won't start. Play it muted instead.
              check = setTimeout(() => {
                if (gone || e.target.getPlayerState() === PLAYING) return;
                e.target.mute();
                e.target.playVideo();
                if (volume > 0) setNeedsTap(true);
              }, 2500);
            },
            onStateChange: (e) => {
              if (e.data === PLAYING) setBurning(true);
              if (e.data === ENDED) {
                e.target.seekTo(0, true);
                e.target.playVideo();
              }
            },
            onError: () => setProblem("This fire video can't be played here. Pick another in Settings › Screen saver › Yule log."),
          },
        });
      })
      .catch(() => setProblem("The fire needs the internet (YouTube), and it couldn't be reached."));
    return () => {
      gone = true;
      clearTimeout(check);
      player.current?.destroy();
      player.current = null;
    };
    // The volume is set when it starts; a change shows from the next start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video]);

  return (
    <div className="absolute inset-0 overflow-hidden bg-black">
      <div ref={holder} className={`yule-video transition-opacity duration-1000 ${burning ? "opacity-100" : "opacity-0"}`} aria-hidden />
      {problem ? <p className="absolute inset-x-0 bottom-[12vh] text-center text-2xl text-white/80">{problem}</p> : null}
      {needsTap ? (
        <button
          type="button"
          data-saver-keep
          // A tap here turns the sound on instead of going back to Almanac.
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => {
            e.stopPropagation();
            player.current?.unMute();
            player.current?.setVolume(volume);
            setNeedsTap(false);
          }}
          className="absolute right-[2vw] bottom-[3vh] flex min-h-[var(--touch-target)] items-center gap-2 rounded-full bg-black/45 px-5 text-xl font-bold text-white/90"
        >
          <SpeakerSimpleHigh size="1.5rem" weight="fill" aria-hidden />
          Tap for sound
        </button>
      ) : null}
    </div>
  );
}
