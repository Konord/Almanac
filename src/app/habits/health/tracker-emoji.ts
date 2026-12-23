import { eventEmoji } from "@/lib/emoji";
import type { HealthTracker } from "../health-data";

/**
 * A tracker's picture: its own, or for a medicine always the pill (a guess from
 * the name gave "Fever medicine" the same thermometer as Temperature), or one
 * from its name, or one for its kind.
 */
export const trackerEmoji = (t: Pick<HealthTracker, "icon" | "kind" | "name">) =>
  t.icon || (t.kind === "medicine" ? "💊" : eventEmoji(null, t.name, t.kind === "number" ? "🌡" : "🤒"));
