import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useFormikContext } from "formik";
import type { FormikErrors } from "formik";
import {
  CalendarOutlined,
  InfoCircleOutlined,
  RightOutlined,
  SyncOutlined,
} from "@ant-design/icons";
import { Tag } from "antd";
import dayjs, { Dayjs } from "dayjs";

import { Checkbox, DatePicker, Select, Textarea } from "components/Inputs";
import { useAppSelector } from "src/store";
import {
  AntimicrobialTreatmentTypeEnum,
  InfectionFocusEnum,
} from "models/InfectionControlEnum";
import { formatDate, formatDateTime } from "utils/date";
import {
  trackInfectionControlAction,
  TrackedInfectionControlAction,
} from "src/utils/tracker";

import {
  ICourse,
  IFollowUpCourse,
  IFollowUpPending,
  ALERT_LEVELS,
} from "../../InfectionControlSlice";
import { CourseGantt } from "../../CourseGantt/CourseGantt";
import {
  describeIndication,
  describeReasons,
  describeSubstitute,
  infectionFocusLabel,
  treatmentTypeLabel,
} from "../../followUp";
import { formatRegimen } from "../../timeline";
import { EvaluationExamTriggers } from "../../EvaluationExamTriggers/EvaluationExamTriggers";
import { ChoiceChips } from "../ChoiceChips/ChoiceChips";
import { DecisionCards } from "../DecisionCards/DecisionCards";
import { ExamTriggerChoice } from "../ExamTriggerChoice/ExamTriggerChoice";
import { FieldError } from "../FieldError/FieldError";
import {
  ReviewDetailsDrawer,
  ReviewDetailsTab,
} from "../ReviewDetailsDrawer/ReviewDetailsDrawer";
import {
  canRecordIntervention,
  decisionFields,
  EvaluationEnd,
  EvaluationStart,
  endsBeforeStart,
  findEvaluatedCourse,
  getDecision,
  getExamTriggerIds,
  getSkipOutcome,
  getStartMoment,
  getSubstituteRelation,
  getValidityPeriod,
  getValidUntil,
  IDrugEvaluationFields,
  invalidatedBy,
  IReviewFields,
  isHistoryOnly,
  isOver,
  toDraftEvaluation,
  VALIDITY_DAYS,
  verdictLabel,
} from "../reviewForm";
import { DrugEvaluation } from "../ReviewModal.style";
import { SubstituteDrugSelect } from "../SubstituteDrugSelect/SubstituteDrugSelect";

interface DrugEvaluationStepProps {
  // the drug of the review form
  index: number;
  // the timeline of the drug and the follow-up of its courses
  timeline?: {
    courses: ICourse[];
    followUps: Record<string, IFollowUpCourse>;
  };
  // open reasons that make an evaluation on record no longer hold, by id
  invalidatedEvaluations: Record<string, IFollowUpPending[]>;
  // what keeps the drug from being done, checked as it is filled
  drugErrors: FormikErrors<IDrugEvaluationFields> | null;
  // the user tried to move on: what is missing shows at the fields
  showErrors: boolean;
  dischargeDate: string | null;
  now: Dayjs;
  // who writes reviews also adds, changes and deletes the exam trigger rules
  canEditExamTriggers: boolean;
}

const shortDate = (date: string | Dayjs | null | undefined) =>
  formatDate(date, "DD/MM");

/**
 * One running antimicrobial of the review: its timeline, the evaluation on
 * record and the new verdict - conforming, not conforming or left out - from
 * when, until when and what sends the patient back to pending
 */
