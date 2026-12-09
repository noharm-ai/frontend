import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Dropdown, Empty, Spin } from "antd";
import type { MenuProps } from "antd";
import {
  CloseOutlined,
  DownOutlined,
  PlusOutlined,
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
import Permission from "models/Permission";
import PermissionService from "services/PermissionService";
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
import {
  countByFilter,
  groupInterventions,
  INTERVENTION_FILTERS,
  InterventionFilter,
  matchesFilter,
} from "../interventions";
import { InterventionCard } from "./InterventionCard/InterventionCard";
import {
  InterventionRow,
  OutcomeAction,
} from "./InterventionRow/InterventionRow";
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

  // the outcome form: on a pending one; on a closed one, to change its
  // outcome (read again for its edit), to view it or to undo it
  const openOutcome = (
    intervention: IInfectionControlIntervention,
    action: OutcomeAction,
    outcome: string,
  ) => {
    trackInfectionControlAction(
      TrackedInfectionControlAction.OPEN_INTERVENTION_OUTCOME,
      { outcome: action === "view" ? "view" : outcome },
    );
    dispatch(
      setSelectedIntervention({
        open: true,
        idIntervention: intervention.idIntervention,
        outcome,
        view: action === "view",
        ...(action === "change" ? { editAlert: true } : {}),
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

  const [filter, setFilter] = useState<InterventionFilter>("all");
  const counts = useMemo(() => countByFilter(list), [list]);
  const groups = useMemo(() => groupInterventions(list), [list]);

  // each opening starts on all of them (set while rendering, as React
  // advises for state that follows a prop)
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setFilter("all");
  }

  const changeFilter = (next: InterventionFilter) => {
    trackInfectionControlAction(
      TrackedInfectionControlAction.FILTER_INTERVENTIONS,
      { filter: next },
    );
    setFilter(next);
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

    const visible = groups
      .map((group) => ({
        group,
        interventions: group.interventions.filter((intervention) =>
          matchesFilter(intervention, filter),
        ),
      }))
      .filter(({ interventions }) => interventions.length > 0);

    if (visible.length === 0) {
      return (
        <div
          className="interventions-state"
          data-testid="ic-interventions-empty-filter"
        >
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={t("infectionControl.interventions.emptyFilter")}
          />
        </div>
      );
    }

    return (
      <div className="interventions-cards">
        {visible.map(({ group, interventions }) => (
          <InterventionCard
            key={group.key}
            patient={group.patient}
            drugName={group.drugName}
            total={group.interventions.length}
            pending={group.pending}
          >
            {interventions.map((intervention) => (
              <InterventionRow
                key={intervention.idIntervention}
                intervention={intervention}
                canEdit={canRegister}
                canSetOutcome={canSetOutcome}
                canViewOutcome={canViewOutcome}
                onEdit={() =>
                  openForm(
                    interventionItem(intervention),
                    !!intervention.idInfectionControlEvaluation,
                  )
                }
                onOutcome={(action, outcome) =>
                  openOutcome(intervention, action, outcome)
                }
              />
            ))}
          </InterventionCard>
        ))}
      </div>
    );
  };

  return (
    <>
      <DefaultModal
        open={open}
        width={880}
        centered
        destroyOnHidden
        onCancel={onClose}
        footer={null}
        closable={false}
        // the whole height of the screen; only the cards scroll
        styles={{
          container: {
            padding: 0,
            overflow: "hidden",
            height: "calc(100dvh - 48px)",
            display: "flex",
            flexDirection: "column",
          },
          body: {
            padding: 0,
            flex: 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
          },
        }}
      >
        <InterventionsBody
          data-kb="infectionControl.interventions"
          data-testid="ic-interventions"
        >
          <header className="interventions-header">
            <h2 className="section-title">
              {t("infectionControl.interventions.title")}
              {status === "succeeded" && list.length > 0 && (
                <span
                  className="interventions-count"
                  data-testid="ic-interventions-count"
                >
                  {list.length}
                </span>
              )}
              <KnowledgeBaseIcon
                anchor="infectionControl.interventions.articles"
                label="Intervenções do controle de infecção"
              />
            </h2>
            <div className="interventions-actions">
              {canRegister && (
                <Dropdown
                  trigger={["click"]}
                  menu={registerMenu}
                  disabled={status !== "succeeded" || !hasTarget}
                >
                  <Button
                    type="primary"
                    className="register-button"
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
              <Button
                type="text"
                icon={<CloseOutlined />}
                aria-label={t("infectionControl.interventions.close")}
                data-testid="ic-interventions-close"
                onClick={onClose}
              />
            </div>
          </header>
          {status === "succeeded" && list.length > 0 && (
            <div
              className="interventions-filters"
              data-kb="infectionControl.interventions.filter"
              role="group"
              aria-label={t("infectionControl.interventions.filter")}
            >
              {INTERVENTION_FILTERS.map((option) => (
                <Button
                  key={option}
                  size="small"
                  className={
                    option === filter
                      ? "interventions-filter active"
                      : "interventions-filter"
                  }
                  aria-pressed={option === filter}
                  data-testid={`ic-interventions-filter-${option}`}
                  onClick={() => changeFilter(option)}
                >
                  {t(`infectionControl.interventions.filters.${option}`)}
                  <span className="interventions-filter-count">
                    {counts[option]}
                  </span>
                </Button>
              ))}
            </div>
          )}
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
