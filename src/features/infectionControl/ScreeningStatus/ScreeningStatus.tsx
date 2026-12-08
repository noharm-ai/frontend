import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Spin } from "antd";
import { ExportOutlined, WarningOutlined } from "@ant-design/icons";
import dayjs from "dayjs";

import { useAppDispatch, useAppSelector } from "src/store";
import DefaultModal from "components/Modal";
import Tag from "components/Tag";
import Tooltip from "components/Tooltip";
import CustomIcon from "components/Icon";
import { IconBacteria } from "components/Icon/svgs/IconBacteria";
import PermissionService from "services/PermissionService";
import Permission from "models/Permission";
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
import { StatusButton, SummaryBody } from "./ScreeningStatus.style";

interface ScreeningStatusProps {
  admissionNumber: number;
}

/**
 * Where the patient stands in the infection control, on the screening: a
 * chip with the status that opens the last review, the reasons that keep the
 * patient pending and the way to the infection control page. Render it only
 * in a schema with INFECTION_CONTROL
 */
export function ScreeningStatus({ admissionNumber }: ScreeningStatusProps) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [open, setOpen] = useState(false);
  const { status, data } = useAppSelector(
    (state) => state.infectionControlScreeningStatus,
  );

  const load = () => {
    dispatch(fetchScreeningSummary({ admissionNumber }));
  };

  useEffect(() => {
    if (admissionNumber) {
      load();
    }
  }, [admissionNumber]); // eslint-disable-line react-hooks/exhaustive-deps

  if (status === "idle" || !data?.enabled) {
    if (status === "loading") {
      return (
        <StatusButton as="span" data-testid="infection-control-status">
          <Tag>
            <Spin size="small" />
          </Tag>
        </StatusButton>
      );
    }

    if (status === "failed") {
      // the screening goes on without it; a click tries again
      return (
        <Tooltip title={t("infectionControl.screeningStatus.loadError")}>
          <StatusButton
            type="button"
            data-testid="infection-control-status"
            onClick={load}
          >
            <Tag icon={<WarningOutlined />}>
              {t("infectionControl.screeningStatus.short")}
            </Tag>
          </StatusButton>
        </Tooltip>
      );
    }

    return null;
  }

  return (
    <>
      <Tooltip
        title={t("infectionControl.screeningStatus.hint", {
          status:
            data.status != null
              ? t(`infectionControl.followUp.status.${data.status}`)
              : t("infectionControl.followUp.notFollowed"),
        })}
      >
        <StatusButton
          type="button"
          className="gtm-bt-infection-control-status"
          data-testid="infection-control-status"
          data-kb="prescription.infectionControlStatus"
          onClick={() => {
            trackPrescriptionAction(
              TrackedPrescriptionAction.OPEN_INFECTION_CONTROL_STATUS,
            );
            setOpen(true);
          }}
        >
          <InfectionControlStatusTag
            status={data.followed ? data.status : null}
            icon={<CustomIcon component={IconBacteria} />}
          />
        </StatusButton>
      </Tooltip>

      <DefaultModal
        open={open}
        width={640}
        centered
        destroyOnHidden
        onCancel={() => setOpen(false)}
        footer={null}
      >
        <SummaryContent
          summary={data}
          onClose={() => setOpen(false)}
          admissionNumber={admissionNumber}
        />
      </DefaultModal>
    </>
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
