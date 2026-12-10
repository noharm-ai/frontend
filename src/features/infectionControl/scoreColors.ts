import { AWARE_COLORS, awareKey } from "features/culture/awareLevel";

// a badge color and the text that reads on it
export interface IScoreColor {
  background: string;
  text: string;
}

const DARK_TEXT = "#2e3c5a";
const LIGHT_TEXT = "#fff";

// the global score ranges of the prescription prioritization (the card's
// color, `class` in the backend's prioritization_service): above 90 red,
// above 60 orange, above 10 yellow, green up to 10
const GLOBAL_SCORE_COLORS: { above: number; color: IScoreColor }[] = [
  { above: 90, color: { background: "#E53935", text: LIGHT_TEXT } },
  { above: 60, color: { background: "#FB8C00", text: DARK_TEXT } },
  { above: 10, color: { background: "#FDD835", text: DARK_TEXT } },
  { above: -Infinity, color: { background: "#7CB342", text: DARK_TEXT } },
];

/** The color of a global score, by the prioritization's ranges */
export const globalScoreColor = (score: number): IScoreColor =>
  GLOBAL_SCORE_COLORS.find(({ above }) => score > above)!.color;

// the text on each AWaRe group color (AWARE_COLORS, as the drug lists show
// the group)
const AWARE_TEXT: Record<string, string> = {
  1: DARK_TEXT,
  2: DARK_TEXT,
  3: LIGHT_TEXT,
  4: LIGHT_TEXT,
  unknown: DARK_TEXT,
};

/** The color of an AWaRe score: the one of the highest AWaRe group among the
 * antimicrobials still prescribed (grey when none has a group) */
export const awareScoreColor = (level: number | null): IScoreColor => {
  const key = awareKey(level);
  return { background: AWARE_COLORS[key], text: AWARE_TEXT[key] };
};
