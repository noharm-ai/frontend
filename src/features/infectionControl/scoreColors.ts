import { AWARE_COLORS, awareKey } from "features/culture/awareLevel";

// the global score ranges of the prescription prioritization (the card's
// color, `class` in the backend's prioritization_service): above 90 red,
// above 60 orange, above 10 yellow, green up to 10
const GLOBAL_SCORE_COLORS: { above: number; color: string }[] = [
  { above: 90, color: "#E53935" },
  { above: 60, color: "#FB8C00" },
  { above: 10, color: "#FDD835" },
  { above: -Infinity, color: "#7CB342" },
];

/** The color of a global score, by the prioritization's ranges */
export const globalScoreColor = (score: number): string =>
  GLOBAL_SCORE_COLORS.find(({ above }) => score > above)!.color;

/** The color of an AWaRe score: the one of the highest AWaRe group among the
 * antimicrobials still prescribed, as the drug lists show the group (grey
 * when none has a group) */
export const awareScoreColor = (level: number | null): string =>
  AWARE_COLORS[awareKey(level)];
