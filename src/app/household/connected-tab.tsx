"use client";

import { CloudSun, MusicNotes } from "@phosphor-icons/react";
import type { WeatherPlace } from "@/lib/weather";
import { SubTabs } from "./fields";
import { SpotifyTab, type SpotifyInfo } from "./spotify-tab";
import { WeatherTab, type WeatherInfo } from "./weather-tab";

/*
 * Settings › Connected (Settings cleanup, 2026-12-30): the outside
 * services Almanac uses, the weather (and pollen) and Spotify, one sub-tab
 * each so their setup steps fit without scrolling.
 */

export type ConnectedView = "weather" | "spotify";

export function ConnectedTab({
  view,
  onView,
  weather,
  onWeather,
  weatherInfo,
  spotify,
}: {
  view: ConnectedView;
  onView: (v: ConnectedView) => void;
  weather: WeatherPlace | null;
  onWeather: (place: WeatherPlace | null) => void;
  weatherInfo: WeatherInfo;
  spotify: SpotifyInfo;
}) {
  return (
    <div className="flex flex-col gap-4 lg:min-h-0 lg:flex-1">
      <SubTabs
        label="Connected"
        tabs={[
          { id: "weather", label: "Weather", icon: CloudSun },
          { id: "spotify", label: "Spotify", icon: MusicNotes },
        ]}
        value={view}
        onChange={onView}
      />
      {view === "weather" ? <WeatherTab value={weather} onChange={onWeather} info={weatherInfo} /> : <SpotifyTab info={spotify} />}
    </div>
  );
}
