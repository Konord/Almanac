"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { LocalDate } from "@/lib/time";
import { addTodoInPlace } from "../chores/actions";

/**
 * The add box at the bottom of a Today panel list: a bare field and Add
 * (Connor, 2026-11-11: no placeholder words). Enter adds the thing and
 * keeps the cursor in the box, so the next one can be typed straight away
 * and the on-screen keyboard stays up (usability audit, 2026-12-15). Only
 * the lists redraw; the page doesn't reload.
 */
export function AddRow({ listId, dueDate, label }: { listId: string; dueDate?: LocalDate; label: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const add = () => {
    const words = title.trim();
    if (!words || pending) return;
    const data = new FormData();
    data.set("listId", listId);
    data.set("title", words);
    if (dueDate) {
      data.set("dueDate", dueDate);
      data.set("dateKind", "start");
    }
    setTitle("");
    setProblem(null);
    input.current?.focus();
    startTransition(async () => {
      const result = await addTodoInPlace(data);
      if (result) {
        setProblem(result);
        setTitle(words);
      }
      router.refresh();
      input.current?.focus();
    });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
      className="mt-2 flex shrink-0 flex-col gap-1 border-t border-frame pt-2"
    >
      <div className="flex items-center gap-2">
        <input
          ref={input}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          aria-label={label}
          aria-invalid={problem ? true : undefined}
          className="min-h-[var(--touch-target)] min-w-0 flex-1 rounded-[var(--radius)] border-2 border-frame bg-board px-3 font-hand text-xl text-ink outline-none focus:border-accent"
        />
        <button type="submit" className="min-h-[var(--touch-target)] shrink-0 rounded-[var(--radius)] bg-primary px-4 text-lg font-bold text-primary-ink">
          Add
        </button>
      </div>
      {problem ? (
        <p role="alert" className="text-[1.125rem] font-bold text-danger">
          {problem}
        </p>
      ) : null}
    </form>
  );
}
