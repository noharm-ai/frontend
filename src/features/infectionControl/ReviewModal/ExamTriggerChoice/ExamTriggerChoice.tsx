import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Popconfirm, Tooltip } from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  WarningOutlined,
} from "@ant-design/icons";

import { Checkbox } from "components/Inputs";

import {
  IExamTriggerCondition,
  IExamTriggerRule,
} from "../../InfectionControlSlice";
import {
  describeCurrentResult,
  describeExamTriggerRule,
  isExamTriggerAvailable,
} from "../../examTriggers";
import { ExamTriggerForm } from "../../ExamTriggerForm/ExamTriggerForm";
import {
  IExamTriggerFormFields,
  MAX_RULES,
} from "../../ExamTriggerForm/examTriggerFields";
import { useExamTriggerRules } from "../../ExamTriggerForm/useExamTriggerRules";

interface ExamTriggerChoiceProps {
  // the rules shown: the schema's, or the copies the evaluation on record
  // keeps while they are not loaded
  rules: (IExamTriggerCondition & { available?: boolean })[];
  // the ones turned on for the drug
  checkedIds: string[];
  onToggle: (id: string, on: boolean) => void;
  // whether the schema's rules can be added, changed and deleted here: by who
  // writes reviews, once the rules loaded (each save replaces the whole list)
  canManage: boolean;
}

/**
 * The exam trigger rules a review turns on for a drug: a result meeting one
 * sends the patient back to pending. Who writes reviews also adds, changes
 * and deletes the schema's rules from here; a rule added here is turned on
 * for the drug. The evaluations keep the copies of the rules they made.
 */
export function ExamTriggerChoice({
  rules,
  checkedIds,
  onToggle,
  canManage,
}: ExamTriggerChoiceProps) {
  const { t } = useTranslation();
  const { list, exams, current, saving, full, saveRule, deleteRule, examName } =
    useExamTriggerRules();
  // the rule in the form: null for a new one, undefined while it is closed
  const [editing, setEditing] = useState<IExamTriggerRule | null | undefined>(
    undefined,
  );

  if (!rules.length && !canManage) return null;

  // the rule added is turned on for the drug it was added from
  const onSaveRule = (fields: IExamTriggerFormFields) =>
    saveRule(fields, (added) => {
      setEditing(undefined);
      if (added && isExamTriggerAvailable(added)) onToggle(added.id, true);
    });

  return (
    <div
      className="drug-exam-triggers"
      data-kb="infectionControl.review.examTriggers"
      data-testid="review-exam-triggers"
    >
      <div className="drug-exam-triggers-header">
        <span className="drug-validity-label">
          {t("infectionControl.examTriggers.title")}
        </span>
        {canManage && (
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
              size="small"
              type="link"
              icon={<PlusOutlined />}
              disabled={full}
              onClick={() => setEditing(null)}
              data-testid="exam-trigger-add"
            >
              {t("infectionControl.examTriggers.settings.add")}
            </Button>
          </Tooltip>
        )}
      </div>
      {!rules.length && (
        <div className="drug-exam-triggers-empty">
          {t("infectionControl.examTriggers.settings.empty")}
        </div>
      )}
      {rules.map((rule) => {
        const checked = checkedIds.includes(rule.id);
        const available = isExamTriggerAvailable(rule);
        const schemaRule = list.find((item) => item.id === rule.id);

        // a rule no exam of the schema maps to never fires: it cannot be
        // turned on, only off when kept from before
        return (
          <div key={rule.id} data-testid="review-exam-trigger-rule">
            <div className="drug-exam-trigger-row">
              <Checkbox
                data-testid={`review-exam-trigger-${rule.id}`}
                checked={checked}
                disabled={!available && !checked}
                onChange={(e: any) => onToggle(rule.id, e.target.checked)}
              >
                {rule.name}{" "}
                <span className="drug-exam-trigger-conditions">
                  {describeExamTriggerRule(rule, t)}
                </span>
              </Checkbox>
              {canManage && schemaRule && (
                <span className="drug-exam-trigger-actions">
                  <Tooltip
                    title={t("infectionControl.examTriggers.settings.edit")}
                  >
                    <Button
                      size="small"
                      type="text"
                      icon={<EditOutlined />}
                      aria-label={t(
                        "infectionControl.examTriggers.settings.edit",
                      )}
                      onClick={() => setEditing(schemaRule)}
                    />
                  </Tooltip>
                  <Popconfirm
                    title={t(
                      "infectionControl.examTriggers.settings.deleteConfirm",
                    )}
                    description={t(
                      "infectionControl.examTriggers.settings.deleteDescription",
                    )}
                    okText={t("infectionControl.examTriggers.settings.delete")}
                    cancelText={t(
                      "infectionControl.examTriggers.settings.cancel",
                    )}
                    okButtonProps={{ danger: true, loading: saving }}
                    onConfirm={() => deleteRule(rule.id)}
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
                  </Popconfirm>
                </span>
              )}
            </div>
            {!available && (
              <div
                className="drug-exam-trigger-unavailable"
                data-testid={`review-exam-trigger-unavailable-${rule.id}`}
              >
                <WarningOutlined />{" "}
                {t("infectionControl.examTriggers.unavailable", {
                  exam: examName(rule.examRef),
                })}
              </div>
            )}
            {available && rule.examRef in current && (
              <div
                className="drug-exam-trigger-current"
                data-testid={`review-exam-trigger-current-${rule.id}`}
              >
                {describeCurrentResult(current[rule.examRef], t)}
              </div>
            )}
          </div>
        );
      })}
      {canManage && (
        <ExamTriggerForm
          open={editing !== undefined}
          rule={editing ?? null}
          exams={exams}
          current={current}
          saving={saving}
          onSave={onSaveRule}
          onCancel={() => setEditing(undefined)}
        />
      )}
    </div>
  );
}
