import { SaveOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";

import Button from "components/Button";
import Tooltip from "components/Tooltip";
import notification from "components/notification";
import { getErrorMessage } from "utils/errorHandler";
import { useAppDispatch, useAppSelector } from "store/index";

import {
  updateAllDrugForms,
  setDrugFormList,
  DrugFormList,
  IDrugFormValues,
} from "./DrugFormStatusSlice";

import { DrugFormStatusContainer } from "./DrugFormStatus.style";

interface IFormTemplateQuestion {
  id: string;
  required?: boolean;
}

interface IFormTemplate {
  name?: string;
  data: { questions: IFormTemplateQuestion[] }[];
}

interface IDrugFormStatusProps {
  title?: string;
  // the screen renders the box even when the schema has no form template
  template?: IFormTemplate | null;
}

const highlightRow = (rowKey: string | null) => {
  const elm = document.querySelector(`tr[data-row-key="${rowKey}"]`);

  if (elm) {
    document
      .querySelector(`tr[data-row-key].highlight`)
      ?.classList.remove("highlight");
    elm.classList.add("highlight");
    elm.scrollIntoView({ behavior: "smooth" });
  }
};

export function DrugFormStatus({ title, template }: IDrugFormStatusProps) {
  const { t } = useTranslation();
  const list = useAppSelector((state) => state.drugFormStatus.list);
  const status = useAppSelector((state) => state.drugFormStatus.status);
  const dispatch = useAppDispatch();

  const count = {
    updated: 0,
    total: Object.keys(list).length,
  };

  Object.keys(list).forEach((k) => {
    if (list[k] && list[k].updated) {
      count.updated += 1;
    }
  });

  const saveAll = () => {
    if (!template?.data) {
      return;
    }

    const errors: string[] = [];
    const requiredQuestions: Record<string, boolean> = {};
    template.data.forEach((g) => {
      g.questions.forEach((q) => {
        if (q.required) {
          requiredQuestions[q.id] = true;
        }
      });
    });

    const pdList: DrugFormList = { ...list };
    Object.keys(pdList).forEach((k) => {
      const values: IDrugFormValues = {
        ...(pdList[k] || {}),
        updated: true,
      };
      pdList[k] = values;

      Object.keys(requiredQuestions).forEach((rq) => {
        if (
          values[rq] === null ||
          values[rq] === undefined ||
          values[rq] === ""
        ) {
          errors.push(k);
        }
      });
    });

    if (errors.length) {
      highlightRow(errors[0]);

      notification.error({
        message: "Existem campos obrigatórios que não foram preenchidos.",
      });
      return;
    }

    dispatch(updateAllDrugForms(pdList)).then(
      (response: { error?: unknown; payload?: unknown }) => {
        if (response.error) {
          notification.error({
            message: getErrorMessage(response, t),
          });
        } else {
          dispatch(setDrugFormList(pdList));
          notification.success({
            message: t("success.generic"),
          });
        }
      },
    );
  };

  const focusPending = () => {
    let pending: string | null = null;
    Object.keys(list).forEach((k) => {
      if (!pending && (!list[k] || !list[k].updated)) {
        pending = k;
      }
    });

    highlightRow(pending);
  };

  return (
    <DrugFormStatusContainer $completed={count.updated === count.total}>
      <div className="drug-form-status" onClick={focusPending}>
        <div className="drug-form-status-header">{title}</div>
        <div className="drug-form-status-content">
          {count.updated} / {count.total}
        </div>
      </div>
      <div className="drug-form-status-action">
        <Tooltip title="Avaliar todos">
          <Button
            type="primary"
            shape="circle"
            size="large"
            icon={<SaveOutlined />}
            disabled={count.updated === count.total}
            loading={status === "loading"}
            onClick={saveAll}
          />
        </Tooltip>
      </div>
    </DrugFormStatusContainer>
  );
}
