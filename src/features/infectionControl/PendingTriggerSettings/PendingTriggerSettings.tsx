import { useTranslation } from "react-i18next";
import { Alert, Button } from "antd";
import styled from "styled-components";

import Permission from "models/Permission";
import PermissionService from "services/PermissionService";

import { ExamTriggerSettings } from "../ExamTriggerSettings/ExamTriggerSettings";
import { TriggerDefaults } from "../TriggerDefaults/TriggerDefaults";

const Body = styled.div`
  .pending-triggers-notice {
    margin-bottom: 16px;
  }

  h3.settings-section-title {
    font-size: 14px;
    margin-bottom: 4px;
  }

  .pending-triggers-divider {
    border-top: 1px solid #f0f0f0;
    margin: 20px 0;
  }

  .pending-triggers-footer {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 24px;
  }
`;

/**
 * What sends a patient back to pending, as a review sets it per drug: whether
 * the fixed triggers start on in a drug's first evaluation (TriggerDefaults)
 * and the exam trigger rules (ExamTriggerSettings). Anyone who sees the
 * worklist reads them; only the infection control (WRITE_INFECTION_CONTROL)
 * changes them, each change saved at once. A tab of the infection control
 * settings: `onClose` closes the settings
 */
export function PendingTriggerSettings({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const canEdit = PermissionService().has(Permission.WRITE_INFECTION_CONTROL);

  return (
    <Body
      data-kb="infectionControl.pendingTriggers.settings"
      data-testid="pending-trigger-settings"
    >
      {!canEdit && (
        <Alert
          className="pending-triggers-notice"
          type="info"
          showIcon
          title={t("infectionControl.pendingTriggers.readOnly")}
        />
      )}

      <TriggerDefaults />
      <div className="pending-triggers-divider" />
      <ExamTriggerSettings />

      <div className="pending-triggers-footer">
        <Button onClick={onClose}>{t("actions.close")}</Button>
      </div>
    </Body>
  );
}
