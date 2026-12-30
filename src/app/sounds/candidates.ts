/*
 * The sounds Connor is choosing between (2026-12-30), cut from the packs in
 * the SFX folder: UI Paper (shmyak), Wooden Interface (Stormwave Audio),
 * Scribble Sound Effects (Rotsuoy, CC BY), Free Natural UI SFX (cicifyre,
 * CC0) and The Designer's Choice: Paper (Nicholas Judy). Each is trimmed
 * and levelled into public/sounds/candidates/<moment>-<letter>.mp3.
 */

export type Moment = {
  id: string;
  title: string;
  /** When the app would play it. */
  when: string;
  /** How loud next to the others (rips are dense, taps are thin). */
  volume: number;
  /** Timers and alerts ring more than once: how many times, and seconds apart. */
  rings?: { times: number; gap: number };
  /** What each candidate is, in order: A, B, C… */
  choices: string[];
};

export const MOMENTS: Moment[] = [
  { id: "cross", title: "Cross off", when: "The pencil line on a to-do", volume: 1, choices: ["Pencil stroke", "Quick flick", "Firm stroke", "Soft stroke", "Long stroke"] },
  { id: "finish", title: "All done", when: "The last thing on a list", volume: 0.9, choices: ["Shine", "Two notes", "Rising", "Pencil click", "Scribble"] },
  { id: "untick", title: "Take off", when: "Unticking something", volume: 0.8, choices: ["Tap", "Pluck", "Cardboard", "Soft card", "Small click"] },
  { id: "open", title: "Open", when: "A tray, card or sheet", volume: 0.8, choices: ["Paper pop", "Paper swoosh", "Pull out", "Wood pop"] },
  { id: "close", title: "Close", when: "It closes again", volume: 0.7, choices: ["Low swoosh", "Paper click", "Wood tick", "Wood knock"] },
  { id: "delete", title: "Delete", when: "Removing for good", volume: 0.55, choices: ["Card rip", "Snap rip", "Punch rip", "Paper rip"] },
  { id: "timer", title: "Timer", when: "A kitchen timer runs out", volume: 1, rings: { times: 3, gap: 0.9 }, choices: ["Two notes", "Rising", "Wood pop", "Knock"] },
  { id: "alert", title: "Alert", when: "A weather alert arrives", volume: 1, rings: { times: 2, gap: 0.4 }, choices: ["Wood 1", "Wood 2", "Wood 3", "Wood 4"] },
  { id: "shuffle", title: "Shuffle", when: "Routines and events", volume: 0.9, choices: ["Page flip", "Newspaper", "Whoosh"] },
];

export const LETTERS = ["A", "B", "C", "D", "E"];

export function candidateUrl(moment: string, index: number): string {
  return `/sounds/candidates/${moment}-${LETTERS[index].toLowerCase()}.mp3`;
}
