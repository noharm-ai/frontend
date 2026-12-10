import { useTranslation } from "react-i18next";

import notification from "components/notification";
import { useAppDispatch, useAppSelector } from "src/store";
import { getErrorMessage } from "utils/errorHandler";

import {
  IExamTriggerRule,
  IExamTriggerRulePayload,
  IExamTriggers,
  saveExamTriggers,
} from "../InfectionControlSlice";
import {
  IExamTriggerFormFields,
  MAX_RULES,
  ruleToPayload,
  toRulePayload,
} from "./examTriggerFields";

/**
 * The schema's exam trigger rules as loaded (fetchExamTriggers), and how to
 * add, change and delete one: each change saves the whole list again, a rule
 * left out is deleted. Shared by the review (ExamTriggerChoice) and the
 * infection control settings (ExamTriggerSettings)
 */
export function useExamTriggerRules() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { status, list, exams, current, saveStatus } = useAppSelector(
    (state) => state.infectionControl.examTriggers,
  );

  /** Saves the list, telling how it went; `onDone` gets the list saved */
  const save = (
    payload: IExamTriggerRulePayload[],
    onDone?: (saved: IExamTriggers) => void,
  ) =>
    dispatch(saveExamTriggers({ rules: payload })).then((response: any) => {
      if (response.error) {
        notification.error({ message: getErrorMessage(response, t) });
      } else {
        notification.success({
          message: t("infectionControl.examTriggers.settings.saved"),
        });
        onDone?.(response.payload);
      }
    });

  /** Saves a rule of the form, new or edited; `onSaved` gets the rule added */
  const saveRule = (
    fields: IExamTriggerFormFields,
    onSaved: (added: IExamTriggerRule | undefined) => void,
  ) => {
    const rule = toRulePayload(fields);
    const known = new Set(list.map((item) => item.id));

    return save(
      fields.id
        ? list.map((item) =>
            item.id === fields.id ? rule : ruleToPayload(item),
          )
        : [...list.map(ruleToPayload), rule],
      (saved) => onSaved(saved.rules.find((item) => !known.has(item.id))),
    );
  };

  /** Deletes a rule (the evaluations keep the copies they made of it) */
  const deleteRule = (id: string) =>
    save(list.filter((item) => item.id !== id).map(ruleToPayload));

  /** An exam of the catalog by name, by its reference when not listed */
  const examName = (examRef: string) =>
    exams.find((exam) => exam.examRef === examRef)?.name ?? examRef;

  return {
    status,
    list,
    exams,
    current,
    saving: saveStatus === "loading",
    full: list.length >= MAX_RULES,
    saveRule,
    deleteRule,
    examName,
  };
}
