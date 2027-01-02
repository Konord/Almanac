"use client";

import { useState } from "react";
import { GroceryView } from "../groceries/view";
import { StaplesSheet } from "../groceries/staples-sheet";

/*
 * The grocery list on the Planner's Groceries tab (Connor shops right
 * after planning). It takes the week's place, like the Week and Chores
 * tabs do, instead of opening over it (Connor, 2026-11-26). It's the live
 * list: finalizing the week puts the menu's ingredients on it (less the
 * staples), and you cross off what you already have.
 */
export function GroceryPanel({ dirty }: { dirty: boolean }) {
  const [staples, setStaples] = useState(false);
  return (
    <section aria-label="Grocery list" className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden rounded-[var(--radius-card)] bg-board p-7 shadow-raised">
      <div className="flex shrink-0 items-center gap-4">
        <p className="min-w-0 flex-1 text-[1.25rem] font-bold text-ink-muted">
          {dirty ? "Finalize the week to put your meal changes on the list." : "Staples (salt, oil, ketchup…) never go on from recipes."}
        </p>
        <button type="button" onClick={() => setStaples(true)} className="flex min-h-[var(--touch-target)] shrink-0 items-center rounded-[var(--radius)] bg-panel px-5 text-[1.2rem] font-bold text-ink">
          Edit staples
        </button>
      </div>
      <GroceryView rows={10} columns={5} />
      {staples ? <StaplesSheet onClose={() => setStaples(false)} /> : null}
    </section>
  );
}
