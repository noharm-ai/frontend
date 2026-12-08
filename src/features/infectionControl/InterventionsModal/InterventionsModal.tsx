import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Dropdown, Empty, Spin, Tag } from "antd";
import type { MenuProps } from "antd";
import {
  DownOutlined,
  PlusOutlined,
  EditOutlined,
  ReloadOutlined,
} from "@ant-design/icons";

import DefaultModal from "components/Modal";
import { KnowledgeBaseIcon } from "features/knowledgeBase/KnowledgeBaseIcon/KnowledgeBaseIcon";
import { useAppDispatch, useAppSelector } from "src/store";
import InterventionOutcome from "features/intervention/InterventionOutcome/InterventionOutcome";
import { InterventionForm } from "features/intervention/InterventionForm/InterventionForm";
import {
  IInterventionFormItem,
  IInterventionFormReason,
  InterventionOrigin,
} from "features/intervention/InterventionForm/InterventionFormSlice";
import {
  reset as resetOutcome,
  setSelectedIntervention,
} from "features/intervention/InterventionOutcome/InterventionOutcomeSlice";
import InterventionStatus from "models/InterventionStatus";
import Permission from "models/Permission";
import PermissionService from "services/PermissionService";
import { formatDateTime } from "utils/date";
import {
  trackInfectionControlAction,
  TrackedInfectionControlAction,
} from "src/utils/tracker";

import {
  fetchFollowUp,
  fetchInterventions,
  IInfectionControlIntervention,
  IInterventionDrugTarget,
  IInterventionTargets,
} from "../InfectionControlSlice";
import { OUTCOMES } from "../interventions";
import { InterventionsBody } from "./InterventionsModal.style";

interface InterventionsModalProps {
  open: boolean;
  onClose: () => void;
  admissionNumber: string;
  idPatient: string | null;
  // registering takes WRITE_INFECTION_CONTROL
  canRegister: boolean;
}

// infection control registers with the reasons flagged for it
const isInfectionControlReason = (reason: IInterventionFormReason) =>
  reason.infectionControl;

const option = <T,>(value: T | "" | null | undefined): T | null =>
  value ? value : null;

const dosage = (
  dose: number | null,
  measureUnit: { label: string } | null,
): string =>
  [dose, measureUnit?.label].filter((part) => part != null).join(" ");

const drugItem = (
  target: IInterventionDrugTarget,
  admissionNumber: number,
): IInterventionFormItem => ({
  idPrescription: target.idPrescription,
  idPrescriptionDrug: target.idPrescriptionDrug,
  admissionNumber,
  idSegment: target.idSegment,
  idDrug: target.idDrug,
  drug: target.drug,
  dose: target.dose,
  dosage: dosage(target.dose, target.measureUnit),
  measureUnit: target.measureUnit,
  frequency: target.frequency,
  route: target.route,
  interval: target.interval,
  time: target.time,
  intervention: {},
});

const patientItem = (
  patient: NonNullable<IInterventionTargets["patient"]>,
  admissionNumber: number,
): IInterventionFormItem => ({
  idPrescription: patient.idPrescription,
  idPrescriptionDrug: "0",
  admissionNumber,
  idSegment: patient.idSegment,
  intervention: { idPrescription: patient.idPrescription },
});

// a registered one, as /intervencoes opens it
const interventionItem = (
  intervention: IInfectionControlIntervention,
): IInterventionFormItem => {
  const measureUnit = option(intervention.measureUnit);

  return {
    idPrescription: intervention.idPrescription,
    idPrescriptionDrug: intervention.id,
    admissionNumber: intervention.admissionNumber,
    idSegment: intervention.idSegment,
    idDrug: intervention.idDrug,
    drug: intervention.drugName,
    dose: intervention.dose,
    dosage: dosage(intervention.dose, measureUnit),
    measureUnit,
    frequency: option(intervention.frequency),
    route: intervention.route,
    time: intervention.time,
    intervention,
  };
};

/**
 * The interventions infection control registered for the admission, in its
 * reviews or here, on a running antimicrobial or on the patient, and their
 * outcomes, set with the screening's outcome form. Loaded each time it opens
 */
