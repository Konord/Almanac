"use client";

import { AppWindow, Moon, SpeakerHigh, Sun } from "@phosphor-icons/react";
import { Card, Toggle } from "@/components/ui";
import { TimeField } from "@/components/touch-pickers";
import type { AppDraft } from "@/lib/launcher";
import type { BrightnessSettings } from "@/lib/brightness";
import type { ScreenSaverSettings } from "@/lib/screen-saver";
import type { SoundSettings } from "@/lib/sounds";
import { AppsTab } from "./apps-tab";
import { Field, SubTabs } from "./fields";
import { BrightnessView } from "./screen-saver-tab";

/*
 * Settings › Display (Settings cleanup, 2026-12-30; Connor named it): how
 * the kitchen screen itself behaves. Brightness (day, evening, and the
 * overnight art or screen off), Sound, and the apps in the tray.
 */

export type DisplayView = "brightness" | "sound" | "apps";

const timePickClass = "w-44! text-lg!";

export function DisplayTab({
  view,
  onView,
  brightness,
  onBrightness,
  screenSaver,
  onScreenSaver,
  sounds,
  onSounds,
  apps,
  onApps,
}: {
  view: DisplayView;
  onView: (v: DisplayView) => void;
  brightness: BrightnessSettings;
  onBrightness: (v: BrightnessSettings) => void;
  screenSaver: ScreenSaverSettings;
  onScreenSaver: (v: ScreenSaverSettings) => void;
  sounds: SoundSettings;
  onSounds: (v: Partial<SoundSettings>) => void;
  apps: AppDraft[];
  onApps: (v: AppDraft[]) => void;
}) {
  return (
    <div className="flex flex-col gap-4 lg:min-h-0 lg:flex-1">
      <SubTabs
        label="Display"
        tabs={[
          { id: "brightness", label: "Brightness", icon: Sun },
          { id: "sound", label: "Sound", icon: SpeakerHigh },
          { id: "apps", label: "Apps", icon: AppWindow },
        ]}
        value={view}
        onChange={onView}
      />
      {view === "brightness" ? (
        <BrightnessView value={brightness} onChange={onBrightness} saver={screenSaver} setSaver={(c) => onScreenSaver({ ...screenSaver, ...c })} />
      ) : view === "sound" ? (
        <div className="grid gap-5 lg:min-h-0 lg:flex-1 lg:grid-cols-3">
          <Card title="Sound" icon={SpeakerHigh} tint="purple">
            <div className="mt-2 flex flex-col gap-4">
              <Field label="Sounds">
                <Toggle label="Sounds" value={sounds.muted ? "mute" : "on"} onChange={(v) => onSounds({ muted: v === "mute" })} options={[{ value: "on", label: "On" }, { value: "mute", label: "Mute" }]} />
              </Field>
              <p className="text-lg text-ink-muted">Ticks, timers and alerts, from the kitchen screen&apos;s speaker.</p>
            </div>
          </Card>
          <Card title="Quiet hours" icon={Moon} tint="blue">
            <div className="mt-2 flex flex-col gap-4">
              <div className="flex items-center gap-2 text-lg text-ink">
                <TimeField value={sounds.quietFrom} onChange={(t) => onSounds({ quietFrom: t })} step={5} aria-label="Quiet hours start" className={timePickClass} />
                to
                <TimeField value={sounds.quietTo} onChange={(t) => onSounds({ quietTo: t })} step={5} aria-label="Quiet hours end" className={timePickClass} />
              </div>
              <p className="text-lg text-ink-muted">No sounds between these times. Make them the same to have no quiet hours.</p>
            </div>
          </Card>
        </div>
      ) : (
        <AppsTab apps={apps} onChange={onApps} />
      )}
    </div>
  );
}
