import { useCallback, useEffect, useMemo } from "react";
import { isEmpty } from "lodash";
import { Formik } from "formik";
import * as Yup from "yup";
import { useTranslation } from "react-i18next";
import { RollbackOutlined } from "@ant-design/icons";
import { Alert } from "antd";

import { Row } from "components/Grid";
import Button from "components/Button";
import Dropdown from "components/Dropdown";
import Tooltip from "components/Tooltip";
import notification from "components/notification";
import Heading from "components/Heading";
import DefaultModal from "components/Modal";
import Base from "components/Forms/Intervention/Base";
import InterventionReasonRelationType from "models/InterventionReasonRelationType";
import interventionStatus from "models/InterventionStatus";
import FeaturesService from "services/features";
import { useAppDispatch, useAppSelector } from "src/store";
import { setSelectedIntervention as setSelectedInterventionOutcome } from "features/intervention/InterventionOutcome/InterventionOutcomeSlice";
import { searchDrugs, fetchDrugSummary } from "features/drugs/DrugsSlice";
import { KnowledgeBaseIcon } from "features/knowledgeBase/KnowledgeBaseIcon/KnowledgeBaseIcon";
import { getErrorMessage } from "utils/errorHandler";
import {
  trackInterventionAction,
  TrackedInterventionAction,
} from "src/utils/tracker";

import {
  fetchInterventionFormReasons,
  IInterventionFormIntervention,
  IInterventionFormItem,
  IInterventionFormReason,
  InterventionOrigin,
  ISavedIntervention,
  saveInterventionForm,
} from "./InterventionFormSlice";
import { InterventionTarget } from "./InterventionTarget/InterventionTarget";
import {
  InterventionFormBody,
  InterventionFormFooter,
} from "./InterventionForm.style";

// the outcomes an intervention can be saved and marked with
const OUTCOMES = ["a", "n", "j", "x"];
// what the screening's tests and analytics find the save button by
const SAVE_BUTTON_ID = { id: "btn-interv-save-action" };

export interface InterventionFormProps {
  // the drug or patient the intervention is on, and the intervention; the
  // form is open while there is one
  item: IInterventionFormItem | null;
  onClose: () => void;
  // the interventions saved (or undone), as the screening lists them
  onSaved?: (interventions: IInterventionFormIntervention[]) => void;
  // where a new intervention is registered, when not in the screening
  origin?: InterventionOrigin;
  // the reasons offered; the ones the intervention already has stay
  reasonFilter?: (reason: IInterventionFormReason) => boolean;
  // the prescription-day the screening shows, the base of the economy
  aggIdPrescription?: string | null;
  // the prescription status (or each one's, by idPrescription), to warn
  // that a blocking reason no longer blocks a checked prescription
  prescriptionStatus?: string | null;
  prescriptionHeaders?: Record<string, { status: string }> | null;
  idPatient?: string | number | null;
  disableUndo?: boolean;
}

/**
 * The intervention form: registers an intervention on a prescribed drug or on
 * the patient, or changes, undoes or saves and sets the outcome of one. It
 * reads nothing of the screening: what it is on and the prescription come in
 * its props. Give each opening a new key, so a saved intervention is not left
 * in it
 */
