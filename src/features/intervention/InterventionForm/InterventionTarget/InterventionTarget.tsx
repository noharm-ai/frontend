import { useTranslation } from "react-i18next";

import { Row, Col } from "components/Grid";
import Heading from "components/Heading";
import { FormHeader } from "components/Forms/Form.style";
import PatientNameCache from "src/components/PatientName/PatientNameCache";

import { IInterventionFormItem } from "../InterventionFormSlice";

interface InterventionTargetProps {
  item: IInterventionFormItem;
  idPatient?: string | number | null;
}

function Line({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Row gutter={24} style={{ padding: "2px 0" }}>
      <Col span={8}>
        <Heading as="p" $size="14px">
          {label}:
        </Heading>
      </Col>
      <Col span={16}>{children}</Col>
    </Row>
  );
}

/**
 * What the intervention is on: the prescribed drug and its posology, or the
 * patient (by name, when known; otherwise the prescription)
 */
export function InterventionTarget({
  item,
  idPatient,
}: InterventionTargetProps) {
  const { t } = useTranslation();

  if (`${item.idPrescriptionDrug}` !== "0") {
    return (
      <FormHeader data-testid="intervention-form-target">
        <Line label={t("tableHeader.drug")}>{item.drug}</Line>
        <Line label={t("tableHeader.dose")}>{item.dosage}</Line>
        <Line label={t("tableHeader.frequency")}>
          {item.frequency && `${item.frequency.value} ${item.frequency.label}`}
        </Line>
        <Line label={t("tableHeader.route")}>{item.route}</Line>
      </FormHeader>
    );
  }

  if (!idPatient) {
    return (
      <FormHeader data-testid="intervention-form-target">
        <Line label={t("patientCard.prescription")}>
          #{item.intervention.idPrescription ?? item.idPrescription} (
          {t("patientCard.patientIntervention")})
        </Line>
      </FormHeader>
    );
  }

  return (
    <FormHeader data-testid="intervention-form-target">
      <Line label={t("patientCard.patient")}>
        <PatientNameCache idPatient={idPatient} />
      </Line>
      {item.age != null && <Line label={t("patientCard.age")}>{item.age}</Line>}
    </FormHeader>
  );
}
