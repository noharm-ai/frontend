import { useTranslation } from "react-i18next";
import { Button, Spin, Tag } from "antd";
import {
  CheckCircleOutlined,
  CheckOutlined,
  CloseOutlined,
  ExportOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";

import CustomIcon from "components/Icon";
import { IconBacteria } from "components/Icon/svgs/IconBacteria";
import PermissionService from "services/PermissionService";
import Permission from "models/Permission";
import { InfectionControlStatusEnum } from "models/InfectionControlEnum";
import { formatDate, formatDateTime } from "utils/date";

import { IAntimicrobialEvaluation } from "../InfectionControlSlice";
import { openInfectionControlPage } from "../openInfectionControlPage";
import {
  describeIndication,
  describePending,
  describeReasons,
  describeSubstitute,
} from "../followUp";
import { ExamResultMatches } from "../ExamResultMatches/ExamResultMatches";
import { EvaluationExamTriggers } from "../EvaluationExamTriggers/EvaluationExamTriggers";
import {
  IScreeningSummary,
  IScreeningSummaryReview,
} from "../ScreeningStatus/ScreeningStatusSlice";
import { SummaryBody } from "./ScreeningSummary.style";

// the tone of the status header
const STATUS_TONES: Record<number, string> = {
  [InfectionControlStatusEnum.PENDING]: "pending",
  [InfectionControlStatusEnum.REVISED]: "revised",
  [InfectionControlStatusEnum.CLOSED]: "closed",
};

interface ScreeningSummaryProps {
  summary: IScreeningSummary;
  admissionNumber: number;
  onClose: () => void;
}

/**
 * The details of the CCIH button of the screening: where the patient stands
 * and when the next review is due, then what keeps the patient pending, then
 * the last review with the antimicrobials it evaluated
 */
export function ScreeningSummary({
  summary,
  admissionNumber,
  onClose,
}: ScreeningSummaryProps) {
  const { t } = useTranslation();
  const drugNames = summary.drugNames ?? {};
  const pendings = summary.pendings ?? [];
  const followed = !!summary.followed;
  const status = followed ? (summary.status ?? null) : null;
  const nextReviewOverdue =
    !!summary.nextReviewDate && dayjs(summary.nextReviewDate).isBefore(dayjs());

  return (
    <SummaryBody
      data-kb="prescription.infectionControlSummary"
      data-testid="infection-control-summary"
    >
      <header
        className={`summary-hero tone-${status != null ? STATUS_TONES[status] : "none"}`}
      >
        <div className="hero-icon">
          <CustomIcon component={IconBacteria} />
        </div>
        <div className="hero-main">
          <h2 className="hero-title">
            {t("infectionControl.screeningStatus.title")}
          </h2>
          <div
            className="hero-status"
            data-testid="infection-control-summary-status"
          >
            {status != null
              ? t(`infectionControl.followUp.status.${status}`)
              : t("infectionControl.followUp.notFollowed")}
          </div>
          {followed && summary.statusDate && (
            <div className="hero-since">
              {t("infectionControl.followUp.sinceAt", {
                date: formatDate(summary.statusDate),
                time: formatDate(summary.statusDate, "HH:mm"),
              })}
            </div>
          )}
        </div>
        {followed && (
          <div
            className={`hero-next ${nextReviewOverdue ? "overdue" : ""}`}
            data-testid="infection-control-summary-next-review"
          >
            <div className="hero-label">
              {t("infectionControl.followUp.nextReview")}
            </div>
            <div className="hero-next-date">
              {summary.nextReviewDate
                ? formatDate(summary.nextReviewDate)
                : t("infectionControl.followUp.noNextReview")}
            </div>
            {nextReviewOverdue && (
              <Tag color="red" className="hero-overdue">
                {t("infectionControl.followUp.overdue")}
              </Tag>
            )}
          </div>
        )}
      </header>

      {followed ? (
        <div className="summary-sections">
          <section
            className="summary-section"
            data-testid="infection-control-summary-pendings"
          >
            <h3 className="section-title">
              {t("infectionControl.followUp.pendings")}
              {pendings.length > 0 && (
                <span className="section-count">{pendings.length}</span>
              )}
            </h3>
            {pendings.length === 0 ? (
              <div className="section-empty ok">
                <CheckCircleOutlined />
                {t("infectionControl.followUp.noPendings")}
              </div>
            ) : (
              <ul className="pending-list">
                {pendings.map((pending) => (
                  <li key={pending.id} className="pending-item">
                    <span className="badge badge-warning" aria-hidden>
                      <WarningOutlined />
                    </span>
                    <div className="item-body">
                      <div className="pending-text">
                        {describePending(pending, drugNames, t)}
                      </div>
                      <ExamResultMatches matches={pending.details?.matches} />
                      <div className="pending-date">
                        {formatDate(pending.createdAt, "DD/MM/YYYY · HH:mm")}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="summary-section">
            <h3 className="section-title">
              {t("infectionControl.followUp.lastReview")}
            </h3>
            {summary.lastReview ? (
              <LastReview review={summary.lastReview} drugNames={drugNames} />
            ) : (
              <div className="section-empty">
                {t("infectionControl.followUp.neverReviewed")}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="summary-hint">
          {t("infectionControl.followUp.notFollowedHint")}
        </div>
      )}

      <footer className="summary-footer">
        <Button onClick={onClose}>
          {t("infectionControl.screeningStatus.close")}
        </Button>
        {PermissionService().has(Permission.READ_INFECTION_CONTROL) && (
          <Button
            type="primary"
            icon={<ExportOutlined />}
            data-testid="infection-control-summary-open-page"
            onClick={() => openInfectionControlPage(admissionNumber)}
          >
            {t("infectionControl.screeningStatus.openPage")}
          </Button>
        )}
      </footer>
    </SummaryBody>
  );
}

// the reviewer's initials, for the avatar
const initials = (name: string | null) => {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";

  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";

  return `${first}${last}`.toUpperCase();
};

interface LastReviewProps {
  review: IScreeningSummaryReview;
  drugNames: Record<number, string>;
}

// who reviewed and when, the notes, and the antimicrobials it evaluated
function LastReview({ review, drugNames }: LastReviewProps) {
  const { t } = useTranslation();

  return (
    <div className="review" data-testid="infection-control-summary-review">
      <div className="review-meta">
        <span className="review-avatar" aria-hidden>
          {initials(review.createdBy)}
        </span>
        <div>
          <div className="review-author">{review.createdBy ?? "—"}</div>
          <div className="review-date">{formatDateTime(review.createdAt)}</div>
        </div>
      </div>

      {review.notes && (
        <blockquote className="review-notes">{review.notes}</blockquote>
      )}

      {review.evaluations.length > 0 && (
        <>
          <div className="evaluations-title">
            {t("infectionControl.screeningStatus.evaluations")}
          </div>
          <ul className="evaluation-list">
            {review.evaluations.map((evaluation) => (
              <EvaluationCard
                key={evaluation.id}
                evaluation={evaluation}
                drugName={
                  drugNames[evaluation.idDrug] ?? `${evaluation.idDrug}`
                }
              />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

interface EvaluationCardProps {
  evaluation: IAntimicrobialEvaluation;
  drugName: string;
}

// a drug the review evaluated: the verdict, until when, why, and what follows
function EvaluationCard({ evaluation, drugName }: EvaluationCardProps) {
  const { t } = useTranslation();
  const indication = describeIndication(evaluation, t);
  const reasons = describeReasons(evaluation);
  const substitute = describeSubstitute(evaluation);
  const interventions = evaluation.interventions ?? [];

  return (
    <li
      className={`evaluation ${evaluation.conforming ? "conforming" : "non-conforming"}`}
    >
      <span
        className={`badge ${evaluation.conforming ? "badge-success" : "badge-danger"}`}
        aria-hidden
      >
        {evaluation.conforming ? <CheckOutlined /> : <CloseOutlined />}
      </span>
      <div className="item-body">
        <div className="evaluation-head">
          <span className="evaluation-drug">{drugName}</span>
          <Tag color={evaluation.conforming ? "green" : "red"}>
            {t(
              evaluation.conforming
                ? "infectionControl.evaluation.conforming"
                : "infectionControl.evaluation.nonConforming",
            )}
          </Tag>
        </div>
        <div className="evaluation-meta">
          {[
            t("infectionControl.screeningStatus.validUntil", {
              date: formatDate(evaluation.validUntil),
            }),
            indication,
          ]
            .filter(Boolean)
            .join(" · ")}
        </div>
        {reasons && (
          <div className="evaluation-detail">
            {t("infectionControl.evaluation.reasons", { reasons })}
          </div>
        )}
        {substitute && (
          <div className="evaluation-detail">
            {t("infectionControl.evaluation.substitute", { drug: substitute })}
          </div>
        )}
        <EvaluationExamTriggers
          evaluation={evaluation}
          className="evaluation-detail"
        />
        {interventions.length > 0 && (
          <div className="evaluation-interventions">
            {interventions.map((intervention) => (
              <Tag key={intervention.id}>
                {t("infectionControl.evaluation.intervention", {
                  status: t(`interventionStatus.${intervention.status}`),
                })}
              </Tag>
            ))}
          </div>
        )}
        {evaluation.notes && (
          <div className="evaluation-notes">{evaluation.notes}</div>
        )}
      </div>
    </li>
  );
}

interface ScreeningSummaryPendingProps {
  failed: boolean;
  // the schema doesn't have INFECTION_CONTROL: there are no details to show
  disabled?: boolean;
  onRetry: () => void;
  onClose: () => void;
}

/**
 * The details window while they load, when they could not be loaded, or when
 * the infection control is off
 */
export function ScreeningSummaryPending({
  failed,
  disabled = false,
  onRetry,
  onClose,
}: ScreeningSummaryPendingProps) {
  const { t } = useTranslation();

  return (
    <SummaryBody
      data-kb="prescription.infectionControlSummary"
      data-testid="infection-control-summary-pending"
    >
      <header className="summary-hero tone-none">
        <div className="hero-icon">
          <CustomIcon component={IconBacteria} />
        </div>
        <div className="hero-main">
          <h2 className="hero-title">
            {t("infectionControl.screeningStatus.title")}
          </h2>
        </div>
      </header>

      {disabled ? (
        <div
          className="summary-hint"
          data-testid="infection-control-summary-disabled"
        >
          {t("infectionControl.screeningStatus.disabled")}
        </div>
      ) : failed ? (
        <div
          className="summary-error"
          data-testid="infection-control-summary-error"
        >
          <WarningOutlined />
          <span>{t("infectionControl.screeningStatus.loadError")}</span>
        </div>
      ) : (
        <div className="summary-loading">
          <Spin />
        </div>
      )}

      <footer className="summary-footer">
        <Button onClick={onClose}>
          {t("infectionControl.screeningStatus.close")}
        </Button>
        {failed && (
          <Button
            type="primary"
            data-testid="infection-control-summary-retry"
            onClick={onRetry}
          >
            {t("infectionControl.screeningStatus.retry")}
          </Button>
        )}
      </footer>
    </SummaryBody>
  );
}
