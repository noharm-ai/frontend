import { useDeferredValue, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Button,
  Empty,
  Input,
  Pagination,
  Table,
  Tag,
  Tooltip,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import type { SorterResult, SortOrder } from "antd/es/table/interface";
import { ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import dayjs from "dayjs";

import { useAppDispatch, useAppSelector } from "src/store";
import PatientNameCache from "components/PatientName/PatientNameCache";
import { InfectionControlStatusEnum } from "models/InfectionControlEnum";
import Permission from "models/Permission";
import PermissionService from "services/PermissionService";
import { formatDate, formatDateTime } from "utils/date";
import { peekPatient, subscribe } from "utils/patientCache";
import { PageCard } from "styles/Utils.style";
import { useIsMobile } from "hooks/useIsMobile";
import {
  trackInfectionControlAction,
  TrackedInfectionControlAction,
} from "src/utils/tracker";

import {
  fetchFollowedAdmissions,
  filtersToSearch,
  refreshFollowedAdmissionsStatus,
  IFollowedAdmission,
  LIST_LIMIT,
  listsClosed,
  PAGE_SIZE,
  setSort,
} from "../InfectionControlListSlice";
import {
  loadHiddenColumns,
  saveHiddenColumns,
  saveSort,
  WorklistColumn,
  DEFAULT_SORT,
  IWorklistSort,
  isScoreOrder,
  ScoreOrder,
} from "../worklistPreferences";
import { describePending } from "../followUp";
import { Header, StateBox } from "../InfectionControl/InfectionControl.style";
import { InfectionControlSettings } from "../InfectionControlSettings/InfectionControlSettings";
import { WorklistBackfill } from "./WorklistBackfill/WorklistBackfill";
import { WorklistCards } from "./WorklistCards/WorklistCards";
import { WorklistColumns } from "./WorklistColumns/WorklistColumns";
import { WorklistSort } from "./WorklistSort/WorklistSort";
import { WorklistFilter } from "./WorklistFilter/WorklistFilter";
import { ListBox, ListInfo } from "./InfectionControlList.style";

/** Lower case without accents, to compare names as typed */
const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/**
 * Renders again as patient names arrive while `active`: the names come from
 * the hospital name service, after the list
 */
function usePatientNameUpdates(active: boolean) {
  const [, setVersion] = useState(0);

  useEffect(() => {
    if (!active) return;
    return subscribe(() => setVersion((version) => version + 1));
  }, [active]);
}

/**
 * /controle-infeccao: the patients the infection control follows, the ones
 * pending longest first (or by global score), with why they are
 * pending and when they are due. The order and the columns shown are kept in
 * this browser
 */
export function InfectionControlList() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const isMobile = useIsMobile();
  const {
    status,
    list,
    count,
    countLimited,
    errorCode,
    filters,
    sort,
    requestId,
  } = useAppSelector((state) => state.infectionControlList);
  const [hiddenColumns, setHiddenColumns] =
    useState<WorklistColumn[]>(loadHiddenColumns);
  const [searchText, setSearchText] = useState("");
  const [page, setPage] = useState(1);
  const search = normalize(useDeferredValue(searchText));

  const load = () => {
    dispatch(fetchFollowedAdmissions({ filters, sort }));
  };

  useEffect(() => {
    load();
  }, [filters, sort]); // eslint-disable-line react-hooks/exhaustive-deps

  // the patient page opens in a new tab: back here, the status of the
  // patients shown is asked again (one small request, as the prescription
  // prioritization does), so the ones reviewed there show as reviewed. The
  // thunk spaces the refreshes out and skips them after a session change
  useEffect(() => {
    const refreshStatus = () => {
      dispatch(refreshFollowedAdmissionsStatus());
    };
    window.addEventListener("focus", refreshStatus);

    return () => {
      window.removeEventListener("focus", refreshStatus);
    };
  }, [dispatch]);

  // the backend orders the list before its limit cuts it, so a new order
  // loads it again
  const changeSort = (value: IWorklistSort) => {
    trackInfectionControlAction(TrackedInfectionControlAction.CHANGE_ORDER, {
      order: value.orderBy,
      direction: value.orderDirection,
    });
    saveSort(value);
    dispatch(setSort(value));
  };

  const changeColumns = (hidden: WorklistColumn[]) => {
    trackInfectionControlAction(TrackedInfectionControlAction.CHANGE_COLUMNS);
    saveHiddenColumns(hidden);
    setHiddenColumns(hidden);
  };

  // back to the first page when a new list arrives or the search changes; a
  // status refresh keeps the page
  const loadedId = status === "succeeded" ? requestId : null;
  const [pagedFor, setPagedFor] = useState({ loadedId, search });
  if (
    (loadedId && pagedFor.loadedId !== loadedId) ||
    pagedFor.search !== search
  ) {
    setPagedFor({ loadedId: loadedId ?? pagedFor.loadedId, search });
    setPage(1);
  }

  // the patient name is only known here (the backend does not have it), so
  // the search runs on the loaded list
  usePatientNameUpdates(!!search);
  const shownList = search
    ? list.filter(
        (admission) =>
          `${admission.admissionNumber}`.includes(search) ||
          (!!admission.idPatient &&
            normalize(peekPatient(admission.idPatient)?.name ?? "").includes(
              search,
            )),
      )
    : list;
  // the backend counts every match, the list holds up to LIST_LIMIT of them
  const isLimited = status === "succeeded" && count > list.length;

  // the patient page opens in a new tab, so the worklist keeps its order,
  // filters and page; the filters go along for its next pending patient
  const filtersSearch = filtersToSearch(filters, sort);
  const patientUrl = (admission: IFollowedAdmission) =>
    `/controle-infeccao/${admission.admissionNumber}${filtersSearch ? `?${filtersSearch}` : ""}`;

  const trackOpenPatient = () =>
    trackInfectionControlAction(TrackedInfectionControlAction.OPEN_PATIENT);

  const changePage = (value: number) => {
    trackInfectionControlAction(TrackedInfectionControlAction.CHANGE_PAGE);
    setPage(value);
  };

  const now = dayjs();
  const isPast = (date: string | null) => !!date && dayjs(date).isBefore(now);

  // a score column is ordered by the backend, before its limit cuts the
  // list: a click orders by it, the highest first, another the lowest first,
  // a third goes back to the default order
  const scoreSorter = (orderBy: ScoreOrder) => ({
    sorter: true,
    sortDirections: ["descend", "ascend"] as SortOrder[],
    sortOrder: (sort.orderBy !== orderBy
      ? null
      : sort.orderDirection === "desc"
        ? "descend"
        : "ascend") as SortOrder,
  });

  const allColumns: ColumnsType<IFollowedAdmission> = [
    {
      title: t("infectionControl.worklist.patient"),
      key: "patient",
      render: (_, admission) =>
        admission.idPatient ? (
          <PatientNameCache idPatient={admission.idPatient} />
        ) : (
          "-"
        ),
    },
    {
      title: t("infectionControl.worklist.admission"),
      key: "admission",
      render: (_, admission) => (
        <a
          href={patientUrl(admission)}
          target="_blank"
          rel="noreferrer"
          onClick={trackOpenPatient}
        >
          {admission.admissionNumber}
        </a>
      ),
    },
    {
      title: t("infectionControl.worklist.department"),
      key: "department",
      render: (_, admission) => (
        <>
          <div>{admission.department ?? "-"}</div>
          {admission.bed && (
            <div className="muted">
              {t("infectionControl.worklist.bed")} {admission.bed}
            </div>
          )}
        </>
      ),
    },
    {
      title: t("infectionControl.worklist.status"),
      key: "status",
      render: (_, admission) => (
        <>
          <Tag color={InfectionControlStatusEnum.getColor(admission.status)}>
            {t(`infectionControl.followUp.status.${admission.status}`)}
          </Tag>
          <div className="muted">
            {t("infectionControl.followUp.since", {
              date: formatDateTime(admission.statusDate),
            })}
          </div>
        </>
      ),
    },
    {
      title: (
        <Tooltip title={t("infectionControl.worklist.globalScoreHint")}>
          {t("infectionControl.worklist.globalScore")}
        </Tooltip>
      ),
      key: "globalScore",
      align: "center",
      ...scoreSorter("globalScore"),
      render: (_, admission) => admission.globalScore ?? "-",
    },
    {
      title: (
        <Tooltip title={t("infectionControl.worklist.awareScoreHint")}>
          {t("infectionControl.worklist.awareScore")}
        </Tooltip>
      ),
      key: "awareScore",
      align: "center",
      ...scoreSorter("awareScore"),
      render: (_, admission) => admission.awareScore ?? "-",
    },
    {
      title: t("infectionControl.worklist.pendings"),
      key: "pendings",
      render: (_, admission) =>
        admission.pendings.length === 0 ? (
          "-"
        ) : (
          <ul className="pendings">
            {admission.pendings.map((pending) => (
              <li key={pending.id}>{describePending(pending, {}, t)}</li>
            ))}
          </ul>
        ),
    },
    {
      title: t("infectionControl.worklist.nextReview"),
      key: "nextReview",
      render: (_, admission) =>
        admission.nextReviewDate ? (
          <span className={isPast(admission.nextReviewDate) ? "overdue" : ""}>
            {formatDate(admission.nextReviewDate)}
          </span>
        ) : (
          "-"
        ),
    },
    {
      title: t("infectionControl.worklist.validity"),
      key: "validity",
      render: (_, admission) =>
        admission.earliestValidUntil ? (
          <span
            className={isPast(admission.earliestValidUntil) ? "overdue" : ""}
          >
            {formatDate(admission.earliestValidUntil)}
          </span>
        ) : (
          "-"
        ),
    },
    {
      title: "",
      key: "actions",
      align: "right",
      render: (_, admission) => (
        <Tooltip title={t("infectionControl.worklist.openNewTab")}>
          <Button
            href={patientUrl(admission)}
            target="_blank"
            rel="noreferrer"
            onClick={trackOpenPatient}
            icon={<SearchOutlined />}
            aria-label={t("infectionControl.worklist.open")}
          />
        </Tooltip>
      ),
    },
  ];
  const columns = allColumns.filter(
    (column) => !hiddenColumns.includes(column.key as WorklistColumn),
  );

  return (
    <>
      <Header>
        <div>
          <h1
            className="page-header-title"
            data-kb="infectionControl.worklist.title"
          >
            {t("infectionControl.worklist.title")}
          </h1>
          <div className="page-header-legend">
            {t("infectionControl.worklist.legend")}
          </div>
        </div>
        <div className="page-header-actions">
          <InfectionControlSettings onSaved={load} />
          {PermissionService().has(Permission.INTEGRATION_UTILS) && (
            <WorklistBackfill onDone={load} />
          )}
        </div>
      </Header>

      <WorklistFilter />

      <ListBox>
        <ListInfo data-kb="infectionControl.worklist.search">
          <WorklistSort sort={sort} onChange={changeSort} />
          <Input
            placeholder={t("infectionControl.worklist.searchPlaceholder")}
            style={{ width: isMobile ? "100%" : 300 }}
            allowClear
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            className={search ? "active" : ""}
          />
          <span className="list-count">
            {t("infectionControl.worklist.patients")}
            <Tag>
              {search ? `${shownList.length} / ${list.length}` : list.length}
            </Tag>
          </span>
          <div className="list-options">
            {/* the cards on phones show every field, and page themselves */}
            {!isMobile && (
              <WorklistColumns
                hidden={hiddenColumns}
                onChange={changeColumns}
              />
            )}
            {/* the table's pages, above it; the table pages below too */}
            {!isMobile && status === "succeeded" && (
              <Pagination
                className="list-pagination"
                current={page}
                pageSize={PAGE_SIZE}
                total={shownList.length}
                showSizeChanger={false}
                hideOnSinglePage
                onChange={changePage}
              />
            )}
          </div>
        </ListInfo>

        {/* the closed ones grow without end: only the latest are listed,
            unless searched by admission number */}
        {listsClosed(filters.status) && !filters.admissionNumbers.length && (
          <Alert
            className="list-alert"
            type="info"
            showIcon
            data-kb="infectionControl.worklist.closedWindow"
            message={t("infectionControl.worklist.closedWindow", {
              count: filters.closedDays,
            })}
          />
        )}

        {isLimited && (
          <Alert
            className="list-alert"
            type="warning"
            showIcon
            message={t("infectionControl.worklist.limited", {
              limit: LIST_LIMIT,
            })}
            description={t(
              countLimited
                ? "infectionControl.worklist.limitedHintOver"
                : "infectionControl.worklist.limitedHint",
              { count },
            )}
          />
        )}

        {status === "failed" ? (
          <PageCard>
            <StateBox>
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={t(
                  errorCode === "errors.queryTimeout"
                    ? "infectionControl.worklist.queryTimeout"
                    : "infectionControl.worklist.loadError",
                )}
              />
              <Button icon={<ReloadOutlined />} onClick={load}>
                {t("infectionControl.retry")}
              </Button>
            </StateBox>
          </PageCard>
        ) : isMobile ? (
          <WorklistCards
            admissions={shownList}
            loading={status === "loading" || status === "idle"}
            page={page}
            onPageChange={changePage}
            patientUrl={patientUrl}
            isPast={isPast}
          />
        ) : (
          <PageCard>
            <Table
              data-kb="infectionControl.worklist.list"
              rowKey="admissionNumber"
              columns={columns}
              dataSource={shownList}
              loading={status === "loading" || status === "idle"}
              locale={{ emptyText: t("infectionControl.worklist.empty") }}
              onChange={(_pagination, _filters, sorter, extra) => {
                if (extra.action !== "sort") return;
                const { columnKey, order } =
                  sorter as SorterResult<IFollowedAdmission>;
                changeSort(
                  isScoreOrder(columnKey) && order
                    ? {
                        orderBy: columnKey,
                        orderDirection: order === "descend" ? "desc" : "asc",
                      }
                    : DEFAULT_SORT,
                );
              }}
              // paged in the browser: below the list here, above it next to
              // the list options
              pagination={{
                current: page,
                pageSize: PAGE_SIZE,
                position: ["bottomRight"],
                showSizeChanger: false,
                hideOnSinglePage: true,
                onChange: changePage,
              }}
            />
          </PageCard>
        )}
      </ListBox>
    </>
  );
}
