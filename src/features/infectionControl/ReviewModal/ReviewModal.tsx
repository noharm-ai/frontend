import { useEffect, useMemo, useRef, useState } from "react";
import { Formik } from "formik";
import { useTranslation } from "react-i18next";
import {
  ExclamationCircleOutlined,
  InfoCircleOutlined,
  LeftOutlined,
} from "@ant-design/icons";
import { Button } from "antd";
import { Dayjs } from "dayjs";

import DefaultModal from "components/Modal";
import notification from "components/notification";
import Feature from "models/Feature";
import { FeatureService } from "services/FeatureService";
import { KnowledgeBaseIcon } from "features/knowledgeBase/KnowledgeBaseIcon/KnowledgeBaseIcon";
import { useAppDispatch, useAppSelector } from "src/store";
import { getErrorMessage } from "utils/errorHandler";
import { Form } from "styles/Form.style";
import {
  trackInfectionControlAction,
  TrackedInfectionControlAction,
} from "src/utils/tracker";

import {
  fetchClinicalNoteTypes,
  fetchExamTriggers,
  fetchInterventionReasons,
  IAntimicrobialTimeline,
  ICourse,
  IFollowUp,
  IFollowUpCourse,
  saveReview,
  setReviewOpen,
} from "../InfectionControlSlice";
import { courseKey, getInvalidatedEvaluations } from "../followUp";
import {
  ClinicalNoteStep,
  ClinicalNoteUnavailable,
} from "./ClinicalNoteStep/ClinicalNoteStep";
import { DrugEvaluationStep } from "./DrugEvaluationStep/DrugEvaluationStep";
import { ReviewRail } from "./ReviewRail/ReviewRail";
import { ReviewSummaryStep } from "./ReviewSummaryStep/ReviewSummaryStep";
import {
  findEvaluatedCourse,
  EvaluationDecision,
  getDecision,
  getEvaluationSchema,
  ALL_TRIGGERS_ON,
  getInitialValues,
  getSkipOutcome,
  getValidationSchema,
  IReviewFields,
  toReviewPayload,
  validateClinicalNote,
  validateDrug,
} from "./reviewForm";
import { ReviewBody } from "./ReviewModal.style";

interface ReviewModalProps {
  followUp: IFollowUp;
  // the patient, the courses and the exams the clinical note tells about
  timeline: IAntimicrobialTimeline;
  // the antimicrobial timeline of the admission, plotted for each drug
  courses: ICourse[];
  dischargeDate: string | null;
  drugNames: Record<number, string>;
  now: Dayjs;
  // without WRITE_INFECTION_CONTROL the review is gone through, not saved
  canSave: boolean;
}

/**
 * The infectologist's review of the patient, one step per running
 * antimicrobial - its timeline, its current evaluation and a new verdict,
 * conforming, not conforming or left out, valid until a date - then a step to
 * schedule the next review and a last, optional one for the clinical note the
 * review writes in the patient's record. Drugs without an evaluation in force
 * (none, expired or with a changed posology) are to be evaluated; the others
 * keep it unless evaluated again.
 */
