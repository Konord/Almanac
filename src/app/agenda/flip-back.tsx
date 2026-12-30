"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { FLIP_BACK_MS } from "@/lib/agenda-tuck";

/**
 * While routines and meals are on top (the eye, or a tapped notch), this
 * puts the events back on top after five minutes (Connor, 2026-12-30), so
 * nobody walks up to the wall and finds a routine covering an appointment.
 * `flipKey` changes with every flip, so each one gets its full five minutes.
 */
export function FlipBack({ flipKey, href }: { flipKey: string; href: string }) {
  const router = useRouter();
  useEffect(() => {
    const id = setTimeout(() => router.replace(href, { scroll: false }), FLIP_BACK_MS);
    return () => clearTimeout(id);
  }, [flipKey, href, router]);
  return null;
}
