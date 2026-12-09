import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useAppDispatch, useAppSelector } from "src/store";
import DefaultModal from "components/Modal";
import HeaderButton from "components/Button";
import Tooltip from "components/Tooltip";
import { InfectionControlStatusEnum } from "models/InfectionControlEnum";
import {
  trackPrescriptionAction,
  TrackedPrescriptionAction,
} from "src/utils/tracker";

import {
  ScreeningSummary,
  ScreeningSummaryPending,
} from "../ScreeningSummary/ScreeningSummary";
import {
  fetchScreeningSummary,
  resetScreeningSummary,
} from "./ScreeningStatusSlice";
import { StatusDot, StatusWrapper } from "./ScreeningStatus.style";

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
  const [open, setOpenState] = useState(false);
  // whether the window is open, for the effect below (set with the state)
  const openRef = useRef(false);
  const setOpen = (value: boolean) => {
    openRef.current = value;
    setOpenState(value);
  };
  const summaryState = useAppSelector(
    (state) => state.infectionControlScreeningStatus,
  );

  const load = () => {
    dispatch(fetchScreeningSummary({ admissionNumber }));
  };

  // the details override the prescription only for the opening that read
  // them: a screening (or a reload of its prescription) starts from the status
  // it brought, and leaving forgets them. The window, if open, reads again
  useEffect(() => {
    dispatch(resetScreeningSummary());
    if (openRef.current) {
      dispatch(fetchScreeningSummary({ admissionNumber }));
    }

    return () => {
      dispatch(resetScreeningSummary());
    };
  }, [dispatch, admissionNumber, prescriptionStatus]);

  // the details of this admission, the last ones read (kept while a reload
  // runs): fresher than the prescription. Without INFECTION_CONTROL (turned
  // off since the screening opened) they say nothing, and the prescription's
  // status stands
  const ownState = summaryState.admissionNumber === admissionNumber;
  const summary =
    ownState && summaryState.data?.enabled ? summaryState.data : null;
  const loading = ownState && summaryState.status === "loading";
  const failed = ownState && summaryState.status === "failed";
  const disabled =
    ownState &&
    summaryState.status === "succeeded" &&
    summaryState.data?.enabled === false;
  const currentStatus = summary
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
        width={720}
        centered
        // the window closes from its footer (or Esc): the status header takes
        // the whole width
        closable={false}
        // the status header bleeds to the edges: the window pads the rest
        styles={{ container: { overflow: "hidden", padding: 0 } }}
        destroyOnHidden
        onCancel={() => setOpen(false)}
        footer={null}
      >
        {summary && !loading && !failed ? (
          <ScreeningSummary
            summary={summary}
            onClose={() => setOpen(false)}
            admissionNumber={admissionNumber}
          />
        ) : (
          <ScreeningSummaryPending
            failed={failed}
            disabled={disabled}
            onRetry={load}
            onClose={() => setOpen(false)}
          />
        )}
      </DefaultModal>
    </>
  );
}
