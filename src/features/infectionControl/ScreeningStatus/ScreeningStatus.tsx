import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Spin } from "antd";
import { ExportOutlined, WarningOutlined } from "@ant-design/icons";
import dayjs from "dayjs";

import { useAppDispatch, useAppSelector } from "src/store";
import DefaultModal from "components/Modal";
import HeaderButton from "components/Button";
import Tooltip from "components/Tooltip";
import PermissionService from "services/PermissionService";
import Permission from "models/Permission";
import { InfectionControlStatusEnum } from "models/InfectionControlEnum";
import { formatDate } from "utils/date";
import {
  trackPrescriptionAction,
  TrackedPrescriptionAction,
} from "src/utils/tracker";

import { IFollowUp } from "../InfectionControlSlice";
import { openInfectionControlPage } from "../openInfectionControlPage";
import { describePending } from "../followUp";
import { InfectionControlStatusTag } from "../InfectionControlStatusTag/InfectionControlStatusTag";
import { ReviewHistory } from "../ReviewHistory/ReviewHistory";
import { ExamResultMatches } from "../ExamResultMatches/ExamResultMatches";
import { PendingsBody } from "../FollowUpStatus/FollowUpStatus.style";
import {
  fetchScreeningSummary,
  IScreeningSummary,
} from "./ScreeningStatusSlice";
import { StatusDot, StatusWrapper, SummaryBody } from "./ScreeningStatus.style";

interface ScreeningStatusProps {
  admissionNumber: number;
  // where the admission stands, as the prescription brought it
  // (infectionControlStatus): InfectionControlStatusEnum, null when not
  // followed
  status: number | null;
}

// the dot color of each status (antd orange-6, green-6 and a grey); a patient
// not followed gets an empty ring
const DOT_COLORS: Record<number, string> = {
  [InfectionControlStatusEnum.PENDING]: "#fa8c16",
  [InfectionControlStatusEnum.REVISED]: "#52c41a",
  [InfectionControlStatusEnum.CLOSED]: "#8c8c8c",
};

/**
 * Where the patient stands in the infection control, in the screening header:
 * the CCIH button, with a dot in the color of the status the prescription
 * brought. A click loads and opens the details: the last review, the reasons
 * that keep the patient pending and the way to the infection control page.
 * Render it only in a schema with INFECTION_CONTROL
 */
export function ScreeningStatus({
  admissionNumber,
  status: prescriptionStatus,
}: ScreeningStatusProps) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [open, setOpen] = useState(false);
  const summaryState = useAppSelector(
    (state) => state.infectionControlScreeningStatus,
  );

  const load = () => {
    dispatch(fetchScreeningSummary({ admissionNumber }));
  };

  // the details of this admission, once loaded: fresher than the prescription
  const summary =
    summaryState.admissionNumber === admissionNumber &&
    summaryState.status === "succeeded"
      ? summaryState.data
      : null;
  const currentStatus = summary?.enabled
    ? summary.followed
      ? (summary.status ?? null)
      : null
    : prescriptionStatus;
  const label = t("infectionControl.screeningStatus.button");
  const statusLabel =
    currentStatus != null
      ? t(`infectionControl.followUp.status.${currentStatus}`)
      : t("infectionControl.followUp.notFollowed");
  const dotColor = currentStatus != null ? DOT_COLORS[currentStatus] : null;

  return (
    <>
      <Tooltip
        title={t("infectionControl.screeningStatus.hint", {
          status: statusLabel,
        })}
      >
        <StatusWrapper>
          <HeaderButton
            type="primary"
            ghost
            className="gtm-bt-infection-control-status"
            data-testid="infection-control-status"
            data-status={currentStatus ?? "not-followed"}
            data-kb="prescription.infectionControlStatus"
            aria-label={`${label}: ${statusLabel}`}
            onClick={() => {
              trackPrescriptionAction(
                TrackedPrescriptionAction.OPEN_INFECTION_CONTROL_STATUS,
              );
              // the details are read when asked for, fresh on every open
              load();
              setOpen(true);
            }}
            icon={
              <StatusDot
                $color={dotColor}
                data-testid="infection-control-status-dot"
              />
            }
          >
            {label}
          </HeaderButton>
        </StatusWrapper>
      </Tooltip>

      <DefaultModal
        open={open}
        width={640}
        centered
        destroyOnHidden
        onCancel={() => setOpen(false)}
        footer={null}
      >
        {summary ? (
          <SummaryContent
            summary={summary}
            onClose={() => setOpen(false)}
            admissionNumber={admissionNumber}
          />
        ) : (
          <SummaryPending
            failed={
              summaryState.admissionNumber === admissionNumber &&
              summaryState.status === "failed"
            }
            onRetry={load}
            onClose={() => setOpen(false)}
          />
        )}
      </DefaultModal>
    </>
  );
}

