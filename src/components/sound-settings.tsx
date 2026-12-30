import { getHousehold } from "@/lib/household";
import { SoundOverlays, SoundSetup, SoundTaps } from "./sounds";

/**
 * In the layout, once for the whole app: tells the sound player the
 * household's settings (volume, quiet hours, time zone) and listens for
 * the taps and the opening sheets that make a sound wherever they happen.
 */
export async function SoundsHere() {
  const household = await getHousehold();
  if (!household) return null;
  return (
    <>
      <SoundSetup settings={household.settings.sounds} timeZone={household.settings.timeZone} />
      <SoundTaps />
      <SoundOverlays />
    </>
  );
}
