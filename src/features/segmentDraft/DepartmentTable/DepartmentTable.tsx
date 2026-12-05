import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Empty, Grid, Input, Select, Table } from "antd";
import type { TableColumnsType } from "antd";
import { SearchOutlined } from "@ant-design/icons";

import Button from "components/Button";

import {
  FILTER_ALL,
  FILTER_NONE,
  IDepartment,
  IDraftSegment,
  IHospital,
  SegmentFilter,
  departmentKey,
} from "../segmentDraftState";
import { BulkBar, TablePanel } from "./DepartmentTable.style";

const HOSPITAL_ALL = ":all";

// height of the scrolling body: the table is virtual, only what shows renders
const TABLE_HEIGHT = 440;

interface IRow {
  key: string;
  name: string;
  // fksetor: the department's code in the hospital's system
  idDepartment: number;
  hospitalId: number;
  hospitalName: string;
  // name without accents, in lower case, and the code, for the search
  search: string;
}

interface DepartmentTableProps {
  departments: IDepartment[];
  hospitals: IHospital[];
  segments: IDraftSegment[];
  assignments: Record<string, string | null>;
  segmentFilter: SegmentFilter;
  onSegmentFilter: (filter: SegmentFilter) => void;
  onAssign: (departmentKeys: string[], segment: string | null) => void;
}

/** Lower case and without accents, so "clinica" finds "Clínica". */
const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLocaleLowerCase();

