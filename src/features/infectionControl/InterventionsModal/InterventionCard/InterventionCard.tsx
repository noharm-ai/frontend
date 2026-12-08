import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { MedicineBoxOutlined, UserOutlined } from "@ant-design/icons";

import { InterventionCardRoot } from "./InterventionCard.style";

interface InterventionCardProps {
  // on the patient, not on a drug
  patient: boolean;
  drugName: string;
  // of the card, whatever the filter shows
  total: number;
  pending: number;
  // the rows (InterventionRow)
  children: ReactNode;
}

/** The interventions on one drug (or on the patient) */
export function InterventionCard({
  patient,
  drugName,
  total,
  pending,
  children,
}: InterventionCardProps) {
  const { t } = useTranslation();

  return (
    <InterventionCardRoot data-testid="ic-intervention-card">
      <header className="card-header">
        <span className="card-icon" aria-hidden="true">
          {patient ? <UserOutlined /> : <MedicineBoxOutlined />}
        </span>
        <div className="card-target">
          <span className="card-eyebrow">
            {patient
              ? t("infectionControl.interventions.patient")
              : t("infectionControl.interventions.drug")}
          </span>
          <h3 className="card-name" data-testid="ic-intervention-card-name">
            {patient ? t("infectionControl.interventions.onPatient") : drugName}
          </h3>
        </div>
        <span
          className="card-summary"
          data-testid="ic-intervention-card-summary"
        >
          {t("infectionControl.interventions.count", { count: total })}
          {pending > 0 &&
            ` · ${t("infectionControl.interventions.waiting", { count: pending })}`}
        </span>
      </header>
      <ul className="card-rows">{children}</ul>
    </InterventionCardRoot>
  );
}
