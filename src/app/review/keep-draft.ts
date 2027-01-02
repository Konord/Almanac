"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReviewDraft } from "@/lib/weekly-review";
import { dropDraft, keepDraft } from "./actions";

/*
 * The Planner keeps what you're planning as a draft for each week, saved
 * as you go (Connor, 2027-01-02: "it's really annoying to have to save
 * every time I flip back and forth between weeks"). Nothing goes on the
 * menu, the calendar or the grocery list until Finalize.
 *
 * A change is sent a moment after the last tap. Leaving the week (the
 * arrows, the menu, the screen going to sleep) sends it straight away.
 */

const WAIT_MS = 700;

export function useKeptDraft(week: string, draft: ReviewDraft, initial: ReviewDraft) {
  const json = JSON.stringify(draft);
  const initialJson = JSON.stringify(initial);
  /** What the server has for this week: the draft as last sent, or the saved week when there's none. */
  const sent = useRef<string | null>(null);
  const pending = useRef<{ json: string; draft: ReviewDraft } | null>(null);
  const [state, setState] = useState<"kept" | "keeping" | "failed">("kept");

  const send = useCallback(async () => {
    const next = pending.current;
    pending.current = null;
    if (!next || next.json === sent.current) return;
    setState("keeping");
    const result = next.json === initialJson ? await dropDraft(week) : await keepDraft(week, next.draft);
    if (result.ok) sent.current = next.json;
    setState(result.ok ? "kept" : "failed");
  }, [week, initialJson]);

  useEffect(() => {
    // The first render is what the server already has.
    if (sent.current === null) {
      sent.current = json;
      return;
    }
    if (json === sent.current) return;
    pending.current = { json, draft: JSON.parse(json) as ReviewDraft };
    const timer = setTimeout(() => void send(), WAIT_MS);
    return () => clearTimeout(timer);
  }, [json, send]);

  // Leaving the screen (or it going into the background) sends it now.
  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  }, [send]);
  useEffect(() => () => void sendRef.current(), []);
  useEffect(() => {
    const now = () => void send();
    window.addEventListener("pagehide", now);
    document.addEventListener("visibilitychange", now);
    return () => {
      window.removeEventListener("pagehide", now);
      document.removeEventListener("visibilitychange", now);
    };
  }, [send]);

  return {
    /** "kept", "keeping" (being sent) or "failed" (couldn't reach the server). */
    state,
    /** Sends anything waiting, before going to another week. */
    flush: send,
    /** After Finalize: the server has no draft now. */
    finalized: (saved: ReviewDraft) => {
      pending.current = null;
      sent.current = JSON.stringify(saved);
    },
  };
}
