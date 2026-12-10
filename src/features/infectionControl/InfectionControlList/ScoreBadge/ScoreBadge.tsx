import React from "react";

import Tooltip from "components/Tooltip";

import { IScoreColor } from "../../scoreColors";
import { Badge } from "./ScoreBadge.style";

interface ScoreBadgeProps {
  value: number | null;
  color: (value: number) => IScoreColor;
  hint?: React.ReactNode;
}

/**
 * A worklist score as a badge in its color (the global score's range, the
 * AWaRe score's highest group); "-" without a score
 */
export function ScoreBadge({ value, color, hint }: ScoreBadgeProps) {
  if (value === null || value === undefined) return <>-</>;

  const { background, text } = color(value);
  const badge = (
    <Badge className="score-badge" $background={background} $text={text}>
      {value}
    </Badge>
  );

  return hint ? <Tooltip title={hint}>{badge}</Tooltip> : badge;
}