export function DrugEvaluationStep({
  index,
  timeline,
  invalidatedEvaluations,
  drugErrors,
  showErrors,
  dischargeDate,
  now,
  canEditExamTriggers,
}: DrugEvaluationStepProps) {
  const { t } = useTranslation();
  const { values, setFieldValue } = useFormikContext<IReviewFields>();
  const interventionReasons = useAppSelector(
    (state) => state.infectionControl.interventionReasons,
  );
  const examTriggerRules = useAppSelector(
    (state) => state.infectionControl.examTriggers,
  );
  // what sends the patient back to pending is told in a line, open to change
  const [triggersOpen, setTriggersOpen] = useState(false);
  // the period of the evaluation is told in a line, open to change
  const [validityOpen, setValidityOpen] = useState(false);
  // the drawer with the prescription, the pendings and the alerts of the drug,
  // by its tab
  const [detailsTab, setDetailsTab] = useState<ReviewDetailsTab | null>(null);
  const openDetails = (tab: ReviewDetailsTab) => {
    trackInfectionControlAction(
      TrackedInfectionControlAction.OPEN_DRUG_DETAILS,
      { tab },
    );
    setDetailsTab(tab);
  };

  const evaluation = values.evaluations[index];
  const field = (name: string) => `evaluations.${index}.${name}`;
  const decision = getDecision(evaluation);
  const nonConforming = decision === "nonConforming";
  // the focus of a drug that prevents an infection may be left empty
  const focusRequired = !AntimicrobialTreatmentTypeEnum.isProphylaxis(
    evaluation.treatmentType,
  );
  // a reason related to another drug asks for the one recommended instead
  const substituteRelation = getSubstituteRelation(
    evaluation,
    interventionReasons.list,
  );
  const skipOutcome = getSkipOutcome(evaluation, invalidatedEvaluations);
  // the running course being evaluated
  const activeCourse = findEvaluatedCourse(timeline?.courses, evaluation);
  const regimen = activeCourse?.regimens.at(-1);
  const invalidations = invalidatedBy(
    evaluation.current,
    invalidatedEvaluations,
  );
  const hasPendings = !!evaluation.current && invalidations.length > 0;
  const alerts = activeCourse?.alerts ?? [];
  // a dot and a count for each level the alerts reach
  const alertLevels = ALERT_LEVELS.map((level) => ({
    level,
    count: alerts.filter((alert) => alert.level === level).length,
  })).filter(({ count }) => count > 0);
  const day =
    activeCourse &&
    (activeCourse.plannedDays != null
      ? t("infectionControl.timeline.dayPlanned", {
          count: activeCourse.days,
          planned: activeCourse.plannedDays,
        })
      : t("infectionControl.timeline.day", { count: activeCourse.days }));
  const validUntil = getValidUntil(evaluation);
  const period = getValidityPeriod(evaluation);
  const periodError = drugErrors?.end ?? null;
  // what keeps a field from being done, once the user tried to move on
  const fieldError = (name: keyof IDrugEvaluationFields) =>
    showErrors ? ((drugErrors?.[name] as string | undefined) ?? null) : null;
  // dates that do not make a period, or a date missing, keep the choices in
  // sight
  const validityShown =
    validityOpen ||
    !!periodError ||
    !!fieldError("startDate") ||
    !!fieldError("endDate");

  // the reasons of a non-conformity, or of the intervention a conforming
  // drug records, and the substitute they may ask for
  const reasonFields = (
    <>
      <div className="drug-notes-header">
        <label
          className="drug-section-title"
          htmlFor={field("interventionReasons")}
        >
          {t(
            nonConforming
              ? "infectionControl.review.reasons"
              : "infectionControl.review.interventionReasons",
          )}
        </label>
        <span className="drug-notes-hint required">
          {t("infectionControl.review.required")}
        </span>
      </div>
      <Select
        id={field("interventionReasons")}
        status={fieldError("interventionReasons") ? "error" : undefined}
        mode="multiple"
        allowClear
        optionFilterProp="children"
        style={{ width: "100%" }}
        placeholder={t("infectionControl.review.reasonsPlaceholder")}
        loading={interventionReasons.status === "loading"}
        notFoundContent={
          interventionReasons.status === "succeeded"
            ? t("infectionControl.review.reasonsEmpty")
            : undefined
        }
        value={evaluation.interventionReasons}
        onChange={(value: any) =>
          setFieldValue(field("interventionReasons"), value)
        }
      >
        {interventionReasons.list.map((reason) => (
          <Select.Option key={reason.id} value={reason.id}>
            {reason.name}
          </Select.Option>
        ))}
      </Select>
      <FieldError message={fieldError("interventionReasons")} />
      {substituteRelation && (
        <div className="drug-notes" data-testid="review-substitute">
          <div className="drug-notes-header">
            <label
              className="drug-section-title"
              htmlFor={field("substituteDrug")}
            >
              {t("infectionControl.review.substitute")}
            </label>
            <span
              className={`drug-notes-hint ${substituteRelation === "required" ? "required" : ""}`}
            >
              {t(
                substituteRelation === "required"
                  ? "infectionControl.review.substituteHintRequired"
                  : "infectionControl.review.substituteHintOptional",
              )}
            </span>
          </div>
          <SubstituteDrugSelect
            id={field("substituteDrug")}
            value={evaluation.substituteDrug}
            onChange={(drug) => setFieldValue(field("substituteDrug"), drug)}
            status={fieldError("substituteDrug") ? "error" : undefined}
          />
          <FieldError message={fieldError("substituteDrug")} />
        </div>
      )}
    </>
  );

  // the exam trigger rules of the schema and the ones turned on for the drug;
  // until they load (or when they failed to), the ones the evaluation on
  // record has, so what is sent stays in sight
  const examRules =
    examTriggerRules.status === "succeeded"
      ? examTriggerRules.list
      : (evaluation.current?.examTriggers ?? []);
  const examTriggerIds = getExamTriggerIds(evaluation, examTriggerRules);
  const toggleExamTrigger = (id: string, on: boolean) =>
    setFieldValue(
      field("examTriggers"),
      on
        ? [...examTriggerIds.filter((other) => other !== id), id]
        : examTriggerIds.filter((other) => other !== id),
    );

  // how many reasons send the patient back to pending
  const activeTriggers =
    [
      evaluation.watchExpiry,
      evaluation.watchPosology,
      evaluation.watchCulture,
    ].filter(Boolean).length + examTriggerIds.length;

  return (
    <DrugEvaluation data-testid="review-drug">
      <div className="drug-header">
        <div className="drug-header-main">
          <h3 className="drug-name">
            {evaluation.drug}
            {!evaluation.reviewRequired && (
              <Tag style={{ marginLeft: 8 }} data-testid="review-drug-exempt">
                {t("infectionControl.reviewExceptions.exemptTag")}
              </Tag>
            )}
          </h3>
          {activeCourse && (
            <div className="drug-regimen">
              {regimen && formatRegimen(regimen) && (
                <span>{formatRegimen(regimen)}</span>
              )}
              {/* the whole prescription, complement included, in the drawer */}
              <button
                type="button"
                className="link-button"
                data-testid="review-prescription-link"
                onClick={() => openDetails("prescription")}
              >
                {t("infectionControl.review.prescriptionDetails")}
              </button>
            </div>
          )}
        </div>

        {(hasPendings || alerts.length > 0) && (
          // the details of the drug open in a drawer, a tab each
          <div className="drug-header-chips">
            {hasPendings && (
              <button
                type="button"
                className="drug-chip pendings"
                data-testid="review-pendings-chip"
                onClick={() => openDetails("pendings")}
              >
                <span className="drug-chip-dot" />
                {t("infectionControl.review.pendingsCount", {
                  count: invalidations.length,
                })}
                <RightOutlined />
              </button>
            )}
            {alerts.length > 0 && (
              <button
                type="button"
                className="drug-chip"
                data-testid="review-alerts-chip"
                onClick={() => openDetails("alerts")}
              >
                {t("infectionControl.review.alertsChip")}
                {alertLevels.map(({ level, count }) => (
                  <span
                    key={level}
                    className={`drug-chip-level ${level}`}
                    data-testid={`review-alerts-chip-${level}`}
                  >
                    <span className="drug-chip-dot" />
                    {count}
                  </span>
                ))}
                <RightOutlined />
              </button>
            )}
          </div>
        )}
      </div>

      <ReviewDetailsDrawer
        tab={detailsTab}
        onTabChange={setDetailsTab}
        onClose={() => setDetailsTab(null)}
        drug={evaluation.drug}
        subtitle={[day, regimen && formatRegimen(regimen)]
          .filter(Boolean)
          .join(" · ")}
        course={activeCourse}
        evaluation={evaluation.current}
        invalidations={invalidations}
        now={now}
      />

      {timeline && (
        <div className="drug-timeline" data-testid="review-timeline">
          <CourseGantt
            courses={timeline.courses}
            now={now}
            dischargeDate={dischargeDate}
            followUps={timeline.followUps}
            invalidatedEvaluations={invalidatedEvaluations}
            compact
            // what is being filled shows up as it is chosen
            draftEvaluation={toDraftEvaluation(evaluation)}
          />
        </div>
      )}

      {evaluation.current && !invalidations.length && (
        <div className="drug-current" data-testid="review-current-evaluation">
          <span className="drug-current-label">
            {t("infectionControl.review.currentEvaluation")}
          </span>
          <div>
            <strong>{verdictLabel(evaluation.current.conforming, t)}</strong>{" "}
            {t("infectionControl.review.evaluatedBy", {
              date: formatDateTime(evaluation.current.createdAt),
              user: evaluation.current.createdBy ?? "-",
            })}
          </div>
          {describeIndication(evaluation.current, t) && (
            <div data-testid="review-current-indication">
              {t("infectionControl.indication.label", {
                indication: describeIndication(evaluation.current, t),
              })}
            </div>
          )}
          {describeReasons(evaluation.current) && (
            <div>
              {t("infectionControl.evaluation.reasons", {
                reasons: describeReasons(evaluation.current),
              })}
            </div>
          )}
          {describeSubstitute(evaluation.current) && (
            <div>
              {t("infectionControl.evaluation.substitute", {
                drug: describeSubstitute(evaluation.current),
              })}
            </div>
          )}
          <EvaluationExamTriggers evaluation={evaluation.current} />
          {evaluation.current.notes && <em>{evaluation.current.notes}</em>}
        </div>
      )}

      <section
        className="drug-section"
        data-kb="infectionControl.review.decision"
      >
        <h4 className="drug-section-title">
          {t("infectionControl.review.decision")}
        </h4>
        <DecisionCards
          aria-label={t("infectionControl.review.decision")}
          value={decision}
          onChange={(value) => {
            const fields = decisionFields(value);
            setFieldValue(field("evaluate"), fields.evaluate);
            setFieldValue(field("conforming"), fields.conforming);
          }}
          invalid={!!fieldError("conforming")}
          options={[
            {
              value: "conforming",
              label: verdictLabel(true, t),
              description: t("infectionControl.review.conformingDescription"),
            },
            {
              value: "nonConforming",
              label: verdictLabel(false, t),
              description: t(
                "infectionControl.review.nonConformingDescription",
              ),
            },
            {
              value: "skip",
              label: t("infectionControl.review.skipLabel"),
              description: t(
                `infectionControl.review.skip.${skipOutcome}.description`,
              ),
            },
          ]}
        />
        <FieldError
          message={
            fieldError("conforming") &&
            t("infectionControl.review.decisionRequired")
          }
        />
      </section>

      {decision === "skip" && (
        <div className="drug-notice" data-testid="review-skip-notice">
          <InfoCircleOutlined />
          <span>{t(`infectionControl.review.skip.${skipOutcome}.notice`)}</span>
        </div>
      )}

      {evaluation.evaluate && decision !== null && (
        <div className="drug-options">
          <section
            className="drug-indication"
            data-kb="infectionControl.review.indication"
            data-testid="review-indication"
          >
            <div className="drug-notes" data-testid="review-treatment-type">
              <div className="drug-notes-header">
                <span className="drug-section-title">
                  {t("infectionControl.indication.treatmentType")}
                </span>
                <span className="drug-notes-hint required">
                  {t("infectionControl.review.requiredMale")}
                </span>
              </div>
              <ChoiceChips<number>
                aria-label={t("infectionControl.indication.treatmentType")}
                value={evaluation.treatmentType}
                onChange={(value) =>
                  setFieldValue(field("treatmentType"), value)
                }
                invalid={!!fieldError("treatmentType")}
                options={AntimicrobialTreatmentTypeEnum.list.map((type) => ({
                  value: type,
                  label: treatmentTypeLabel(type, t),
                }))}
              />
              <FieldError message={fieldError("treatmentType")} />
            </div>
            <div className="drug-notes" data-testid="review-infection-focus">
              <div className="drug-notes-header">
                <label
                  className="drug-section-title"
                  htmlFor={field("infectionFoci")}
                >
                  {t("infectionControl.indication.focus")}
                </label>
                <span
                  className={`drug-notes-hint ${focusRequired ? "required" : ""}`}
                >
                  {t(
                    focusRequired
                      ? "infectionControl.review.requiredMale"
                      : "infectionControl.review.optionalMale",
                  )}
                </span>
              </div>
              <Select
                id={field("infectionFoci")}
                status={fieldError("infectionFoci") ? "error" : undefined}
                mode="multiple"
                allowClear
                optionFilterProp="label"
                style={{ width: "100%" }}
                placeholder={t("infectionControl.indication.focusPlaceholder")}
                value={evaluation.infectionFoci}
                onChange={(value: any) =>
                  setFieldValue(field("infectionFoci"), value ?? [])
                }
                options={InfectionFocusEnum.list.map((focus) => ({
                  value: focus,
                  label: infectionFocusLabel(focus, t),
                }))}
              />
              <FieldError message={fieldError("infectionFoci")} />
            </div>
          </section>

          <section
            className="drug-option-box"
            data-kb="infectionControl.review.validity"
            data-testid="review-validity"
          >
            <div className="drug-option-summary">
              <CalendarOutlined className="drug-option-icon" />
              <span>
                {t("infectionControl.review.validityTitle")}:{" "}
                <span
                  className={`drug-period ${periodError ? "error" : ""} ${period.days == null ? "empty" : ""}`}
                  data-testid="review-period"
                >
                  {periodError ??
                    (period.days != null
                      ? t("infectionControl.review.period", {
                          from: shortDate(period.from),
                          until: shortDate(period.until),
                          count: period.days,
                        })
                      : t("infectionControl.review.periodEmpty"))}
                </span>
              </span>
              <button
                type="button"
                className="link-button"
                aria-expanded={validityShown}
                onClick={() => setValidityOpen(!validityShown)}
              >
                {t(
                  validityShown
                    ? "infectionControl.review.reopenHide"
                    : "infectionControl.review.reopenChange",
                )}
              </button>
            </div>

            {validityShown && (
              <div className="drug-validity">
                <span className="drug-validity-label">
                  {t("infectionControl.review.start")}
                </span>
                <div className="drug-validity-choice">
                  <ChoiceChips<EvaluationStart>
                    aria-label={t("infectionControl.review.start")}
                    value={evaluation.start}
                    onChange={(value) => setFieldValue(field("start"), value)}
                    options={[
                      {
                        value: "courseStart",
                        label: t("infectionControl.review.startCourse"),
                        date: shortDate(evaluation.courseStart),
                      },
                      {
                        value: "now",
                        label: t("infectionControl.review.startNow"),
                        date: shortDate(dayjs()),
                      },
                      {
                        value: "date",
                        label: t("infectionControl.review.startDate"),
                      },
                    ]}
                  />
                  {evaluation.start === "date" && (
                    <DatePicker
                      format="DD/MM/YYYY"
                      value={evaluation.startDate}
                      onChange={(value: Dayjs | null) =>
                        setFieldValue(field("startDate"), value)
                      }
                      status={fieldError("startDate") ? "error" : undefined}
                      // from the day the course started up to today
                      disabledDate={(current: Dayjs) =>
                        !!current &&
                        (current.isBefore(evaluation.courseStart, "day") ||
                          current.isAfter(dayjs(), "day"))
                      }
                      aria-label={t("infectionControl.review.start")}
                    />
                  )}
                  <FieldError message={fieldError("startDate")} />
                </div>

                <span className="drug-validity-label">
                  {t("infectionControl.review.validUntil")}
                </span>
                <div className="drug-validity-choice">
                  <ChoiceChips<EvaluationEnd>
                    aria-label={t("infectionControl.review.validUntil")}
                    value={evaluation.end}
                    onChange={(value) => setFieldValue(field("end"), value)}
                    options={[
                      ...(evaluation.treatmentEnd
                        ? [
                            {
                              value: "treatmentEnd" as EvaluationEnd,
                              label: t("infectionControl.review.endTreatment"),
                              date: shortDate(evaluation.treatmentEnd),
                              // over before an evaluation starting later
                              disabled: endsBeforeStart(
                                evaluation,
                                dayjs(evaluation.treatmentEnd),
                              ),
                            },
                          ]
                        : []),
                      ...VALIDITY_DAYS.map((days) => ({
                        value: `days${days}` as EvaluationEnd,
                        label: t("infectionControl.review.endDays", {
                          count: days,
                        }),
                        date: shortDate(
                          getValidUntil(evaluation, `days${days}`),
                        ),
                      })),
                      {
                        value: "date",
                        label: t("infectionControl.review.endDate"),
                      },
                    ]}
                  />
                  {evaluation.end === "date" && (
                    <DatePicker
                      format="DD/MM/YYYY"
                      value={evaluation.endDate}
                      onChange={(value: Dayjs | null) =>
                        setFieldValue(field("endDate"), value)
                      }
                      status={fieldError("endDate") ? "error" : undefined}
                      // from the day it starts, even if already over
                      disabledDate={(current: Dayjs) =>
                        !!current &&
                        current.isBefore(getStartMoment(evaluation), "day")
                      }
                      aria-label={t("infectionControl.review.validUntil")}
                    />
                  )}
                  <FieldError message={fieldError("endDate")} />
                </div>
              </div>
            )}

            {isHistoryOnly(evaluation) ? (
              // over before the evaluation in force: it neither
              // replaces it nor settles its reasons
              <div className="drug-field-info" data-testid="review-end-history">
                {t("infectionControl.review.endHistory", {
                  date: formatDate(evaluation.current!.validFrom),
                })}
              </div>
            ) : (
              !periodError &&
              validUntil &&
              isOver(validUntil) && (
                <div className="drug-field-info" data-testid="review-end-past">
                  {t(
                    evaluation.watchExpiry
                      ? "infectionControl.review.endPastPending"
                      : "infectionControl.review.endPast",
                  )}
                </div>
              )
            )}
          </section>

          <div
            className="drug-option-box"
            data-kb="infectionControl.review.triggers"
            data-testid="review-triggers"
          >
            <div className="drug-option-summary">
              <SyncOutlined className="drug-option-icon" />
              <span>
                {t("infectionControl.review.triggersTitle")}:{" "}
                <span
                  className={`drug-period ${activeTriggers ? "" : "empty"}`}
                  data-testid="review-triggers-count"
                >
                  {activeTriggers
                    ? t("infectionControl.review.triggersActive", {
                        count: activeTriggers,
                      })
                    : t("infectionControl.review.triggersNone")}
                </span>
              </span>
              <button
                type="button"
                className="link-button"
                aria-expanded={triggersOpen}
                onClick={() => setTriggersOpen(!triggersOpen)}
              >
                {t(
                  triggersOpen
                    ? "infectionControl.review.reopenHide"
                    : "infectionControl.review.reopenChange",
                )}
              </button>
            </div>
            {triggersOpen && (
              <div className="drug-option-details">
                <Checkbox
                  checked={evaluation.watchExpiry}
                  onChange={(e: any) =>
                    setFieldValue(field("watchExpiry"), e.target.checked)
                  }
                >
                  {t("infectionControl.review.triggerExpired")}
                </Checkbox>
                <Checkbox
                  checked={evaluation.watchPosology}
                  onChange={(e: any) =>
                    setFieldValue(field("watchPosology"), e.target.checked)
                  }
                >
                  {t("infectionControl.review.triggerPosology")}
                </Checkbox>
                <Checkbox
                  checked={evaluation.watchCulture}
                  onChange={(e: any) =>
                    setFieldValue(field("watchCulture"), e.target.checked)
                  }
                  data-testid="review-trigger-culture"
                >
                  {t("infectionControl.review.triggerCulture")}
                </Checkbox>
                <ExamTriggerChoice
                  rules={examRules}
                  checkedIds={examTriggerIds}
                  onToggle={toggleExamTrigger}
                  canManage={
                    canEditExamTriggers &&
                    examTriggerRules.status === "succeeded"
                  }
                />
              </div>
            )}
          </div>

          {nonConforming && (
            <div
              className="drug-notes"
              data-kb="infectionControl.review.reasons"
              data-testid="review-reasons"
            >
              {reasonFields}
              {canRecordIntervention(evaluation) && (
                <div data-testid="review-create-intervention">
                  <Checkbox
                    checked={evaluation.createIntervention}
                    onChange={(e: any) =>
                      setFieldValue(
                        field("createIntervention"),
                        e.target.checked,
                      )
                    }
                  >
                    {t("infectionControl.review.createIntervention")}
                  </Checkbox>
                  {evaluation.createIntervention && (
                    <div className="drug-field-info">
                      {t("infectionControl.review.createInterventionInfo")}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {decision === "conforming" && canRecordIntervention(evaluation) && (
            <div
              className="drug-notes"
              data-kb="infectionControl.review.conformingIntervention"
              data-testid="review-conforming-intervention"
            >
              <Checkbox
                checked={evaluation.conformingIntervention}
                onChange={(e: any) =>
                  setFieldValue(
                    field("conformingIntervention"),
                    e.target.checked,
                  )
                }
              >
                {t("infectionControl.review.createIntervention")}
              </Checkbox>
              {evaluation.conformingIntervention && (
                <>
                  <div className="drug-field-info">
                    {t("infectionControl.review.createInterventionInfo")}
                  </div>
                  <div className="drug-notes" data-testid="review-reasons">
                    {reasonFields}
                  </div>
                </>
              )}
            </div>
          )}

          <div className="drug-notes">
            <div className="drug-notes-header">
              <label className="drug-section-title" htmlFor={field("notes")}>
                {t(
                  nonConforming
                    ? "infectionControl.review.justification"
                    : "infectionControl.review.evaluationNotes",
                )}
              </label>
              <span
                className={`drug-notes-hint ${nonConforming ? "required" : ""}`}
              >
                {t(
                  nonConforming
                    ? "infectionControl.review.required"
                    : "infectionControl.review.optional",
                )}
              </span>
            </div>
            <Textarea
              id={field("notes")}
              status={fieldError("notes") ? "error" : undefined}
              autoSize={{ minRows: 3, maxRows: 6 }}
              placeholder={t(
                nonConforming
                  ? "infectionControl.review.justificationPlaceholder"
                  : "infectionControl.review.evaluationNotesPlaceholder",
              )}
              value={evaluation.notes}
              onChange={(e: any) =>
                setFieldValue(field("notes"), e.target.value)
              }
            />
            <FieldError message={fieldError("notes")} />
          </div>
        </div>
      )}
    </DrugEvaluation>
  );
}
