"use client";

import { Pager } from "@/components/pager";
import { useEffect, useState, type ReactNode } from "react";
import { HouseLine, Plus, Ruler, SignOut, UsersThree, UserCircle } from "@phosphor-icons/react";
import { ColourDot, EmptyState, ScreenHeader, SoftLink, Toggle, editorInputClass, fieldLabelClass, secondaryActionClass, segItemClass, segTrackClass } from "@/components/ui";
import { EmojiPicker } from "@/components/emoji-picker";
import { useFitRows } from "@/components/use-fit-rows";
import { LeaveDialog, SaveButton, useUnsavedChanges } from "@/components/unsaved-changes";
import { PERSON_COLOURS, strong } from "@/lib/colours";
import type { PanelBox } from "@/lib/panel-boxes";
import type { SoundSettings } from "@/lib/sounds";
import { signOut } from "@/app/login/actions";
import { useSearchParams } from "next/navigation";
import { saveHousehold } from "./actions";
import { CalendarTab } from "./calendar-tab";
import { ConnectedTab, type ConnectedView } from "./connected-tab";
import { DisplayTab, type DisplayView } from "./display-tab";
import { Choice, Field, SettingsCard } from "./fields";
import { CURRENCIES, TIME_ZONES, withCurrent } from "./places";
import { ScreenSaverTab, type ArtOverview, type ScreenSaverView } from "./screen-saver-tab";
import type { SpotifyInfo } from "./spotify-tab";
import type { WeatherInfo } from "./weather-tab";
import { setScreenSaverHere, useScreenSaverHere } from "@/components/screen-saver-here";
import { setSoundsHere, useSoundsHere } from "@/lib/sfx";
import { useLauncher } from "@/components/launcher-store";
import type { MemberDraft, SettingsDraft } from "./draft";

/*
 * Settings (Glance). Tabs in the header's tab slot, each answering one
 * question (Settings cleanup, 2026-12-30), and one Save at the far right.
 * Nothing scrolls; tabs with more in them have a row of sub-tabs.
 *
 *   - People: the only place people are edited (the list on the left,
 *     the picked person on the right).
 *   - Household: name, time zone and currency (chips, no typing), a small
 *     Account row, and Measures.
 *   - Calendar: how the calendar looks, the holiday look, and the Today
 *     panel's boxes in order (calendar-tab.tsx).
 *   - Display: the kitchen screen's brightness, sound and tray apps
 *     (display-tab.tsx).
 *   - Screen saver: when the art comes on, the Yule log, the art folders.
 *   - Connected: weather and Spotify (connected-tab.tsx).
 *
 * On the kitchen screen, Settings asks for a parent's PIN first
 * (settings-lock.tsx). Every change waits for Save; leaving with changes
 * asks first.
 */

type Tab = "people" | "household" | "calendar" | "display" | "screen" | "connected";

/*
 * Saving starts the editor afresh (its key is the saved data), so it would
 * jump back to the People tab. Where you were is kept here across a save
 * and picked up again straight after.
 */
type Place = { tab: Tab; view: ScreenSaverView; displayView: DisplayView; connectedView: ConnectedView; selected: string | null; page: number };
let placeAfterSave: Place | null = null;
const PER_PAGE = 7;

/** Where a ?tab= address opens (the old tab names too: the Spotify sign-in comes back to ?tab=spotify). */
function tabFor(asked: string | null): { tab: Tab; displayView?: DisplayView; connectedView?: ConnectedView } {
  if (asked === "apps") return { tab: "display", displayView: "apps" };
  if (asked === "spotify" || asked === "weather") return { tab: "connected", connectedView: asked };
  if (asked === "household" || asked === "calendar" || asked === "display" || asked === "screen" || asked === "connected") return { tab: asked };
  return { tab: "people" };
}

let counter = 0;
const newId = () => `new-${Date.now()}-${counter++}`;

