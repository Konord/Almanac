"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "@phosphor-icons/react";

/**
 * A message that floats over the top of the screen instead of pushing it
 * down (usability audit, 2026-12-15: nothing scrolls, so a bar above the
 * calendar or a list shrank it and re-paged it). Tap it to close. A
 * success message also fades by itself after a few seconds. Closing takes
 * ?message= / ?error= out of the address, so it doesn't come back.
 * Give it key={text} so a new message starts shown again.
 */
export function FloatingNotice({ tone, children }: { tone: "error" | "success"; children: string }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [shown, setShown] = useState(true);

  const close = () => {
    setShown(false);
    const next = new URLSearchParams(params.toString());
    next.delete("message");
    next.delete("error");
    const q = next.toString();
    router.replace(q ? `${path}?${q}` : path, { scroll: false });
  };

  useEffect(() => {
    if (tone !== "success") return;
    const id = setTimeout(close, 4000);
    return () => clearTimeout(id);
    // Only when a new message arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [children, tone]);

  if (!shown) return null;
  const look =
    tone === "error"
      ? "bg-[color-mix(in_srgb,var(--color-danger)_12%,white)] text-danger"
      : "bg-[color-mix(in_srgb,var(--color-success)_12%,white)] text-success";
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[7.5rem] z-40 flex justify-center px-6">
      <button
        type="button"
        role={tone === "error" ? "alert" : "status"}
        onClick={close}
        aria-label={`${children} (tap to close)`}
        className={`pointer-events-auto flex min-h-[var(--touch-target)] max-w-[60rem] items-center gap-4 rounded-[var(--radius)] px-5 py-3 text-left text-[1.25rem] font-bold shadow-raised ${look}`}
      >
        <span className="min-w-0 flex-1">{children}</span>
        <X size="1.25rem" weight="bold" aria-hidden className="shrink-0" />
      </button>
    </div>
  );
}