/** Every department of the schema with its segment, filters and the bulk assignment of the selected rows. */
export function DepartmentTable({
  departments,
  hospitals,
  segments,
  assignments,
  segmentFilter,
  onSegmentFilter,
  onAssign,
}: DepartmentTableProps) {
  const { t, i18n } = useTranslation();

  const [search, setSearch] = useState("");
  const [hospitalFilter, setHospitalFilter] = useState<number | string>(
    HOSPITAL_ALL,
  );
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkTarget, setBulkTarget] = useState<string | undefined>(undefined);

  const multipleHospitals = hospitals.length > 1;
  // on a phone the segment select is what matters: the code and the hospital
  // go under the department's name instead of in columns of their own
  const screens = Grid.useBreakpoint();
  const narrow = !screens.md;

  const rows = useMemo<IRow[]>(() => {
    const hospitalNames = new Map(hospitals.map((h) => [h.id, h.name]));
    const collator = new Intl.Collator(i18n.language, {
      sensitivity: "base",
      numeric: true,
    });

    return departments
      .map((department) => ({
        key: departmentKey(department),
        name: department.name,
        idDepartment: department.idDepartment,
        hospitalId: department.idHospital,
        hospitalName:
          hospitalNames.get(department.idHospital) ??
          String(department.idHospital),
        search: `${normalize(department.name)} ${department.idDepartment}`,
      }))
      .sort(
        (a, b) =>
          collator.compare(a.name, b.name) ||
          collator.compare(a.hospitalName, b.hospitalName),
      );
  }, [departments, hospitals, i18n.language]);

  const filtered = useMemo(() => {
    const term = normalize(search.trim());

    return rows.filter((row) => {
      if (term && !row.search.includes(term)) return false;
      if (hospitalFilter !== HOSPITAL_ALL && row.hospitalId !== hospitalFilter) {
        return false;
      }
      if (segmentFilter === FILTER_ALL) return true;
      if (segmentFilter === FILTER_NONE) return assignments[row.key] === null;

      return assignments[row.key] === segmentFilter;
    });
  }, [rows, search, hospitalFilter, segmentFilter, assignments]);

  // only what is selected and still shown counts: a filter that hides a row
  // also takes it out of the bulk action, so it never acts on what is unseen
  const visibleSelected = useMemo(() => {
    const shown = new Set(filtered.map((row) => row.key));

    return selected.filter((key) => shown.has(key));
  }, [filtered, selected]);

  const segmentOptions = useMemo(
    () => segments.map((segment) => ({ value: segment.key, label: segment.name })),
    [segments],
  );

  const rowOptions = useMemo(
    () => [
      { value: FILTER_NONE, label: t("segmentDraft.segments.none") },
      ...segmentOptions,
    ],
    [segmentOptions, t],
  );

  // a segment removed after it was chosen is no target: its key may come back
  // as the key of the next segment added (n1, n2, ...)
  const target =
    bulkTarget !== undefined && segments.some((segment) => segment.key === bulkTarget)
      ? bulkTarget
      : undefined;

  const bulkAssign = (segment: string | null) => {
    onAssign(visibleSelected, segment);
    setSelected([]);
    setBulkTarget(undefined);
  };

  const columns: TableColumnsType<IRow> = [
    {
      key: "code",
      title: t("segmentDraft.departments.columns.code"),
      dataIndex: "idDepartment",
      width: 110,
      hidden: narrow,
      render: (code: number) => <span className="department-code">{code}</span>,
    },
    {
      key: "name",
      title: t("segmentDraft.departments.columns.name"),
      dataIndex: "name",
      render: (name: string, row: IRow) => (
        <>
          <span className="department-name">{name}</span>
          {narrow && (
            <span className="department-details">
              {t("segmentDraft.departments.details", {
                code: row.idDepartment,
                hospital: row.hospitalName,
              })}
            </span>
          )}
        </>
      ),
    },
    {
      key: "hospital",
      title: t("segmentDraft.departments.columns.hospital"),
      dataIndex: "hospitalName",
      hidden: narrow,
      render: (name: string) => <span className="hospital-name">{name}</span>,
    },
    {
      key: "segment",
      title: t("segmentDraft.departments.columns.segment"),
      width: narrow ? 150 : 240,
      render: (_: unknown, row: IRow) => {
        const segment = assignments[row.key];

        return (
          <Select
            size="small"
            className={segment === null ? "unassigned" : undefined}
            style={{ width: "100%" }}
            value={segment ?? FILTER_NONE}
            options={rowOptions}
            showSearch={{ optionFilterProp: "label" }}
            aria-label={t("segmentDraft.departments.segmentOf", {
              name: row.name,
            })}
            onChange={(value: string) =>
              onAssign([row.key], value === FILTER_NONE ? null : value)
            }
          />
        );
      },
    },
  ];

  return (
    <TablePanel
      data-kb="segmentDraft.departments"
      aria-labelledby="segment-draft-departments"
    >
      <h2 id="segment-draft-departments">
        {t("segmentDraft.departments.title")}
      </h2>

      <div className="toolbar">
        <Input
          className="search"
          allowClear
          prefix={<SearchOutlined />}
          value={search}
          placeholder={t("segmentDraft.departments.search")}
          aria-label={t("segmentDraft.departments.search")}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Select
          id="segment-draft-filter-segment"
          value={segmentFilter}
          aria-label={t("segmentDraft.departments.filterSegment")}
          showSearch={{ optionFilterProp: "label" }}
          options={[
            { value: FILTER_ALL, label: t("segmentDraft.departments.allSegments") },
            { value: FILTER_NONE, label: t("segmentDraft.segments.none") },
            ...segmentOptions,
          ]}
          onChange={onSegmentFilter}
        />
        {multipleHospitals && (
          <Select
            id="segment-draft-filter-hospital"
            value={hospitalFilter}
            aria-label={t("segmentDraft.departments.filterHospital")}
            options={[
              {
                value: HOSPITAL_ALL,
                label: t("segmentDraft.departments.allHospitals"),
              },
              ...hospitals.map((h) => ({ value: h.id, label: h.name })),
            ]}
            onChange={setHospitalFilter}
          />
        )}
      </div>

      {visibleSelected.length > 0 && (
        <BulkBar role="region" aria-label={t("segmentDraft.bulk.label")}>
          <span className="bulk-count">
            {t("segmentDraft.bulk.selected", { count: visibleSelected.length })}
          </span>
          <Select
            id="segment-draft-bulk-target"
            className="bulk-target"
            value={target}
            placeholder={t("segmentDraft.bulk.choose")}
            aria-label={t("segmentDraft.bulk.choose")}
            showSearch={{ optionFilterProp: "label" }}
            options={segmentOptions}
            notFoundContent={t("segmentDraft.bulk.noSegments")}
            onChange={setBulkTarget}
          />
          <Button
            type="primary"
            disabled={!target}
            onClick={() => target && bulkAssign(target)}
          >
            {t("segmentDraft.bulk.assign")}
          </Button>
          <Button onClick={() => bulkAssign(null)}>
            {t("segmentDraft.bulk.unassign")}
          </Button>
          <Button type="link" onClick={() => setSelected([])}>
            {t("segmentDraft.bulk.clear")}
          </Button>
        </BulkBar>
      )}

      <p className="showing">
        {t("segmentDraft.departments.showing", {
          shown: filtered.length,
          total: rows.length,
        })}
      </p>

      <Table<IRow>
        size="small"
        virtual
        pagination={false}
        rowKey="key"
        dataSource={filtered}
        columns={columns}
        scroll={{ x: narrow ? undefined : 820, y: TABLE_HEIGHT }}
        rowSelection={{
          columnWidth: 44,
          selectedRowKeys: visibleSelected,
          onChange: (keys) => setSelected(keys.map(String)),
        }}
        onRow={(row) => ({ "data-department": row.key }) as any}
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                rows.length === 0
                  ? t("segmentDraft.departments.noDepartments")
                  : t("segmentDraft.departments.empty")
              }
            />
          ),
        }}
      />
    </TablePanel>
  );
}
