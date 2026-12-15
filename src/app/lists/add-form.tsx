"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { addTodoInPlace } from "../chores/actions";

/**
 * The Lists screen's add form. It adds in place and clears only the words,
 * so the day, time, person and tags you picked stay for the next one
 * (usability audit, 2026-12-15: adding five things for one person meant
 * picking the person five times). The cursor stays in the words box.
 */
export function ListAddForm({ listId, className, children }: { listId: string; className: string; children: ReactNode }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      ref={form}
      onSubmit={(e) => {
        e.preventDefault();
        if (pending || !form.current) return;
        const data = new FormData(form.current);
        data.set("listId", listId);
        const words = form.current.elements.namedItem("title");
        const box = words instanceof HTMLInputElement ? words : null;
        setProblem(null);
        startTransition(async () => {
          const result = await addTodoInPlace(data);
          if (result) setProblem(result);
          else if (box) box.value = "";
          box?.focus();
          router.refresh();
        });
      }}
      className={className}
    >
      {children}
      {problem ? (
        <p role="alert" className="basis-full text-[1.125rem] font-bold text-danger">
          {problem}
        </p>
      ) : null}
    </form>
  );
}
