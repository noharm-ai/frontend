import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Button, Empty, Popconfirm, Spin, Tag, Tooltip } from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import styled from "styled-components";

import Permission from "models/Permission";
import PermissionService from "services/PermissionService";
import { useAppDispatch } from "src/store";

import { fetchExamTriggers, IExamTriggerRule } from "../InfectionControlSlice";
import {
  describeExamTriggerRule,
  isExamTriggerAvailable,
} from "../examTriggers";
import { ExamTriggerForm } from "../ExamTriggerForm/ExamTriggerForm";
import { MAX_RULES } from "../ExamTriggerForm/examTriggerFields";
import { useExamTriggerRules } from "../ExamTriggerForm/useExamTriggerRules";

const Body = styled.div`
  .exam-triggers-description {
    margin-bottom: 16px;
  }

  .exam-triggers-loading {
    display: flex;
    justify-content: center;
    padding: 24px 0;
  }

  .exam-triggers-notice {
    margin-bottom: 12px;
  }

  .exam-triggers-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
  }

  .exam-triggers-list {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .exam-trigger {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 8px 0;
    border-bottom: 1px solid #f0f0f0;

    &:last-child {
      border-bottom: 0;
    }

    .exam-trigger-body {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .exam-trigger-title {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
      font-weight: 500;
    }

    .exam-trigger-rule {
      font-size: 13px;
    }

    .exam-trigger-unavailable {
      color: #d46b08;
      font-size: 12px;
    }

    .exam-trigger-actions {
      display: flex;
      flex-shrink: 0;
      gap: 2px;
    }
  }

  .exam-triggers-footer {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 24px;
  }
`;

/**
 * The schema's exam trigger rules (schema params
 * infectionControl.examTriggers), the same ones a review turns on per drug
 * and manages from the drug's pending triggers: each rule watches an exam and
 * sends the patient back to pending when a result meets its conditions. Anyone
 * who sees the worklist reads them; only the infection control
 * (WRITE_INFECTION_CONTROL) adds, changes and deletes them, each change saved
 * at once. The evaluations already made keep the copies they made. A tab of
 * the infection control settings: `onClose` closes the settings
 */
export function ExamTriggerSettings({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const canEdit = PermissionService().has(Permission.WRITE_INFECTION_CONTROL);
  const {
    status,
    list,
    exams,
    current,
    saving,
    full,
    saveRule,
    deleteRule,
    examName,
  } = useExamTriggerRules();
  // the rule in the form: null for a new one, undefined while it is closed
  const [editing, setEditing] = useState<IExamTriggerRule | null | undefined>(
    undefined,
  );

  // loaded without an admission, so no current result: each time the
  // settings open (the modal is destroyed on close)
  const load = () => dispatch(fetchExamTriggers({}));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const renderRule = (rule: IExamTriggerRule) => {
    const available = isExamTriggerAvailable(rule);

    return (
      <li
        key={rule.id}
        className="exam-trigger"
        data-testid="exam-trigger-setting"
      >
        <div className="exam-trigger-body">
          <span className="exam-trigger-title">
            <span>{rule.name}</span>
            {rule.enabledByDefault && (
              <Tag color="blue" data-testid="exam-trigger-default">
                {t("infectionControl.examTriggers.settings.onByDefault")}
              </Tag>
            )}
          </span>
          <span className="exam-trigger-rule muted">
            {examName(rule.examRef)} {describeExamTriggerRule(rule, t)}
          </span>
          {!available && (
            <span className="exam-trigger-unavailable">
              <WarningOutlined />{" "}
              {t("infectionControl.examTriggers.unavailable", {
                exam: examName(rule.examRef),
              })}
            </span>
          )}
        </div>
        {canEdit && (
          <span className="exam-trigger-actions">
            <Tooltip title={t("infectionControl.examTriggers.settings.edit")}>
              <Button
                size="small"
                type="text"
                icon={<EditOutlined />}
                aria-label={t("infectionControl.examTriggers.settings.edit")}
                onClick={() => setEditing(rule)}
              />
            </Tooltip>
            <Popconfirm
              title={t("infectionControl.examTriggers.settings.deleteConfirm")}
              description={t(
                "infectionControl.examTriggers.settings.deleteDescription",
              )}
              okText={t("infectionControl.examTriggers.settings.delete")}
              cancelText={t("infectionControl.examTriggers.settings.cancel")}
              okButtonProps={{ danger: true, loading: saving }}
              onConfirm={() => deleteRule(rule.id)}
            >
              <Tooltip
                title={t("infectionControl.examTriggers.settings.delete")}
              >
                <Button
                  size="small"
                  type="text"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label={t(
                    "infectionControl.examTriggers.settings.delete",
                  )}
                />
              </Tooltip>
            </Popconfirm>
          </span>
        )}
      </li>
    );
  };

  return (
    <Body
      data-kb="infectionControl.examTriggers.settings"
      data-testid="exam-trigger-settings"
    >
      <div className="exam-triggers-description muted">
        {t("infectionControl.examTriggers.settings.description")}
      </div>

      {status === "loading" || status === "idle" ? (
        <div className="exam-triggers-loading">
          <Spin />
        </div>
      ) : status === "failed" ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={t("infectionControl.examTriggers.settings.loadError")}
        >
          <Button onClick={load}>{t("infectionControl.retry")}</Button>
        </Empty>
      ) : (
        <>
          {!canEdit && (
            <Alert
              className="exam-triggers-notice"
              type="info"
              showIcon
              title={t("infectionControl.examTriggers.settings.readOnly")}
            />
          )}

          <div className="exam-triggers-toolbar">
            <span className="muted">
              {t("infectionControl.examTriggers.settings.count", {
                count: list.length,
              })}
            </span>
            {canEdit && (
              <Tooltip
                title={
                  full
                    ? t("infectionControl.examTriggers.settings.limit", {
                        count: MAX_RULES,
                      })
                    : undefined
                }
              >
                <Button
                  icon={<PlusOutlined />}
                  disabled={full}
                  onClick={() => setEditing(null)}
                  data-testid="exam-trigger-setting-add"
                >
                  {t("infectionControl.examTriggers.settings.add")}
                </Button>
              </Tooltip>
            )}
          </div>

          {list.length ? (
            <ul className="exam-triggers-list">{list.map(renderRule)}</ul>
          ) : (
            <span className="muted">
              {t("infectionControl.examTriggers.settings.empty")}
            </span>
          )}

          <div className="exam-triggers-footer">
            <Button onClick={onClose}>{t("actions.close")}</Button>
          </div>
        </>
      )}

      {canEdit && (
        <ExamTriggerForm
          open={editing !== undefined}
          rule={editing ?? null}
          exams={exams}
          current={current}
          saving={saving}
          onSave={(fields) => saveRule(fields, () => setEditing(undefined))}
          onCancel={() => setEditing(undefined)}
        />
      )}
    </Body>
  );
}