export function InterventionForm({
  item,
  onClose,
  onSaved,
  origin,
  reasonFilter,
  aggIdPrescription = null,
  prescriptionStatus = null,
  prescriptionHeaders = null,
  idPatient = null,
  disableUndo = false,
}: InterventionFormProps) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const reasons = useAppSelector((state) => state.interventionForm.reasons);
  const isSaving = useAppSelector(
    (state) => state.interventionForm.saveStatus === "loading",
  );
  const drugs = useAppSelector((state) => state.drugs.search);
  const drugSummary = useAppSelector((state) => state.drugs.summary);
  const features = useAppSelector((state: any) => state.user.account.features);
  const featureService = FeaturesService(features);
  const open = !!item;

  useEffect(() => {
    if (open) {
      dispatch(fetchInterventionFormReasons());
    }
  }, [open, dispatch]);

  // stable: the transcription fetches the drug summary in an effect that
  // depends on it, and a new function each render would fetch it again and
  // again
  const loadDrugSummary = useCallback(
    (idDrug: string, idSegment: number) =>
      dispatch(fetchDrugSummary({ idDrug, idSegment })),
    [dispatch],
  );
  const loadDrugs = useCallback(
    (idSegment: number, params: Record<string, unknown>) =>
      dispatch(searchDrugs({ idSegment, params })),
    [dispatch],
  );

  const reasonList = useMemo(() => {
    if (!reasonFilter) return reasons.list;

    const chosen = item?.intervention.idInterventionReason ?? [];
    return reasons.list.filter(
      (reason) => reasonFilter(reason) || chosen.includes(reason.id),
    );
  }, [reasons.list, reasonFilter, item]);

  const initialValues = useMemo(() => {
    if (!item) return null;

    const intervention = item.intervention;
    const transcriptable = {
      dose: item.dose ?? null,
      frequency: item.frequency ? item.frequency.value : null,
      frequencyLabel: item.frequency ? item.frequency.label : null,
      measureUnit: item.measureUnit ? item.measureUnit.value : null,
      measureUnitLabel: item.measureUnit ? item.measureUnit.label : null,
      route: item.route ?? null,
      idDrug: item.idDrug ? `${item.idDrug}` : null,
      idDrugLabel: item.drug ?? null,
      interval: item.interval ?? null,
      intervalLabel: item.time ?? null,
    };
    const ram = (intervention.ram ?? {}) as Record<string, unknown>;

    return {
      transcriptable,
      values: {
        idPrescription: item.idPrescription,
        idPrescriptionDrug: item.idPrescriptionDrug,
        admissionNumber: item.admissionNumber,
        idIntervention: intervention.idIntervention,
        error: intervention.error,
        cost: intervention.cost,
        idInterventionReason: intervention.idInterventionReason,
        reasonDescription: null,
        interactions: intervention.interactions,
        interactionsList: intervention.interactionsList,
        observation: intervention.observation || "",
        transcription: intervention.transcription != null,
        economyDays: intervention.economyDays,
        expendedDose: intervention.expendedDose,
        nonce: intervention.nonce,
        status: intervention.status,
        period: item.totalPeriod,
        version: "1.0",
        updateResponsible: false,
        transcriptionData: {
          ...transcriptable,
          ...(intervention.transcription ?? {}),
        } as Record<string, unknown>,
        ramData: {
          detection: ram.detection ?? null,
          internalNotificationCode: ram.internalNotificationCode ?? null,
          anvisaCode: ram.anvisaCode ?? null,
          brand: ram.brand ?? null,
          batch: ram.batch ?? null,
          expiration: ram.expiration ?? null,
          symptoms: ram.symptoms ?? null,
          suspended: ram.suspended ?? false,
          describedInLeaflet: ram.describedInLeaflet ?? false,
          severity: ram.severity ?? null,
          severityDetail: ram.severityDetail ?? null,
          causality: ram.causality ?? null,
        },
      },
    };
  }, [item]);

  if (!item || !initialValues) {
    return null;
  }

  type Values = typeof initialValues.values;
  const { transcriptable } = initialValues;

  const validationSchema = Yup.object().shape({
    idInterventionReason: Yup.array()
      .nullable()
      .min(1, t("validation.atLeastOne"))
      .required(t("validation.requiredField")),
    interactions: Yup.array()
      .nullable()
      .when("idInterventionReason", {
        is: (selectedReasons: number[] | null) =>
          !isEmpty(selectedReasons) &&
          (selectedReasons ?? []).some((id) => {
            const reason = reasons.list.find((r) => r.id === id);
            return (
              !!reason &&
              InterventionReasonRelationType.isRequired(reason.relationType)
            );
          }),
        then: (schema) =>
          schema
            .min(1, t("validation.atLeastOne"))
            .required(t("validation.requiredField")),
      }),
  });

  // only what the transcription changes, with the drug's extra fields
  const getTranscriptionData = (data: Record<string, unknown>) => {
    const changed: Record<string, unknown> = {};

    (Object.keys(transcriptable) as (keyof typeof transcriptable)[]).forEach(
      (prop) => {
        if (data[prop] !== transcriptable[prop]) {
          changed[prop] = data[prop];
        }
      },
    );

    const summary = drugSummary?.data as {
      extraFields?: { id: string }[];
      removeFields?: string[];
    } | null;

    summary?.extraFields?.forEach((field) => {
      if (data[field.id] !== null && data[field.id] !== undefined) {
        changed[field.id] = data[field.id];
      }
    });

    summary?.removeFields?.forEach((field) => {
      delete changed[field];
    });

    return isEmpty(changed) ? null : changed;
  };

  const save = (
    params: Record<string, unknown>,
  ): Promise<ISavedIntervention[] | null> =>
    dispatch(
      saveInterventionForm(origin ? { ...params, origin } : params),
    ).then((response: any) => {
      if (response.error) {
        notification.error({
          message: t("error.title"),
          description: getErrorMessage(response, t),
        });
        return null;
      }

      const saved = response.payload as ISavedIntervention[];
      onSaved?.(saved);
      return saved;
    });

  const onSubmit = (values: Values) => {
    const { transcription, transcriptionData, ...params } = values;
    const outcome = values.status;

    trackInterventionAction(TrackedInterventionAction.CLICK_SAVE, {
      title: outcome,
    });

    save({
      ...params,
      status: "s",
      transcription: transcription
        ? getTranscriptionData(transcriptionData)
        : null,
      aggIdPrescription,
    }).then((saved) => {
      if (!saved) return;

      notification.success({ message: t("success.intervention") });
      onClose();

      if (outcome && outcome !== "s" && outcome !== "0" && saved.length) {
        dispatch(
          setSelectedInterventionOutcome({
            idIntervention: saved[0].idIntervention,
            outcome,
            open: true,
          }),
        );
      }
    });
  };

  const undo = () => {
    save({
      idIntervention: item.intervention.idIntervention,
      status: "0",
    }).then((saved) => {
      if (!saved) return;

      notification.success({ message: t("interventionForm.undone") });
      onClose();
    });
  };

  const isPending = item.intervention.status === "s";
  const isClosed = interventionStatus
    .getClosedStatuses()
    .includes(item.intervention.status ?? "");
  const fromInfectionControl =
    !!item.intervention.infectionControl &&
    origin !== InterventionOrigin.INFECTION_CONTROL;

  return (
    <Formik
      enableReinitialize
      onSubmit={onSubmit}
      initialValues={initialValues.values}
      validationSchema={validationSchema}
    >
      {({ handleSubmit, setFieldValue }) => (
        <DefaultModal
          open={open}
          width={700}
          centered
          destroyOnHidden
          onCancel={onClose}
          footer={
            <InterventionFormFooter>
              <Button
                onClick={onClose}
                disabled={isSaving}
                className="gtm-bt-cancel-interv"
              >
                {t("interventionForm.btnCancel")}
              </Button>
              {isPending && !disableUndo && (
                <Tooltip title={t("interventionForm.btnUndo")} placement="top">
                  <Button
                    className="gtm-bt-undo-interv"
                    data-testid="intervention-form-undo"
                    danger
                    icon={<RollbackOutlined style={{ fontSize: 16 }} />}
                    ghost
                    loading={isSaving}
                    onClick={undo}
                  />
                </Tooltip>
              )}
              <Tooltip title={isClosed ? t("interventionForm.closed") : ""}>
                <Dropdown.Button
                  {...SAVE_BUTTON_ID}
                  loading={isSaving}
                  disabled={isClosed}
                  type="primary"
                  onClick={() => {
                    setFieldValue("status", item.intervention.status);
                    handleSubmit();
                  }}
                  menu={{
                    items: OUTCOMES.map((outcome) => ({
                      key: outcome,
                      label: t("interventionForm.btnSaveAndMark", {
                        status: t(`interventionStatus.${outcome}`),
                      }),
                    })),
                    onClick: ({ key }: { key: string }) => {
                      setFieldValue("status", key);
                      handleSubmit();
                    },
                  }}
                >
                  {t("interventionForm.btnSave")}
                </Dropdown.Button>
              </Tooltip>
            </InterventionFormFooter>
          }
        >
          <InterventionFormBody
            data-kb="intervention.form"
            data-testid="intervention-form"
          >
            <header>
              <Heading $margin="0 0 11px" className="intervention-form-title">
                {t("interventionForm.title")}
                <KnowledgeBaseIcon
                  anchor="intervention.form.articles"
                  label={t("interventionForm.title")}
                  global
                />
              </Heading>
            </header>

            <InterventionTarget item={item} idPatient={idPatient} />

            {fromInfectionControl && (
              <Alert
                type="info"
                showIcon
                data-testid="intervention-form-infection-control"
                message={t("interventionForm.createdByInfectionControl")}
                style={{ marginBottom: "15px" }}
              />
            )}

            <form onSubmit={handleSubmit}>
              <Row gutter={[16, 16]}>
                <Base
                  drugData={item}
                  fetchDrugSummary={loadDrugSummary}
                  drugSummary={drugSummary}
                  intervention={{ item }}
                  reasons={{
                    isFetching: reasons.status === "loading",
                    list: reasonList,
                  }}
                  searchDrugs={loadDrugs}
                  drugs={drugs}
                  featureService={featureService}
                  prescriptionStatus={prescriptionStatus}
                  prescriptionHeaders={prescriptionHeaders}
                />
              </Row>
            </form>
          </InterventionFormBody>
        </DefaultModal>
      )}
    </Formik>
  );
}
