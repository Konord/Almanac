"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LockSimple } from "@phosphor-icons/react";
import { Card, ScreenHeader, secondaryActionClass } from "@/components/ui";
import { PinPad } from "@/components/parent-pin";
import { useLauncher } from "@/components/launcher-store";
import { lastDisplayHref } from "@/components/remember-display";

/*
 * Settings asks for a parent's PIN on the kitchen screen (Connor,
 * 2026-12-30), so a child can't remove a person or sign the screen out.
 * The kitchen screen is the one that runs the launcher helper. Phones and
 * the PC open Settings straight away, and so does every screen until a
 * parent has a PIN (Settings › People is where you set one).
 *
 * A right PIN is remembered on this screen for a few minutes, so going
 * out to check something and coming back doesn't ask again. This is a
 * lock against little hands on the wall, not a security wall: the
 * server doesn't check it.
 */

const UNLOCKED_KEY = "almanac-settings-unlocked-until";
/** How long a right PIN keeps Settings open on this screen. */
const KEEP_MS = 5 * 60_000;

function stillUnlocked(): boolean {
  try {
    return Number(window.sessionStorage.getItem(UNLOCKED_KEY) ?? 0) > Date.now();
  } catch {
    return false;
  }
}

export function SettingsLock({ hasPin, children }: { hasPin: boolean; children: ReactNode }) {
  const { helper } = useLauncher();
  const router = useRouter();
  const [unlocked, setUnlocked] = useState<boolean | null>(null);
  // Checked each time Settings shows (screens stay alive when you leave them).
  useEffect(() => {
    const t = setTimeout(() => setUnlocked(stillUnlocked()), 0);
    return () => clearTimeout(t);
  }, []);

  if (!hasPin || helper === false || unlocked) return <>{children}</>;
  // Still finding out whether this is the kitchen screen: show nothing for that moment.
  if (helper === null || unlocked === null) return <ScreenHeader title="Settings" />;

  return (
    <>
      <ScreenHeader
        title="Settings"
        action={
          <button type="button" onClick={() => router.push(lastDisplayHref())} className={secondaryActionClass}>
            Back to the calendar
          </button>
        }
      />
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <Card title="Settings needs a parent" icon={LockSimple} tint="slate" className="w-[34rem] gap-5">
          <PinPad
            hint="Type a parent's PIN to change settings."
            onPin={() => {
              try {
                window.sessionStorage.setItem(UNLOCKED_KEY, String(Date.now() + KEEP_MS));
              } catch {
                // Private browsing: open for now only.
              }
              setUnlocked(true);
            }}
          />
        </Card>
      </div>
    </>
  );
}
