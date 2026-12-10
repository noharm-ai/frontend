import { useTranslation } from "react-i18next";
import { Button, Checkbox, Popover, Tooltip } from "antd";
import { TableOutlined } from "@ant-design/icons";

import {
  DEFAULT_COLUMNS,
  DEFAULT_HIDDEN,
  OPTIONAL_COLUMNS,
  WORKLIST_COLUMNS,
  WorklistColumn,
} from "../../worklistPreferences";
import { ColumnList } from "./WorklistColumns.style";

interface WorklistColumnsProps {
  hidden: WorklistColumn[];
  onChange: (hidden: WorklistColumn[]) => void;
}

/**
 * Chooses the worklist columns shown, kept in this browser by the caller: the
 * default ones, then the optional ones ("Mais colunas"), hidden until added.
 * At least one stays shown
 */
export function WorklistColumns({ hidden, onChange }: WorklistColumnsProps) {
  const { t } = useTranslation();
  const shown = WORKLIST_COLUMNS.filter((column) => !hidden.includes(column));

  const toggle = (column: WorklistColumn, show: boolean) =>
    onChange(
      show
        ? hidden.filter((item) => item !== column)
        : WORKLIST_COLUMNS.filter(
            (item) => item === column || hidden.includes(item),
          ),
    );

  const checkbox = (column: WorklistColumn) => {
    const isShown = shown.includes(column);
    return (
      <Checkbox
        key={column}
        checked={isShown}
        // the last column shown can't be hidden
        disabled={isShown && shown.length === 1}
        onChange={(event) => toggle(column, event.target.checked)}
      >
        {t(`infectionControl.worklist.${column}`)}
      </Checkbox>
    );
  };

  const isDefault =
    hidden.length === DEFAULT_HIDDEN.length &&
    DEFAULT_HIDDEN.every((column) => hidden.includes(column));

  const content = (
    <ColumnList>
      {DEFAULT_COLUMNS.map(checkbox)}
      <div className="group-title">
        {t("infectionControl.worklist.moreColumns")}
      </div>
      {OPTIONAL_COLUMNS.map(checkbox)}
      <Button
        type="link"
        size="small"
        className="reset"
        disabled={isDefault}
        onClick={() => onChange(DEFAULT_HIDDEN)}
      >
        {t("infectionControl.worklist.columnsReset")}
      </Button>
    </ColumnList>
  );

  return (
    <Popover
      content={content}
      trigger="click"
      placement="bottomRight"
      title={t("infectionControl.worklist.columns")}
    >
      <span>
        <Tooltip title={t("infectionControl.worklist.columns")}>
          <Button
            icon={<TableOutlined />}
            aria-label={t("infectionControl.worklist.columns")}
            data-kb="infectionControl.worklist.columns"
          />
        </Tooltip>
      </span>
    </Popover>
  );
}