export function ReviewModal({
  followUp,
  timeline,
  courses,
  dischargeDate,
  drugNames,
  now,
  canSave,
}: ReviewModalProps) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { open, status } = useAppSelector(
    (state) => state.infectionControl.review,
  );
  const reasons = useAppSelector(
    (state) => state.infectionControl.interventionReasons.list,
  );
  const clinicalNoteTypes = useAppSelector(
    (state) => state.infectionControl.clinicalNoteTypes,
  );
  const examTriggerRules = useAppSelector(
    (state) => state.infectionControl.examTriggers,
  );
  const cultures = useAppSelector((state) => state.infectionControl.cultures);
  // the user ducks are untyped legacy JS
  const account = useAppSelector((state: any) => state.user.account);
  const isSaving = status === "loading";
  const hasMultiClinicalNotes = FeatureService.has(
    Feature.MULTI_CLINICAL_NOTES,
  );
  const [step, setStep] = useState(0);
  const stepRef = useRef<HTMLFormElement>(null);
  // the steps the user tried to move on from, with the verdict of the drug
  // then: their errors show at the fields, and in the rail while not fixed.
  // Another verdict asks for other fields, shown again only on the next try.
  const [attempted, setAttempted] = useState<
    ReadonlyMap<number, EvaluationDecision | null>
  >(new Map());
  // bumped to bring the first error of the step into sight
  const [revealTick, setRevealTick] = useState(0);
  const revealRef = useRef(false);

  // every review starts at the first drug, with no error shown
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setStep(0);
      setAttempted(new Map());
    }
  }

  const reveal = (steps: [number, EvaluationDecision | null][]) => {
    setAttempted((previous) => new Map([...previous, ...steps]));
    revealRef.current = true;
    setRevealTick((tick) => tick + 1);
  };

  // each step opens at its top, or at its first error when the user tried
  // to move on: in the middle of the screen, the field focused
  useEffect(() => {
    if (!revealRef.current) {
      stepRef.current?.scrollTo({ top: 0 });
      return;
    }

    revealRef.current = false;
    // a message under a field, or the period that ends before it starts
    const error = stepRef.current?.querySelector<HTMLElement>(
      ".review-field-error, .drug-period.error",
    );
    if (!error) return;
    error.scrollIntoView({ block: "center", behavior: "smooth" });
    // the field marked, else the first one beside the message
    const container = error.parentElement;
    const field =
      container?.querySelector<HTMLElement>(
        ".ant-select-status-error input, .ant-picker-status-error input, textarea.ant-input-status-error",
      ) ??
      container?.querySelector<HTMLElement>(
        "input:not([type=hidden]), textarea",
      );
    field?.focus({ preventScroll: true });
  }, [step, revealTick]);

  // the reasons a non-conformity can be given, the exam trigger rules and
  // the types of a note
  useEffect(() => {
    if (open) {
      dispatch(fetchInterventionReasons());
      // the rules may have changed since the last review, and the results
      dispatch(
        fetchExamTriggers({ admissionNumber: followUp.admissionNumber }),
      );
      if (hasMultiClinicalNotes) dispatch(fetchClinicalNoteTypes());
    }
  }, [open, hasMultiClinicalNotes, followUp.admissionNumber, dispatch]);

  // a note is written on the prescription-day of the record, with a type,
  // only where the schema has the multiple clinical notes
  let noteUnavailable: ClinicalNoteUnavailable | null = null;
  if (!followUp.idPrescription) {
    noteUnavailable = "noPrescription";
  } else if (!hasMultiClinicalNotes) {
    noteUnavailable = "noFeature";
  } else if (clinicalNoteTypes.status === "failed") {
    noteUnavailable = "error";
  } else if (clinicalNoteTypes.status !== "succeeded") {
    noteUnavailable = "loading";
  }

  // open reasons that make the evaluation on record of a drug no longer hold
  const invalidatedEvaluations = useMemo(
    () => getInvalidatedEvaluations(followUp),
    [followUp],
  );

  // what the variables of the note are read from
  const noteContext = {
    timeline,
    cultures:
      cultures.status === "succeeded"
        ? (cultures.data?.cultures ?? null)
        : null,
    reasons,
    invalidatedEvaluations,
    userName: account?.userName || null,
    signature: account?.signature || null,
  };

  // the timeline of each drug and the follow-up of its courses
  const drugTimelines = useMemo(() => {
    const byDrug: Record<
      number,
      { courses: ICourse[]; followUps: Record<string, IFollowUpCourse> }
    > = {};
    courses.forEach((course) => {
      byDrug[course.idDrug] ??= { courses: [], followUps: {} };
      byDrug[course.idDrug].courses.push(course);
    });
    (followUp.courses ?? []).forEach((course) => {
      if (byDrug[course.idDrug]) {
        byDrug[course.idDrug].followUps[
          courseKey(course.idDrug, course.start)
        ] = course;
      }
    });

    return byDrug;
  }, [courses, followUp]);

  // a key the backend leaves out is on, as before the setting existed
  const triggerDefaults = useMemo(
    () => ({ ...ALL_TRIGGERS_ON, ...timeline.triggerDefaults }),
    [timeline.triggerDefaults],
  );
  const initialValues = useMemo(
    () => getInitialValues(followUp, courses, drugNames, triggerDefaults),
    [followUp, courses, drugNames, triggerDefaults],
  );
  const evaluationSchema = useMemo(
    () => getEvaluationSchema(t, reasons),
    [t, reasons],
  );
  const validationSchema = useMemo(
    () => getValidationSchema(t, evaluationSchema),
    [t, evaluationSchema],
  );

  const onClose = () => {
    dispatch(setReviewOpen(false));
  };

  const onSave = (values: IReviewFields) => {
    dispatch(
      saveReview(
        toReviewPayload(
          values,
          followUp.admissionNumber,
          reasons,
          !noteUnavailable,
          examTriggerRules,
        ),
      ),
    ).then((response: any) => {
      if (response.error) {
        notification.error({ message: getErrorMessage(response, t) });
      } else {
        trackInfectionControlAction(TrackedInfectionControlAction.SAVE_REVIEW, {
          drugs: values.evaluations.length,
        });
        notification.success({
          message: t("infectionControl.review.success"),
        });
      }
    });
  };

  return (
    <Formik
      // a fresh form each time the modal opens
      key={open ? "open" : "closed"}
      initialValues={initialValues}
      validationSchema={validationSchema}
      onSubmit={onSave}
      validateOnChange={false}
      validateOnBlur={false}
    >
      {({ values, submitForm, validateForm }) => {
        const drugCount = values.evaluations.length;
        const patientStep = drugCount;
        // the clinical note closes the review
        const lastStep = patientStep + 1;
        const isPatientStep = step === patientStep;
        const isNoteStep = step === lastStep;

        // what keeps each drug from being done, checked as it is filled
        const drugErrors = values.evaluations.map((evaluation) =>
          validateDrug(evaluationSchema, evaluation),
        );
        const allDrugsDone = drugErrors.every((drugError) => !drugError);
        // a try at a step, with the verdict of its drug
        const attempt = (
          index: number,
        ): [number, EvaluationDecision | null] => [
          index,
          index < drugCount ? getDecision(values.evaluations[index]) : null,
        ];
        // whether the errors of a step show: tried, with the same verdict
        const showErrors = (index: number) => {
          const [, decision] = attempt(index);
          return attempted.has(index) && attempted.get(index) === decision;
        };
        // what keeps the note from being saved; nothing when none can be
        // written, and the review is saved without it
        const noteError = noteUnavailable
          ? null
          : validateClinicalNote(
              values.clinicalNote,
              clinicalNoteTypes.list.length > 0,
            );

        // what is chosen for each drug, as a tag
        const drugStatus = values.evaluations.map((evaluation) => {
          const decision = getDecision(evaluation);
          if (decision === "skip") {
            const outcome = getSkipOutcome(evaluation, invalidatedEvaluations);
            return {
              label: t(`infectionControl.review.skip.${outcome}.tag`),
              color: outcome === "keepInvalid" ? "orange" : "default",
            };
          }
          if (decision == null) {
            return {
              label: t("infectionControl.review.toEvaluate"),
              color: "orange",
            };
          }

          return decision === "conforming"
            ? {
                label: t("infectionControl.evaluation.conforming"),
                color: "green",
              }
            : {
                label: t("infectionControl.evaluation.nonConforming"),
                color: "red",
              };
        });

        const railDrugs = values.evaluations.map((evaluation, index) => {
          const course = findEvaluatedCourse(
            drugTimelines[evaluation.idDrug]?.courses,
            evaluation,
          );

          return {
            key: evaluation.idDrug,
            title: evaluation.drug,
            day:
              course &&
              (course.plannedDays != null
                ? t("infectionControl.timeline.dayPlanned", {
                    count: course.days,
                    planned: course.plannedDays,
                  })
                : t("infectionControl.timeline.day", { count: course.days })),
            status: drugStatus[index],
            done: index !== step && !drugErrors[index],
            error: showErrors(index) && !!drugErrors[index],
          };
        });
        const noteInvalid = showErrors(lastStep) && !!noteError;

        let noteStatus: { label: string; color?: string };
        if (noteUnavailable && noteUnavailable !== "loading") {
          noteStatus = { label: t("infectionControl.clinicalNote.tag.none") };
        } else if (!values.clinicalNote.create) {
          noteStatus = { label: t("infectionControl.clinicalNote.tag.skip") };
        } else {
          noteStatus = {
            label: t("infectionControl.clinicalNote.tag.create"),
            color: "blue",
          };
        }

        const save = () => {
          validateForm().then((formErrors) => {
            // the date is chosen on the patient step: back there to fix it
            if (formErrors.nextReviewDate) {
              setStep(patientStep);
            } else if (!formErrors.evaluations) {
              submitForm();
            }
          });
        };

        // why the step cannot move on yet
        let hint: { text: string; error: boolean } | null = null;
        if (isNoteStep && !canSave) {
          hint = {
            text: t("infectionControl.review.hintNoPermission"),
            error: false,
          };
        } else if (isPatientStep || isNoteStep) {
          if (!allDrugsDone) {
            hint = {
              text: t("infectionControl.review.hintAllDrugs"),
              error: isNoteStep,
            };
          } else if (isNoteStep && noteError) {
            hint = {
              text: t(
                noteError === "text"
                  ? "infectionControl.clinicalNote.hintText"
                  : "infectionControl.clinicalNote.hintType",
              ),
              error: true,
            };
          }
        } else {
          const stepErrors = drugErrors[step];
          if (stepErrors?.conforming) {
            hint = {
              text: t("infectionControl.review.hintDecision"),
              error: false,
            };
          } else if (stepErrors?.treatmentType) {
            hint = {
              text: t("infectionControl.review.hintTreatmentType"),
              error: true,
            };
          } else if (stepErrors?.infectionFoci) {
            hint = {
              text: t("infectionControl.review.hintInfectionFocus"),
              error: true,
            };
          } else if (stepErrors?.interventionReasons) {
            hint = {
              text: t(
                values.evaluations[step]?.conforming
                  ? "infectionControl.review.hintInterventionReasons"
                  : "infectionControl.review.hintReasons",
              ),
              error: true,
            };
          } else if (stepErrors?.substituteDrug) {
            hint = {
              text: t("infectionControl.review.hintSubstitute"),
              error: true,
            };
          } else if (stepErrors?.notes) {
            hint = {
              text: t("infectionControl.review.hintJustification"),
              error: true,
            };
          } else if (stepErrors) {
            hint = {
              text: t("infectionControl.review.hintValidity"),
              error: true,
            };
          }
        }
        const hintError = !!hint?.error && showErrors(step);

        // what the user cannot fix in the review keeps the button off; what
        // is missing is shown at the fields when it is clicked
        const blocked =
          isNoteStep && (!canSave || noteUnavailable === "loading");
        const moveOn = () => {
          if (blocked) return;

          if (isNoteStep && !allDrugsDone) {
            // back to the first drug left unfinished, every one of them
            // marked in the rail
            const unfinished = drugErrors.flatMap((drugError, index) =>
              drugError ? [index] : [],
            );
            reveal([
              ...unfinished.map((index) => attempt(index)),
              ...(noteError ? [attempt(lastStep)] : []),
            ]);
            setStep(unfinished[0]);
            return;
          }
          if (isNoteStep ? noteError : !isPatientStep && drugErrors[step]) {
            reveal([attempt(step)]);
            return;
          }

          if (isNoteStep) save();
          else setStep(step + 1);
        };

        return (
          <DefaultModal
            open={open}
            width={1120}
            centered
            destroyOnHidden
            onCancel={onClose}
            footer={null}
            maskClosable={false}
            styles={{ container: { padding: 0, overflow: "hidden" } }}
          >
            <ReviewBody data-kb="infectionControl.review">
              <header className="review-header">
                <h2 className="review-title">
                  {t("infectionControl.review.title")}
                </h2>
                <KnowledgeBaseIcon
                  anchor="infectionControl.review.articles"
                  label="Registrar revisão"
                />
              </header>

              <div className="review-layout">
                <ReviewRail
                  drugs={railDrugs}
                  step={step}
                  noteStatus={noteStatus}
                  noteInvalid={noteInvalid}
                  onSelect={setStep}
                />

                <Form
                  ref={stepRef}
                  className="review-step"
                  onSubmit={(event: React.FormEvent) => {
                    // Enter moves on, the save is only on the last step
                    event.preventDefault();
                    moveOn();
                  }}
                >
                  {isNoteStep && (
                    <ClinicalNoteStep
                      unavailable={noteUnavailable}
                      types={clinicalNoteTypes.list}
                      context={noteContext}
                      error={noteInvalid ? noteError : null}
                    />
                  )}
                  {isPatientStep && <ReviewSummaryStep />}
                  {step < patientStep && (
                    <DrugEvaluationStep
                      key={values.evaluations[step].idDrug}
                      index={step}
                      timeline={drugTimelines[values.evaluations[step].idDrug]}
                      invalidatedEvaluations={invalidatedEvaluations}
                      drugErrors={drugErrors[step]}
                      showErrors={showErrors(step)}
                      dischargeDate={dischargeDate}
                      now={now}
                      canEditExamTriggers={canSave}
                    />
                  )}
                  {/* lets Enter submit with more than one field (a field
                      alone submits by itself); the reasons select keeps its
                      Enter to pick an option */}
                  <button type="submit" hidden />
                </Form>
              </div>

              <footer className="review-footer">
                <div className="review-footer-status">
                  <span className="review-footer-step">
                    {t("infectionControl.review.stepOf", {
                      step: step + 1,
                      total: lastStep + 1,
                    })}
                  </span>
                </div>
                <div className="review-footer-actions">
                  {/* beside the button it keeps from moving on */}
                  {hint && (
                    <span
                      // red once the user tried to move on
                      className={`review-footer-hint ${hintError ? "error" : ""}`}
                      data-testid="review-hint"
                    >
                      {hintError ? (
                        <ExclamationCircleOutlined aria-hidden="true" />
                      ) : (
                        <InfoCircleOutlined aria-hidden="true" />
                      )}
                      <span>{hint.text}</span>
                    </span>
                  )}
                  <Button type="text" onClick={onClose} disabled={isSaving}>
                    {t("actions.cancel")}
                  </Button>
                  {step > 0 && (
                    <Button
                      icon={<LeftOutlined />}
                      onClick={() => setStep(step - 1)}
                      disabled={isSaving}
                    >
                      {t("actions.back")}
                    </Button>
                  )}
                  <Button
                    type="primary"
                    onClick={moveOn}
                    disabled={blocked}
                    loading={isNoteStep && isSaving}
                  >
                    {t(
                      isNoteStep
                        ? "infectionControl.review.save"
                        : isPatientStep
                          ? "infectionControl.clinicalNote.next"
                          : step === patientStep - 1
                            ? "infectionControl.review.nextPatient"
                            : "infectionControl.review.nextDrug",
                    )}
                  </Button>
                </div>
              </footer>
            </ReviewBody>
          </DefaultModal>
        );
      }}
    </Formik>
  );
}
