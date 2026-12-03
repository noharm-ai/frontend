import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Input, Popconfirm, Tooltip } from "antd";
import {
  CheckOutlined,
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
} from "@ant-design/icons";

import Button from "components/Button";

import {
  FILTER_ALL,
  FILTER_NONE,
  IDraftSegment,
  MAX_NAME_LENGTH,
  MAX_SEGMENTS,
  NameError,
  SegmentFilter,
} from "../segmentDraftState";
import { Panel } from "./SegmentList.style";

interface SegmentListProps {
  segments: IDraftSegment[];
  counts: Map<string | null, number>;
  total: number;
  filter: SegmentFilter;
  canAdd: boolean;
  validateName: (name: string, exceptKey?: string) => NameError | null;
  onFilter: (filter: SegmentFilter) => void;
  onAdd: (name: string) => void;
  onRename: (key: string, name: string) => void;
  onRemove: (key: string) => void;
}

/** The segments of the draft: each with its department count, to filter by, rename or remove, plus the field that creates one. */
export function SegmentList({
  segments,
  counts,
  total,
  filter,
  canAdd,
  validateName,
  onFilter,
  onAdd,
  onRename,
  onRemove,
}: SegmentListProps) {
  const { t } = useTranslation();

  const [newName, setNewName] = useState("");
  const [addError, setAddError] = useState<NameError | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editError, setEditError] = useState<NameError | null>(null);

  const nameError = (error: NameError | null) =>
    error
      ? t(`segmentDraft.nameErrors.${error}`, { max: MAX_NAME_LENGTH })
      : null;

  const add = () => {
    const error = validateName(newName);
    setAddError(error);
    if (error) return;

    onAdd(newName);
    setNewName("");
  };

  const startEditing = (segment: IDraftSegment) => {
    setEditing(segment.key);
    setEditName(segment.name);
    setEditError(null);
  };

  const saveEditing = () => {
    if (!editing) return;

    const error = validateName(editName, editing);
    setEditError(error);
    if (error) return;

    onRename(editing, editName);
    setEditing(null);
  };

  const filterButton = (
    value: SegmentFilter,
    label: string,
    count: number,
    muted = false,
  ) => (
    <button
      type="button"
      className="filter"
      aria-pressed={filter === value}
      onClick={() => onFilter(filter === value ? FILTER_ALL : value)}
    >
      <span className={`filter-name${muted ? " muted" : ""}`} title={label}>
        {label}
      </span>
      <span className="count">{count}</span>
    </button>
  );

  return (
    <Panel data-kb="segmentDraft.segments" aria-labelledby="segment-draft-segments">
      <h2 id="segment-draft-segments">{t("segmentDraft.segments.title")}</h2>
      <p className="hint">{t("segmentDraft.segments.hint")}</p>

      <ul>
        <li>
          {filterButton(FILTER_ALL, t("segmentDraft.segments.all"), total)}
        </li>

        {segments.map((segment) => {
          const count = counts.get(segment.key) ?? 0;

          if (editing === segment.key) {
            return (
              <li key={segment.key} data-segment={segment.key}>
                <div className="editing">
                  <Input
                    size="small"
                    autoFocus
                    value={editName}
                    maxLength={MAX_NAME_LENGTH}
                    aria-label={t("segmentDraft.segments.renameLabel", {
                      name: segment.name,
                    })}
                    status={editError ? "error" : undefined}
                    onChange={(event) => {
                      setEditName(event.target.value);
                      setEditError(null);
                    }}
                    onPressEnter={saveEditing}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") setEditing(null);
                    }}
                  />
                  <div className="editing-actions">
                    <Button
                      size="small"
                      type="primary"
                      icon={<CheckOutlined />}
                      onClick={saveEditing}
                    >
                      {t("segmentDraft.segments.save")}
                    </Button>
                    <Button
                      size="small"
                      icon={<CloseOutlined />}
                      onClick={() => setEditing(null)}
                    >
                      {t("segmentDraft.segments.cancel")}
                    </Button>
                  </div>
                  {editError && <p className="error">{nameError(editError)}</p>}
                </div>
              </li>
            );
          }

          return (
            <li key={segment.key} data-segment={segment.key}>
              {filterButton(segment.key, segment.name, count)}
              <Tooltip title={t("segmentDraft.segments.rename")}>
                <Button
                  type="text"
                  size="small"
                  icon={<EditOutlined />}
                  aria-label={t("segmentDraft.segments.renameLabel", {
                    name: segment.name,
                  })}
                  onClick={() => startEditing(segment)}
                />
              </Tooltip>
              <Popconfirm
                title={t("segmentDraft.segments.removeConfirm", {
                  name: segment.name,
                })}
                description={
                  count > 0
                    ? t("segmentDraft.segments.removeConfirmDepartments", {
                        count,
                      })
                    : t("segmentDraft.segments.removeConfirmEmpty")
                }
                okText={t("segmentDraft.segments.remove")}
                cancelText={t("segmentDraft.segments.cancel")}
                okButtonProps={{ danger: true }}
                onConfirm={() => onRemove(segment.key)}
              >
                <Button
                  type="text"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label={t("segmentDraft.segments.removeLabel", {
                    name: segment.name,
                  })}
                />
              </Popconfirm>
            </li>
          );
        })}

        <li className="separated">
          {filterButton(
            FILTER_NONE,
            t("segmentDraft.segments.none"),
            counts.get(null) ?? 0,
            true,
          )}
        </li>
      </ul>

      {segments.length === 0 && (
        <p className="empty">{t("segmentDraft.segments.empty")}</p>
      )}

      <div className="add">
        <Input
          value={newName}
          maxLength={MAX_NAME_LENGTH}
          placeholder={t("segmentDraft.segments.addPlaceholder")}
          aria-label={t("segmentDraft.segments.addPlaceholder")}
          disabled={!canAdd}
          status={addError ? "error" : undefined}
          onChange={(event) => {
            setNewName(event.target.value);
            setAddError(null);
          }}
          onPressEnter={add}
        />
        <Button icon={<PlusOutlined />} onClick={add} disabled={!canAdd}>
          {t("segmentDraft.segments.add")}
        </Button>
      </div>
      {addError && <p className="error">{nameError(addError)}</p>}
      {!canAdd && (
        <p className="error">
          {t("segmentDraft.segments.limit", { max: MAX_SEGMENTS })}
        </p>
      )}
    </Panel>
  );
}