export function InterventionsModal({
  open,
  onClose,
  admissionNumber,
  idPatient,
  canRegister,
}: InterventionsModalProps) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { status, list, targets } = useAppSelector(
    (state) => state.infectionControl.interventions,
  );
  // the screening's intervention form, on a new or a registered intervention
  const [form, setForm] = useState<{
    item: IInterventionFormItem | null;
    // a review recorded it: undoing it would leave the review without it
    fromReview: boolean;
    // a new form on each opening (InterventionForm)
    key: number;
  }>({ item: null, fromReview: false, key: 0 });

  const openForm = (item: IInterventionFormItem, fromReview = false) => {
    trackInfectionControlAction(
      TrackedInfectionControlAction.OPEN_INTERVENTION_FORM,
      {
        edit: !!item.intervention.idIntervention,
        target: item.idPrescriptionDrug === "0" ? "patient" : "drug",
      },
    );
    setForm((previous) => ({ item, fromReview, key: previous.key + 1 }));
  };

  // the outcome is set by infection control or by the screening; its form
  // reads the intervention with the screening's read
  const canSetOutcome =
    PermissionService().has(Permission.WRITE_INFECTION_CONTROL) ||
    PermissionService().has(Permission.WRITE_PRESCRIPTION);
  const canViewOutcome = PermissionService().has(Permission.READ_PRESCRIPTION);

  const load = () => dispatch(fetchInterventions({ admissionNumber }));

  // the outcome form is global: one left open here would open on the next
  // page that mounts it
  useEffect(
    () => () => {
      dispatch(resetOutcome());
    },
    [dispatch],
  );

  // only while open, and afresh each time: a review may have recorded new ones
  useEffect(() => {
    if (open) load();
  }, [open, admissionNumber]); // eslint-disable-line react-hooks/exhaustive-deps

  const openOutcome = (
    intervention: IInfectionControlIntervention,
    outcome: string,
    view = false,
  ) => {
    trackInfectionControlAction(
      TrackedInfectionControlAction.OPEN_INTERVENTION_OUTCOME,
      { outcome: view ? "view" : outcome },
    );
    dispatch(
      setSelectedIntervention({
        open: true,
        idIntervention: intervention.idIntervention,
        outcome,
        view,
      }),
    );
  };

  // an outcome, or an intervention undone, changes the status the review
  // history shows too
  const reload = () => {
    load();
    dispatch(fetchFollowUp({ admissionNumber, refresh: true }));
  };

  const registerMenu: MenuProps = {
    items: [
      ...targets.drugs.map((target) => ({
        key: `drug-${target.idPrescriptionDrug}`,
        label: target.drug,
      })),
      ...(targets.patient
        ? [
            ...(targets.drugs.length ? [{ type: "divider" as const }] : []),
            {
              key: "patient",
              label: t("infectionControl.interventions.patient"),
            },
          ]
        : []),
    ],
    onClick: ({ key }) => {
      const number = Number(admissionNumber);
      if (key === "patient" && targets.patient) {
        openForm(patientItem(targets.patient, number));
        return;
      }

      const target = targets.drugs.find(
        (drug) => `drug-${drug.idPrescriptionDrug}` === key,
      );
      if (target) openForm(drugItem(target, number));
    },
  };
  const hasTarget = targets.drugs.length > 0 || !!targets.patient;

  const outcomeAction = (intervention: IInfectionControlIntervention) => {
    if (intervention.status === "s") {
      if (!canSetOutcome) return null;

      const menu: MenuProps = {
        items: OUTCOMES.map((outcome) => ({
          key: outcome,
          label: t(`interventionStatus.${outcome}`),
        })),
        onClick: ({ key }) => openOutcome(intervention, key),
      };

      return (
        <Dropdown trigger={["click"]} menu={menu}>
          <Button
            size="small"
            data-testid="intervention-outcome"
            icon={<DownOutlined />}
            iconPlacement="end"
          >
            {t("infectionControl.interventions.outcome")}
          </Button>
        </Dropdown>
      );
    }

    if (!canViewOutcome) return null;

    const menu: MenuProps = {
      items: [
        {
          key: "view",
          label: t("infectionControl.interventions.viewOutcome"),
        },
        ...(canSetOutcome
          ? [
              {
                key: "undo",
                danger: true,
                label: t("infectionControl.interventions.undoOutcome"),
              },
            ]
          : []),
      ],
      onClick: ({ key }) => openOutcome(intervention, "s", key === "view"),
    };

    return (
      <Dropdown trigger={["click"]} menu={menu}>
        <Button
          size="small"
          data-testid="intervention-outcome"
          icon={<DownOutlined />}
          iconPlacement="end"
        >
          {t("infectionControl.interventions.outcome")}
        </Button>
      </Dropdown>
    );
  };

  const body = () => {
    if (status === "failed") {
      return (
        <div className="interventions-state">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={t("infectionControl.interventions.loadError")}
          />
          <Button icon={<ReloadOutlined />} onClick={load}>
            {t("infectionControl.retry")}
          </Button>
        </div>
      );
    }

    if (status !== "succeeded") {
      return (
        <div className="interventions-state">
          <Spin />
        </div>
      );
    }

    if (list.length === 0) {
      return (
        <div className="interventions-state">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={t("infectionControl.interventions.empty")}
          />
        </div>
      );
    }

    return (
      <ul className="interventions-list">
        {list.map((intervention) => {
          const statusTag = InterventionStatus.translate(
            intervention.status,
            t,
          );

          return (
            <li key={intervention.idIntervention} data-testid="ic-intervention">
              <div className="intervention-main">
                <div className="intervention-target">
                  {intervention.id === "0"
                    ? t("infectionControl.interventions.patient")
                    : intervention.drugName}
                  {intervention.idInfectionControlEvaluation && (
                    <Tag className="intervention-origin">
                      {t("infectionControl.interventions.fromReview")}
                    </Tag>
                  )}
                </div>
                <div className="intervention-reasons">
                  {intervention.reasonDescription}
                </div>
                {intervention.interactionsDescription && (
                  <div className="intervention-substitute">
                    {t("infectionControl.interventions.substitute", {
                      drugs: intervention.interactionsDescription,
                    })}
                  </div>
                )}
                {intervention.observation && (
                  <div className="intervention-notes">
                    {intervention.observation}
                  </div>
                )}
                <div className="intervention-meta">
                  {formatDateTime(intervention.date)}
                  {intervention.user && ` · ${intervention.user}`}
                </div>
              </div>
              <div className="intervention-side">
                <Tag
                  color={statusTag.color ?? undefined}
                  data-testid="intervention-status"
                >
                  {statusTag.label}
                </Tag>
                <div className="intervention-actions">
                  {canRegister && intervention.status === "s" && (
                    <Button
                      size="small"
                      icon={<EditOutlined />}
                      data-testid="intervention-edit"
                      onClick={() =>
                        openForm(
                          interventionItem(intervention),
                          !!intervention.idInfectionControlEvaluation,
                        )
                      }
                    >
                      {t("infectionControl.interventions.edit")}
                    </Button>
                  )}
                  {outcomeAction(intervention)}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <>
      <DefaultModal
        open={open}
        width={760}
        centered
        destroyOnHidden
        onCancel={onClose}
        footer={null}
      >
        <InterventionsBody
          data-kb="infectionControl.interventions"
          data-testid="ic-interventions"
        >
          <header className="interventions-header">
            <h2 className="section-title">
              {t("infectionControl.interventions.title")}
              {status === "succeeded" && list.length > 0 && (
                <span className="interventions-count">{list.length}</span>
              )}
              <KnowledgeBaseIcon
                anchor="infectionControl.interventions.articles"
                label="Intervenções do controle de infecção"
              />
            </h2>
            {canRegister && (
              <Dropdown
                trigger={["click"]}
                menu={registerMenu}
                disabled={status !== "succeeded" || !hasTarget}
              >
                <Button
                  icon={<PlusOutlined />}
                  data-kb="infectionControl.interventions.register"
                  data-testid="intervention-register"
                  disabled={status !== "succeeded" || !hasTarget}
                  title={
                    status === "succeeded" && !hasTarget
                      ? t("infectionControl.interventions.noTarget")
                      : undefined
                  }
                >
                  {t("infectionControl.interventions.register")}
                  <DownOutlined />
                </Button>
              </Dropdown>
            )}
          </header>
          <div className="interventions-body">{body()}</div>
        </InterventionsBody>
      </DefaultModal>

      {canRegister && (
        <InterventionForm
          key={form.key}
          item={form.item}
          onClose={() => setForm((previous) => ({ ...previous, item: null }))}
          onSaved={reload}
          origin={InterventionOrigin.INFECTION_CONTROL}
          reasonFilter={isInfectionControlReason}
          aggIdPrescription={
            form.item?.idPrescriptionDrug === "0"
              ? form.item.idPrescription
              : null
          }
          idPatient={idPatient}
          disableUndo={form.fromReview}
        />
      )}
      <InterventionOutcome onSaved={reload} />
    </>
  );
}
