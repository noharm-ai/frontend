import React from "react";

import Tooltip from "components/Tooltip";

import { Badge } from "./ScoreBadge.style";

interface ScoreBadgeProps {
  value: number | null;
  color: (value: number) => string;
  hint?: React.ReactNode;
}

/**
 * A worklist score with a small badge in its color on its left (the global
 * score's range, the AWaRe score's highest group); "-" without a score
 */
export function ScoreBadge({ value, color, hint }: ScoreBadgeProps) {
  if (value === null || value === undefined) return <>-</>;

  const badge = (
    <Badge className="score-badge" $color={color(value)}>
      <span className="score-dot" />
      <span className="score-value">{value}</span>
    </Badge>
  );

  return hint ? <Tooltip title={hint}>{badge}</Tooltip> : badge;
}
