import { AppFrame, ScreenHeader } from "@/components/ui";
import { SoundBoard } from "./board";

/**
 * The sound board (temporary, 2026-12-30): Connor picks Almanac's sounds by
 * ear on the kitchen screen. Once he has chosen, the winners move into the
 * app and this page and public/sounds/candidates/ go away.
 */
export default function SoundsPage() {
  return (
    <AppFrame section="settings">
      <ScreenHeader title="Sounds" sub="Tap to listen. The lit one is your pick." />
      <SoundBoard />
    </AppFrame>
  );
}
