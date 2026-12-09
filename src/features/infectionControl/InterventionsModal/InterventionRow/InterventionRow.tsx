import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Tag } from "antd";
import { EditOutlined, SwapOutlined } from "@ant-design/icons";

import InterventionStatus from "models/InterventionStatus";
import { formatDateTime } from "utils/date";

import type { IInfectionControlIntervention } from "../../InfectionControlSlice";
import { OUTCOMES, PENDING_STATUS } from "../../interventions";
import { OutcomePanel } from "../OutcomePanel/OutcomePanel";
import { InterventionRowRoot } from "./InterventionRow.style";

// how the outcome form opens: on a pending one, changing a closed one, to
// view a closed one or to undo it (back to pending)
export type OutcomeAction = "set" | "change" | "view" | "undo";

interface InterventionRowProps {
  intervention: IInfectionControlIntervention;
  // changes a pending one (WRITE_INFECTION_CONTROL)
  canEdit: boolean;
  canSetOutcome: boolean;
  canViewOutcome: boolean;
  onEdit: () => void;
  onOutcome: (action: OutcomeAction, outcome: string) => void;
}

/** One intervention of a drug's card */
export function InterventionRow({
  intervention,
  canEdit,
  canSetOutcome,
  canViewOutcome,
  onEdit,
  onOutcome,
}: InterventionRowProps) {
  const { t } = useTranslation();
  const panelId = useId();
  // the outcomes of a closed one, opened by "Alterar desfecho"
  const [changing, setChanging] = useState(false);

  const pending = intervention.status === PENDING_STATUS;
  const status = InterventionStatus.translate(intervention.status, t);
  // as the outcome buttons name them
  const statusLabel = pending
    ? t("infectionControl.interventions.pending")
    : OUTCOMES.includes(intervention.status)
      ? t(`infectionControl.interventions.outcomes.${intervention.status}`)
      : status.label;

  const action = () => {
    if (pending) {
      if (!canEdit) return null;

      return (
        <Button
          size="small"
          icon={<EditOutlined />}
          data-testid="intervention-edit"
          onClick={onEdit}
        >
          {t("infectionControl.interventions.edit")}
        </Button>
      );
    }

    // the outcome form reads it with the screening's read
    if (!canViewOutcome) return null;

    if (!canSetOutcome) {
      return (
        <Button
          type="link"
          size="small"
          data-testid="intervention-view-outcome"
          onClick={() => onOutcome("view", PENDING_STATUS)}
        >
          {t("infectionControl.interventions.viewOutcome")}
        </Button>
      );
    }

    return (
      <Button
        type="link"
        size="small"
        aria-expanded={changing}
        aria-controls={changing ? panelId : undefined}
        data-testid="intervention-change-outcome"
        onClick={() => setChanging((open) => !open)}
      >
        {t("infectionControl.interventions.changeOutcome")}
      </Button>
    );
  };

  const panel = () => {
    if (!canSetOutcome) return null;

    if (pending) {
      return (
        <OutcomePanel
          current={null}
          onPick={(outcome) => onOutcome("set", outcome)}
        />
      );
    }

    if (!changing || !canViewOutcome) return null;

    // the form takes it from here
    const pick = (outcomeAction: OutcomeAction, outcome: string) => {
      setChanging(false);
      onOutcome(outcomeAction, outcome);
    };

    return (
      <OutcomePanel
        id={panelId}
        current={intervention.status}
        onPick={(outcome) => pick("change", outcome)}
        extra={
          <>
            <Button
              type="link"
              size="small"
              data-testid="intervention-view-outcome"
              onClick={() => pick("view", PENDING_STATUS)}
            >
              {t("infectionControl.interventions.viewOutcome")}
            </Button>
            <Button
              type="link"
              size="small"
              danger
              data-testid="intervention-undo-outcome"
              onClick={() => pick("undo", PENDING_STATUS)}
            >
              {t("infectionControl.interventions.undoOutcome")}
            </Button>
          </>
        }
      />
    );
  };

  return (
    <InterventionRowRoot data-testid="ic-intervention">
      <div className="row-top">
        <div className="row-title">
          <span className="row-reasons">{intervention.reasonDescription}</span>
          {intervention.idInfectionControlEvaluation && (
            <Tag color="blue" className="row-review">
              {t("infectionControl.interventions.fromReview")}
            </Tag>
          )}
        </div>
        <Tag
          color={status.color ?? undefined}
          className="row-status"
          data-testid="intervention-status"
        >
          {statusLabel}
        </Tag>
      </div>

      {intervention.interactionsDescription && (
        <div className="row-substitute">
          <SwapOutlined aria-hidden="true" />
          <span>
            {t("infectionControl.interventions.substitute")}{" "}
            <strong>{intervention.interactionsDescription}</strong>
          </span>
        </div>
      )}

      {intervention.observation && (
        <p className="row-notes">{intervention.observation}</p>
      )}

      <div className="row-meta">
        <span>
          {formatDateTime(intervention.date)}
          {intervention.user && ` · ${intervention.user}`}
        </span>
        {action()}
      </div>

      {panel()}
    </InterventionRowRoot>
  );
}
