import { useTranslation } from "react-i18next";
import { Popconfirm } from "antd";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons";

import Button from "components/Button";

import {
  FILTER_ALL,
  FILTER_NONE,
  ICatalogSegment,
  IDraftSegment,
  SegmentFilter,
} from "../segmentDraftState";
import { Panel } from "./SegmentList.style";

interface SegmentListProps {
  segments: IDraftSegment[];
  counts: Map<string | null, number>;
  total: number;
  filter: SegmentFilter;
  // the segments of the catalog the draft does not have yet
  available: ICatalogSegment[];
  onFilter: (filter: SegmentFilter) => void;
  onAdd: (name: string) => void;
  onRemove: (key: string) => void;
}

/** The segments of the draft: each with its department count, to filter by or remove, plus the segments of the catalog that can still be added. */
export function SegmentList({
  segments,
  counts,
  total,
  filter,
  available,
  onFilter,
  onAdd,
  onRemove,
}: SegmentListProps) {
  const { t } = useTranslation();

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

          return (
            <li key={segment.key} data-segment={segment.key}>
              {filterButton(segment.key, segment.name, count)}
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

      {available.length > 0 && (
        <div className="add" data-kb="segmentDraft.addSegment">
          <h3>{t("segmentDraft.segments.addTitle")}</h3>
          <div className="add-options">
            {available.map((entry) => (
              <Button
                key={entry.name}
                size="small"
                icon={<PlusOutlined />}
                aria-label={t("segmentDraft.segments.addLabel", {
                  name: entry.name,
                })}
                onClick={() => onAdd(entry.name)}
              >
                {entry.name}
                {!entry.standard && (
                  <span className="optional">
                    {t("segmentDraft.segments.optional")}
                  </span>
                )}
              </Button>
            ))}
          </div>
        </div>
      )}
    </Panel>
  );
}
