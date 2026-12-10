import { useState } from "react";
import { useTranslation } from "react-i18next";

import notification from "components/notification";
import api from "services/api";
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
 * left out is deleted. The list is fetched again right before each change, so
 * a rule someone added or changed meanwhile (the settings and a review can be
 * open in two tabs) is kept, not overwritten. Shared by the review
 * (ExamTriggerChoice) and the infection control settings (ExamTriggerSettings)
 */
export function useExamTriggerRules() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { status, list, exams, current, saveStatus } = useAppSelector(
    (state) => state.infectionControl.examTriggers,
  );
  // fetching the list again before a change
  const [refreshing, setRefreshing] = useState(false);

  /**
   * Saves the list `build` makes from the rules as they are now, telling how
   * it went (`build` returns null to save nothing, having told why); `onDone`
   * gets the list saved
   */
  const save = async (
    build: (fresh: IExamTriggerRule[]) => IExamTriggerRulePayload[] | null,
    onDone?: (saved: IExamTriggers) => void,
  ) => {
    let fresh: IExamTriggerRule[];
    setRefreshing(true);
    try {
      const response = await api.infectionControl.getExamTriggers();
      fresh = (response.data.data as IExamTriggers).rules ?? [];
    } catch (err: any) {
      notification.error({
        message: getErrorMessage({ payload: err?.response?.data }, t),
      });
      return;
    } finally {
      setRefreshing(false);
    }

    const payload = build(fresh);
    if (!payload) return;

    const response: any = await dispatch(saveExamTriggers({ rules: payload }));
    if (response.error) {
      notification.error({ message: getErrorMessage(response, t) });
      return;
    }
    notification.success({
      message: t("infectionControl.examTriggers.settings.saved"),
    });
    onDone?.(response.payload);
  };

  /** Saves a rule of the form, new or edited; `onSaved` gets the rule added */
  const saveRule = (
    fields: IExamTriggerFormFields,
    onSaved: (added: IExamTriggerRule | undefined) => void,
  ) => {
    const rule = toRulePayload(fields);
    let known = new Set<string>();

    return save(
      (fresh) => {
        known = new Set(fresh.map((item) => item.id));
        if (!fields.id) return [...fresh.map(ruleToPayload), rule];
        // deleted meanwhile: the backend refuses an id it no longer has
        if (!known.has(fields.id)) {
          notification.error({
            message: t("infectionControl.examTriggers.settings.ruleGone"),
          });
          return null;
        }
        return fresh.map((item) =>
          item.id === fields.id ? rule : ruleToPayload(item),
        );
      },
      (saved) => onSaved(saved.rules.find((item) => !known.has(item.id))),
    );
  };

  /** Deletes a rule (the evaluations keep the copies they made of it) */
  const deleteRule = (id: string) =>
    save((fresh) => fresh.filter((item) => item.id !== id).map(ruleToPayload));

  /** An exam of the catalog by name, by its reference when not listed */
  const examName = (examRef: string) =>
    exams.find((exam) => exam.examRef === examRef)?.name ?? examRef;

  return {
    status,
    list,
    exams,
    current,
    saving: refreshing || saveStatus === "loading",
    full: list.length >= MAX_RULES,
    saveRule,
    deleteRule,
    examName,
  };
}