export function SettingsEditor({
  initial,
  boxes,
  mealTimes,
  art,
  spotify,
  weather,
}: {
  initial: SettingsDraft;
  boxes: PanelBox[];
  mealTimes: { id: string; name: string }[];
  art: ArtOverview;
  spotify: SpotifyInfo;
  weather: WeatherInfo;
}) {
  const [draft, setDraft] = useState<SettingsDraft>(initial);
  // A ?tab= address opens on that tab.
  const asked = tabFor(useSearchParams().get("tab"));
  const [kept] = useState(() => placeAfterSave);
  useEffect(() => {
    placeAfterSave = null;
  }, []);
  const [tab, setTab] = useState<Tab>(kept?.tab ?? asked.tab);
  const [view, setView] = useState<ScreenSaverView>(kept?.view ?? "when");
  const [displayView, setDisplayView] = useState<DisplayView>(kept?.displayView ?? asked.displayView ?? "brightness");
  const [connectedView, setConnectedView] = useState<ConnectedView>(kept?.connectedView ?? asked.connectedView ?? "weather");
  const [selected, setSelected] = useState<string | null>(kept && initial.members.some((m) => m.id === kept.selected) ? kept.selected : (initial.members[0]?.id ?? null));
  const [page, setPage] = useState(kept?.page ?? 0);
  const [listRef, perPage] = useFitRows<HTMLUListElement>(PER_PAGE);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Whether this screen uses the screen saver is kept in this browser, but saved with the rest.
  const hereNow = useScreenSaverHere();
  const { helper } = useLauncher();
  const hereSaved = hereNow === "on" || (hereNow === null && Boolean(helper));
  const [hereDraft, setHereDraft] = useState<boolean | null>(null);
  const here = hereDraft ?? hereSaved;
  // The same for sounds: on for this screen or not, on by default only on the kitchen PC.
  const soundsNow = useSoundsHere();
  const soundsSaved = soundsNow === "on" || (soundsNow === null && Boolean(helper));
  const [soundsDraft, setSoundsDraft] = useState<boolean | null>(null);
  const soundsHere = soundsDraft ?? soundsSaved;
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial) || here !== hereSaved || soundsHere !== soundsSaved;
  const guard = useUnsavedChanges(dirty, () => {
    setDraft(initial);
    setHereDraft(null);
    setSoundsDraft(null);
  });

  const set = (changes: Partial<SettingsDraft>) => {
    setError(null);
    setDraft((d) => ({ ...d, ...changes }));
  };
  const setSounds = (changes: Partial<SoundSettings>) => set({ sounds: { ...draft.sounds, ...changes } });
  const setMember = (id: string, changes: Partial<MemberDraft>) => {
    setError(null);
    setDraft((d) => ({ ...d, members: d.members.map((m) => (m.id === id ? { ...m, ...changes } : m)) }));
  };

  const save = async (then?: string | null) => {
    setSaving(true);
    const result = await saveHousehold(draft);
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      guard.stay();
      return;
    }
    if (here !== hereSaved) setScreenSaverHere(here ? "on" : "off");
    setHereDraft(null);
    if (soundsHere !== soundsSaved) setSoundsHere(soundsHere ? "on" : "off");
    setSoundsDraft(null);
    // Only when the saved data changed, since only then does the editor start afresh.
    if (!then && JSON.stringify(draft) !== JSON.stringify(initial)) placeAfterSave = { tab, view, displayView, connectedView, selected, page };
    guard.saved(then);
  };
  const undo = () => {
    setDraft(initial);
    setHereDraft(null);
    setSoundsDraft(null);
    setError(null);
    setSelected(initial.members[0]?.id ?? null);
  };

  const addPerson = () => {
    const id = newId();
    const used = new Set(draft.members.map((m) => m.colour));
    const colour = PERSON_COLOURS.find((c) => !used.has(c.value))?.value ?? "blue";
    set({ members: [...draft.members, { id, name: "", role: "child", colour, icon: null, birthYear: null, hasPin: false, pin: "", pinAgain: "", removed: false }] });
    setSelected(id);
    setPage(Math.floor(draft.members.length / perPage));
  };

  const member = draft.members.find((m) => m.id === selected);
  const changeMember = (c: Partial<MemberDraft>) => {
    if (!member) return;
    // Someone added and taken away before saving just goes.
    if (c.removed && member.id.startsWith("new-")) {
      set({ members: draft.members.filter((m) => m.id !== member.id) });
      setSelected(null);
    } else setMember(member.id, c);
  };

  const removeButton =
    member ? (
      member.removed ? (
        <button type="button" onClick={() => changeMember({ removed: false })} className={secondaryActionClass}>
          Keep {member.name || "them"}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => changeMember({ removed: true })}
          aria-label={`Remove ${member.name || "this person"}`}
          className="inline-flex min-h-[var(--touch-target)] shrink-0 items-center justify-center rounded-[var(--radius)] border-2 border-danger px-5 text-lg font-bold whitespace-nowrap text-danger"
        >
          Remove {member.name || "this person"}
        </button>
      )
    ) : null;
  const addButton = (
    <button type="button" onClick={addPerson} className={secondaryActionClass}>
      <Plus size="1.25rem" weight="bold" aria-hidden />
      Add someone
    </button>
  );

  return (
    <>
      <ScreenHeader
        title="Settings"
        tabs={
          <nav aria-label="Settings" className={segTrackClass}>
            {SETTINGS_TABS.map((t) => (
              <button key={t.tab} type="button" onClick={() => setTab(t.tab)} aria-pressed={tab === t.tab} className={`${segItemClass(tab === t.tab)} !min-w-[5.75rem]`}>
                {t.label}
              </button>
            ))}
          </nav>
        }
        action={<SaveButton dirty={dirty} saving={saving} error={error} onSave={() => save()} onUndo={undo} />}
      />

      {tab === "connected" ? (
        <ConnectedTab view={connectedView} onView={setConnectedView} weather={draft.weather} onWeather={(place) => set({ weather: place })} weatherInfo={weather} spotify={spotify} />
      ) : tab === "screen" ? (
        <ScreenSaverTab value={draft.screenSaver} onChange={(screenSaver) => set({ screenSaver })} here={here} onHere={setHereDraft} mealTimes={mealTimes} art={art} view={view} onView={setView} />
      ) : tab === "display" ? (
        <DisplayTab
          view={displayView}
          onView={setDisplayView}
          brightness={draft.brightness}
          onBrightness={(brightness) => set({ brightness })}
          screenSaver={draft.screenSaver}
          onScreenSaver={(screenSaver) => set({ screenSaver })}
          sounds={draft.sounds}
          onSounds={setSounds}
          soundsHere={soundsHere}
          onSoundsHere={setSoundsDraft}
          apps={draft.apps}
          onApps={(apps) => set({ apps })}
        />
      ) : tab === "calendar" ? (
        <CalendarTab draft={draft} set={set} boxes={boxes} />
      ) : tab === "people" ? (
        <div className="grid gap-5 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <PeopleList
            members={draft.members}
            selected={selected}
            onSelect={setSelected}
            page={page}
            perPage={perPage}
            onPage={setPage}
            listRef={listRef}
            footer={<div className="mt-3 flex">{addButton}</div>}
          />
          <SettingsCard title={member ? member.name || "New person" : "Person"} icon={UserCircle} tint={member?.colour ?? "slate"}>
            {member ? (
              <div className="flex min-h-0 max-w-[48rem] flex-1 flex-col">
                <PersonFields key={member.id} member={member} onChange={changeMember} />
                <div className="mt-auto flex justify-end pt-4">{removeButton}</div>
              </div>
            ) : (
              <EmptyState emoji="👋" />
            )}
          </SettingsCard>
        </div>
      ) : (
        /* People are edited on the People tab only (Settings cleanup, 2026-12-30). */
        <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-2">
          <SettingsCard title="Household" icon={HouseLine} tint="orange">
            <Field label="Name">
              <input value={draft.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} aria-label="Household name" className={editorInputClass} />
            </Field>
            <div className="mt-[0.8rem]">
              <Choice label="Time zone" value={draft.timeZone} onChange={(timeZone) => set({ timeZone })} options={withCurrent(TIME_ZONES, draft.timeZone)} />
            </div>
            <div className="mt-[0.8rem]">
              <Choice label="Currency" value={draft.currency} onChange={(currency) => set({ currency })} options={withCurrent(CURRENCIES, draft.currency)} />
            </div>
            {/* Rarely needed, so small and out of the way at the bottom. */}
            <div className="mt-auto flex flex-col gap-[0.35rem] border-t border-frame pt-[0.8rem]">
              <span className={fieldLabelClass}>Account</span>
              <div className="flex gap-2">
                <SoftLink href="/households">
                  <HouseLine size="1.5rem" aria-hidden />
                  Switch household
                </SoftLink>
                <form action={signOut}>
                  <button className={secondaryActionClass}>
                    <SignOut size="1.5rem" aria-hidden />
                    Sign out
                  </button>
                </form>
              </div>
            </div>
          </SettingsCard>

          <SettingsCard title="Measures" icon={Ruler} tint="green">
            <Field label="Units">
              <Toggle label="Units" value={draft.units} onChange={(units) => set({ units })} options={[{ value: "metric", label: "Metric" }, { value: "imperial", label: "Imperial" }]} />
            </Field>
            <Field label="Temperature" className="mt-[0.8rem]">
              <Toggle label="Temperature" value={draft.temperatureUnit} onChange={(temperatureUnit) => set({ temperatureUnit })} options={[{ value: "celsius", label: "Celsius" }, { value: "fahrenheit", label: "Fahrenheit" }]} />
            </Field>
            <Field label="A cup in recipes" className="mt-[0.8rem]">
              <Toggle label="A cup in recipes" value={draft.measures} onChange={(measures) => set({ measures })} options={[{ value: "canadian", label: "Canada · 250 ml" }, { value: "us", label: "US · 237 ml" }]} />
            </Field>
          </SettingsCard>
        </div>
      )}

      {guard.leaving ? <LeaveDialog what="some settings" saving={saving} onSave={() => save(guard.leaving)} onStay={guard.stay} onLeave={guard.leaveWithoutSaving} /> : null}
    </>
  );
}

