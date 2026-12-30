/*
 * Plays short sound files with the browser's own audio engine (Web Audio).
 * A file is fetched and decoded once, then every play starts at once from
 * memory: an <audio> element would lag a little behind the finger.
 *
 * Browsers stay silent until someone has touched the page, so the engine
 * is only made (and woken) inside play(), which a tap calls.
 */

type Loaded = Promise<AudioBuffer | null>;

let ctx: AudioContext | null = null;
const loaded = new Map<string, Loaded>();

function engine(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    ctx = new Ctx();
  }
  return ctx;
}

/** Fetches and decodes a sound ahead of time, so its first play is instant. */
export function loadSound(url: string): Loaded {
  const known = loaded.get(url);
  if (known) return known;
  const audio = engine();
  const wait: Loaded = audio
    ? fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(String(res.status)))))
        .then((bytes) => audio.decodeAudioData(bytes))
        .catch(() => {
          loaded.delete(url); // try again next time
          return null;
        })
    : Promise.resolve(null);
  loaded.set(url, wait);
  return wait;
}

export type PlayOptions = {
  /** 0 to 1. */
  volume?: number;
  /** 1 is as recorded; 0.9 is a little lower and slower. */
  rate?: number;
  /** Seconds from now. */
  delay?: number;
};

/** Plays a sound. Does nothing (quietly) if the browser can't. */
export function playSound(url: string, { volume = 1, rate = 1, delay = 0 }: PlayOptions = {}): void {
  const audio = engine();
  if (!audio) return;
  if (audio.state === "suspended") void audio.resume().catch(() => {});
  const asked = audio.currentTime;
  void loadSound(url).then((buffer) => {
    if (!buffer) return;
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = audio.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(audio.destination);
    // If decoding took a moment, don't also wait out the whole delay.
    source.start(Math.max(audio.currentTime, asked + delay));
  });
}