interface SummaryPendingProps {
  failed: boolean;
  onRetry: () => void;
  onClose: () => void;
}

// the details window while they load, or when they could not be loaded
function SummaryPending({ failed, onRetry, onClose }: SummaryPendingProps) {
  const { t } = useTranslation();

  return (
    <SummaryBody
      data-kb="prescription.infectionControlSummary"
      data-testid="infection-control-summary-pending"
    >
      <div className="summary-header">
        <h2 className="modal-title">
          {t("infectionControl.screeningStatus.title")}
        </h2>
      </div>

      {failed ? (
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

      <div className="summary-footer">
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
      </div>
    </SummaryBody>
  );
}

interface SummaryContentProps {
  summary: IScreeningSummary;
  admissionNumber: number;
  onClose: () => void;
}

function SummaryContent({
  summary,
  admissionNumber,
  onClose,
}: SummaryContentProps) {
  const { t } = useTranslation();
  const drugNames = summary.drugNames ?? {};
  const pendings = summary.pendings ?? [];
  const review = summary.lastReview;
  const nextReviewOverdue =
    !!summary.nextReviewDate && dayjs(summary.nextReviewDate).isBefore(dayjs());

  // the review history of the page, given only the last review
  const lastReviewFollowUp: IFollowUp | null = review
    ? {
        enabled: true,
        admissionNumber,
        reviews: [review],
        courses: [
          {
            idDrug: 0,
            start: "",
            ongoing: false,
            evaluation: null,
            history: review.evaluations,
          },
        ],
      }
    : null;

  return (
    <SummaryBody
      data-kb="prescription.infectionControlSummary"
      data-testid="infection-control-summary"
    >
      <div className="summary-header">
        <h2 className="modal-title">
          {t("infectionControl.screeningStatus.title")}
        </h2>
        <InfectionControlStatusTag
          status={summary.followed ? summary.status : null}
        />
        {summary.followed && summary.statusDate && (
          <span className="summary-since">
            {t("infectionControl.followUp.sinceAt", {
              date: formatDate(summary.statusDate),
              time: formatDate(summary.statusDate, "HH:mm"),
            })}
          </span>
        )}
      </div>

      {summary.followed ? (
        <div className="summary-sections">
          <div className="summary-section">
            <div className="summary-label">
              {t("infectionControl.followUp.lastReview")}
            </div>
            {lastReviewFollowUp ? (
              <ReviewHistory
                followUp={lastReviewFollowUp}
                drugNames={drugNames}
              />
            ) : (
              <div>{t("infectionControl.followUp.neverReviewed")}</div>
            )}
          </div>

          <div className="summary-section">
            <div className="summary-label">
              {t("infectionControl.followUp.nextReview")}
            </div>
            <div className={nextReviewOverdue ? "summary-overdue" : ""}>
              {summary.nextReviewDate
                ? formatDate(summary.nextReviewDate)
                : t("infectionControl.followUp.noNextReview")}
              {nextReviewOverdue &&
                ` (${t("infectionControl.followUp.overdue")})`}
            </div>
          </div>

          <div
            className="summary-section"
            data-testid="infection-control-summary-pendings"
          >
            <div className="summary-label">
              {t("infectionControl.followUp.pendings")}
            </div>
            {pendings.length === 0 ? (
              <div>{t("infectionControl.followUp.noPendings")}</div>
            ) : (
              <PendingsBody>
                <ul>
                  {pendings.map((pending) => (
                    <li key={pending.id}>
                      <WarningOutlined className="pending-icon" />
                      <div>
                        <div>{describePending(pending, drugNames, t)}</div>
                        <ExamResultMatches matches={pending.details?.matches} />
                        <div className="pending-date">
                          {formatDate(pending.createdAt, "DD/MM/YYYY · HH:mm")}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </PendingsBody>
            )}
          </div>
        </div>
      ) : (
        <div className="summary-hint">
          {t("infectionControl.followUp.notFollowedHint")}
        </div>
      )}

      <div className="summary-footer">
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
      </div>
    </SummaryBody>
  );
}
