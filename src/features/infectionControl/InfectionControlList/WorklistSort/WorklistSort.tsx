import { useTranslation } from "react-i18next";
import { Button, Select, Tooltip } from "antd";
import { CaretUpOutlined } from "@ant-design/icons";

import {
  IWorklistSort,
  WORKLIST_ORDERS,
  WorklistOrder,
} from "../../worklistPreferences";
import { SortBox } from "./WorklistSort.style";

interface WorklistSortProps {
  sort: IWorklistSort;
  onChange: (sort: IWorklistSort) => void;
}

/**
 * The worklist order and its direction, as the prescription prioritization
 * chooses them: "desc" (the caret down) brings the patients to look at first
 * to the top
 */
export function WorklistSort({ sort, onChange }: WorklistSortProps) {
  const { t } = useTranslation();
  const label = t("infectionControl.worklist.orderBy");

  return (
    <SortBox data-kb="infectionControl.worklist.orderBy">
      <div className="sort-label">{label}:</div>
      <div className="sort-value">
        <Select
          className="sort-select"
          aria-label={label}
          value={sort.orderBy}
          onChange={(orderBy: WorklistOrder) => onChange({ ...sort, orderBy })}
          options={WORKLIST_ORDERS.map((order) => ({
            value: order,
            label: t(`infectionControl.worklist.order.${order}`),
          }))}
          popupMatchSelectWidth={false}
        />
        <Tooltip title={t("infectionControl.worklist.orderDirection")}>
          <Button
            className={`order-${sort.orderDirection}`}
            shape="circle"
            icon={<CaretUpOutlined />}
            aria-label={t("infectionControl.worklist.orderDirection")}
            onClick={() =>
              onChange({
                ...sort,
                orderDirection: sort.orderDirection === "desc" ? "asc" : "desc",
              })
            }
          />
        </Tooltip>
      </div>
    </SortBox>
  );
}
