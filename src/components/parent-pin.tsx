"use client";

import { useState } from "react";
import { Backspace, Check } from "@phosphor-icons/react";
import { PIN } from "@/lib/wallpapers";
import { checkParentPin } from "./parent-pin-actions";

/**
 * A number pad that asks for a parent's PIN and hands it over once the
 * database says it's right (Wallpapers' Manage, Settings on the kitchen
 * screen). `hint` says why it's asking.
 */
export function PinPad({ hint, onPin }: { hint: string; onPin: (pin: string) => void }) {
  const [digits, setDigits] = useState("");
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!PIN.test(digits)) return;
    setBusy(true);
    const ok = await checkParentPin(digits);
    setBusy(false);
    if (ok) onPin(digits);
    else {
      setWrong(true);
      setDigits("");
    }
  };
  const key = "flex h-[4.5rem] items-center justify-center rounded-2xl bg-rail text-3xl font-bold text-ink active:bg-panel disabled:opacity-40";

  return (
    <>
      <div className="flex flex-col items-center gap-2">
        <div className="flex h-10 items-center gap-3" aria-label={`${digits.length} digits`}>
          {Array.from({ length: Math.max(4, digits.length) }, (_, i) => (
            <span key={i} className={`size-5 rounded-full ${i < digits.length ? "bg-ink" : "border-2 border-frame"}`} />
          ))}
        </div>
        <p className={`text-lg ${wrong ? "font-bold text-danger" : "text-ink-muted"}`}>{wrong ? "That isn't a parent's PIN. Try again." : hint}</p>
      </div>
      <div className="mx-auto grid w-[26rem] grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} type="button" className={key} disabled={digits.length >= 8} onClick={() => (setWrong(false), setDigits(digits + d))}>
            {d}
          </button>
        ))}
        <button type="button" aria-label="Delete a digit" className={key} onClick={() => setDigits(digits.slice(0, -1))}>
          <Backspace size="2rem" aria-hidden />
        </button>
        <button type="button" className={key} disabled={digits.length >= 8} onClick={() => (setWrong(false), setDigits(digits + "0"))}>
          0
        </button>
        <button type="button" aria-label="OK" className={`${key} bg-primary! text-primary-ink!`} disabled={busy || !PIN.test(digits)} onClick={submit}>
          <Check size="2rem" weight="bold" aria-hidden />
        </button>
      </div>
    </>
  );
}
