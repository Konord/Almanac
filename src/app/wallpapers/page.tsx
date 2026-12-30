import { Suspense } from "react";
import { AppFrame, LoadingOutline } from "@/components/ui";
import { requireHousehold } from "@/lib/household";
import { createClient } from "@/lib/supabase/server";
import type { Wallpaper } from "@/lib/wallpapers";
import { WallpapersScreen } from "./screen";

/**
 * Living wallpapers (2026-12-30): the Yule log, an aquarium, farm and
 * nest cams, full screen on the kitchen screen. Opened from the apps in
 * the menu tray. Adding or taking one away needs a parent's PIN.
 */
export default function WallpapersPage() {
  return (
    <AppFrame section="wallpapers">
      <Suspense fallback={<LoadingOutline />}>
        <WallpapersContent />
      </Suspense>
    </AppFrame>
  );
}

async function WallpapersContent() {
  await requireHousehold();
  const supabase = await createClient();
  const [{ data, error }, { data: hasPin }] = await Promise.all([
    supabase.from("wallpapers").select("id, name, icon, video_id, channel_id, live").order("sort_order").order("name"),
    supabase.rpc("household_has_parent_pin"),
  ]);
  if (error) throw error;
  const wallpapers: Wallpaper[] = data.map((w) => ({ id: w.id, name: w.name, icon: w.icon, videoId: w.video_id, channelId: w.channel_id, live: w.live }));
  return <WallpapersScreen wallpapers={wallpapers} hasPin={hasPin === true} />;
}
