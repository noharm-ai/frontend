import type { ReactNode } from "react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "antd";

import { OUTCOMES } from "../../interventions";
import { OutcomePanelRoot } from "./OutcomePanel.style";

interface OutcomePanelProps {
  // the outcome it has, pressed; null while pending
  current: string | null;
  // opens the outcome form on the one picked
  onPick: (outcome: string) => void;
  id?: string;
  // more actions after the outcomes ("Ver desfecho", "Desfazer desfecho")
  extra?: ReactNode;
}

/** The outcomes an intervention can be given, one button each */
export function OutcomePanel({
  current,
  onPick,
  id,
  extra,
}: OutcomePanelProps) {
  const { t } = useTranslation();
  const labelId = useId();

  return (
    <OutcomePanelRoot id={id} data-testid="intervention-outcome-panel">
      <span className="outcome-label" id={labelId}>
        {t("infectionControl.interventions.outcomeLabel")}
      </span>
      <div className="outcome-options" role="group" aria-labelledby={labelId}>
        {OUTCOMES.map((outcome) => {
          const pressed = current === outcome;

          return (
            <Button
              key={outcome}
              size="small"
              className={pressed ? "outcome-option pressed" : "outcome-option"}
              aria-pressed={pressed}
              data-testid={`intervention-outcome-${outcome}`}
              onClick={() => onPick(outcome)}
            >
              {t(`infectionControl.interventions.outcomes.${outcome}`)}
            </Button>
          );
        })}
      </div>
      {extra && <div className="outcome-extra">{extra}</div>}
    </OutcomePanelRoot>
  );
}