/** The people as colour dots and names (no avatars), a page at a time, then whatever goes under them. */
function PeopleList({
  members,
  selected,
  onSelect,
  page,
  perPage,
  onPage,
  listRef,
  footer,
}: {
  members: MemberDraft[];
  selected: string | null;
  onSelect: (id: string) => void;
  page: number;
  perPage: number;
  onPage: (page: number) => void;
  listRef?: (el: HTMLUListElement | null) => void;
  footer: ReactNode;
}) {
  const pages = Math.max(1, Math.ceil(members.length / perPage));
  const p = Math.min(page, pages - 1);
  const shown = members.slice(p * perPage, (p + 1) * perPage);
  return (
    <SettingsCard title="People" icon={UsersThree} tint="blue" aside={<Pager page={p} pages={pages} onPage={onPage} />}>
      <ul ref={listRef} className={`flex flex-col overflow-hidden ${listRef ? "min-h-0 flex-1" : ""}`}>
        {shown.map((m) => (
          <li key={m.id}>
            <button
              type="button"
              onClick={() => onSelect(m.id)}
              aria-pressed={selected === m.id}
              className={`flex min-h-[3.75rem] w-full items-center gap-[0.7rem] rounded-[var(--radius)] px-[0.7rem] text-left ${selected === m.id ? "bg-rail shadow-[inset_0_0_0_2px_var(--color-ink)]" : ""} ${m.removed ? "opacity-60" : ""}`}
            >
              <ColourDot colour={m.colour} className="size-6" />
              <span className={`min-w-0 flex-1 truncate text-[1.5rem] font-extrabold text-ink ${m.removed ? "line-through" : ""}`}>{m.name || "New person"}</span>
              <span className="shrink-0 text-[1.15rem] font-bold text-ink-muted">
                {m.removed ? "Goes on Save" : m.role === "parent" ? (m.hasPin || m.pin ? "Parent · PIN set" : "Parent") : "Child"}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {footer}
    </SettingsCard>
  );
}

/** One person's details: colour, picture, name, born in, role, and a PIN for parents. */
function PersonFields({ member, onChange }: { member: MemberDraft; onChange: (c: Partial<MemberDraft>) => void }) {
  const who = member.name || "this person";
  return (
    <div className="flex flex-col gap-[0.6rem] pt-[0.8rem]">
      <Field label={`Colour for ${member.name || "them"}`}>
        <div role="radiogroup" aria-label={`Colour for ${who}`} className="flex flex-wrap gap-[0.45rem]">
          {PERSON_COLOURS.map((c) => {
            const on = member.colour === c.value;
            return (
              <button
                key={c.value}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={c.label}
                title={c.label}
                onClick={() => onChange({ colour: c.value })}
                className="size-12 rounded-full"
                style={{ background: strong(c.value), boxShadow: on ? "0 0 0 0.28rem var(--color-ink), inset 0 0 0 2px #fff" : "inset 0 0 0 2px rgb(255 255 255 / 0.4)" }}
              />
            );
          })}
        </div>
      </Field>
      <div className="grid grid-cols-[auto_minmax(0,1fr)_6.5rem] gap-x-3">
        <Field label="Picture">
          <EmojiPicker initial={member.icon ?? ""} fieldName="" nameText={member.name} letter fullScreen label={`Picture for ${who}`} onChange={(icon) => onChange({ icon: icon || null })} />
        </Field>
        <Field label="Name">
          <input value={member.name} onChange={(e) => onChange({ name: e.target.value })} maxLength={40} placeholder="Their name" aria-label="Name" className={editorInputClass} autoFocus={!member.name} />
        </Field>
        <Field label="Born in">
          <input
            inputMode="numeric"
            maxLength={4}
            value={member.birthYear ?? ""}
            placeholder="Year"
            aria-label="Born in"
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "");
              onChange({ birthYear: digits ? Number(digits) : null });
            }}
            className={`${editorInputClass} !px-3`}
          />
        </Field>
      </div>
      <Field label="Role">
        <Toggle label="Role" value={member.role} onChange={(role) => onChange({ role })} options={[{ value: "parent", label: "Parent" }, { value: "child", label: "Child" }]} />
      </Field>
      {member.role === "parent" ? (
        <div className="grid grid-cols-2 gap-x-4">
          <Field label={member.hasPin ? "New PIN" : "PIN"}>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              value={member.pin}
              placeholder={member.hasPin ? "••••" : "4 to 8 digits"}
              aria-label={member.hasPin ? "New PIN (a PIN is set)" : "PIN, 4 to 8 digits"}
              onChange={(e) => onChange({ pin: e.target.value.replace(/\D/g, "").slice(0, 8) })}
              className={editorInputClass}
            />
          </Field>
          <Field label="Type it again">
            <input type="password" inputMode="numeric" autoComplete="off" value={member.pinAgain} aria-label="Type the PIN again" onChange={(e) => onChange({ pinAgain: e.target.value.replace(/\D/g, "").slice(0, 8) })} className={editorInputClass} />
          </Field>
        </div>
      ) : null}
    </div>
  );
}

/** The Settings tabs, in order (Settings cleanup, 2026-12-30). */
const SETTINGS_TABS = [
  { tab: "people", label: "People" },
  { tab: "household", label: "Household" },
  { tab: "calendar", label: "Calendar" },
  { tab: "display", label: "Display" },
  { tab: "screen", label: "Screen saver" },
  { tab: "connected", label: "Connected" },
] as const;
