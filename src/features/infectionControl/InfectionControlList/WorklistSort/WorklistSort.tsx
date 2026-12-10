import React from "react";
import { useTranslation } from "react-i18next";
import { Select, Tooltip } from "antd";
import { ArrowDownOutlined, CloseOutlined } from "@ant-design/icons";

import {
  WORKLIST_ORDERS,
  WorklistOrder,
  IWorklistSort,
} from "../../worklistPreferences";
import { SortBox } from "./WorklistSort.style";

interface WorklistSortProps {
  sort: IWorklistSort;
  onChange: (sort: IWorklistSort) => void;
}

/**
 * "Priorizar por", the only place the worklist order changes: the criteria
 * chosen, in order (the first orders the list, the next ones break its ties),
 * each with its own direction, the arrow down (the default) bringing the
 * patients to look at first to the top. Never empty: the last criterion
 * can't be removed
 */
export function WorklistSort({ sort, onChange }: WorklistSortProps) {
  const { t } = useTranslation();
  const label = t("infectionControl.worklist.orderBy");

  // a criterion added goes last, looking at the patients first; the ones
  // kept keep their direction
  const changeKeys = (keys: WorklistOrder[]) => {
    if (!keys.length) return;
    onChange(
      keys.map(
        (by) => sort.find((key) => key.by === by) ?? { by, direction: "desc" },
      ),
    );
  };

  const flip = (by: WorklistOrder) =>
    onChange(
      sort.map((key) =>
        key.by === by
          ? { ...key, direction: key.direction === "desc" ? "asc" : "desc" }
          : key,
      ),
    );

  const remove = (by: WorklistOrder) =>
    changeKeys(sort.filter((key) => key.by !== by).map((key) => key.by));

  // a click on a criterion's buttons doesn't open the list
  const keepClosed = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <SortBox data-kb="infectionControl.worklist.orderBy">
      {/* above the field, as the prescription prioritization shows it */}
      <div className="sort-label">
        <Tooltip title={t("infectionControl.worklist.orderByHint")}>
          <span>{label}:</span>
        </Tooltip>
      </div>
      <Select
        className="sort-select"
        mode="multiple"
        aria-label={label}
        value={sort.map((key) => key.by)}
        onChange={changeKeys}
        options={WORKLIST_ORDERS.map((order) => ({
          value: order,
          label: t(`infectionControl.worklist.order.${order}`),
          // the last criterion stays
          disabled: sort.length === 1 && sort[0].by === order,
        }))}
        showSearch={false}
        popupMatchSelectWidth={false}
        tagRender={({ value }) => {
          const index = sort.findIndex((key) => key.by === value);
          const key = sort[index];
          if (!key) return <></>;
          const name = t(`infectionControl.worklist.order.${key.by}`);

          return (
            <span className="sort-tag" data-testid={`sort-tag-${key.by}`}>
              <span className="sort-tag-index">{index + 1}</span>
              {name}
              <Tooltip title={t("infectionControl.worklist.orderDirection")}>
                <button
                  type="button"
                  className={`sort-tag-direction order-${key.direction}`}
                  aria-label={`${t("infectionControl.worklist.orderDirection")}: ${name}`}
                  onMouseDown={keepClosed}
                  onClick={() => flip(key.by)}
                >
                  <ArrowDownOutlined />
                </button>
              </Tooltip>
              {sort.length > 1 && (
                <button
                  type="button"
                  className="sort-tag-remove"
                  aria-label={`${t("infectionControl.worklist.orderRemove")}: ${name}`}
                  onMouseDown={keepClosed}
                  onClick={() => remove(key.by)}
                >
                  <CloseOutlined />
                </button>
              )}
            </span>
          );
        }}
      />
    </SortBox>
  );
}
