import { useDeferredValue, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Affix,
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
import { ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import dayjs from "dayjs";

import { useAppDispatch, useAppSelector } from "src/store";
import PatientNameCache from "components/PatientName/PatientNameCache";
import { InfectionControlStatusEnum } from "models/InfectionControlEnum";
import Permission from "models/Permission";
import PermissionService from "services/PermissionService";
import { formatDate, formatDateTime } from "utils/date";
import { formatAge } from "utils/transformers/utils";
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
  sortToParam,
  WorklistColumn,
  IWorklistSort,
} from "../worklistPreferences";
import { awareScoreColor, globalScoreColor } from "../scoreColors";
import { describePending } from "../followUp";
import { Header, StateBox } from "../InfectionControl/InfectionControl.style";
import { InfectionControlSettings } from "../InfectionControlSettings/InfectionControlSettings";
import { WorklistBackfill } from "./WorklistBackfill/WorklistBackfill";
import { WorklistCards } from "./WorklistCards/WorklistCards";
import { WorklistColumns } from "./WorklistColumns/WorklistColumns";
import { WorklistSort } from "./WorklistSort/WorklistSort";
import { WorklistFilter } from "./WorklistFilter/WorklistFilter";
import { ScoreBadge } from "./ScoreBadge/ScoreBadge";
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
 * /controle-infeccao: the patients the infection control follows, by default
 * the highest AWaRe score first, then the ones pending longest (the order
 * chosen in "Priorizar por", the only place it changes), with why they are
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
  const [affixed, setAffixed] = useState(false);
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
      order: sortToParam(value),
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

  // the AWaRe group the score's color stands for
  const awareLevelHint = (level: number | null) =>
    level
      ? t("infectionControl.worklist.awareScoreLevel", {
          group: t(`culture.awareLevel.${level}`),
        })
      : undefined;

  const isShown = (column: WorklistColumn) => !hiddenColumns.includes(column);

  // how long ago, short: the full date is one hover away
  const since = (date: string) => {
    const minutes = Math.max(now.diff(dayjs(date), "minute"), 0);
    if (minutes < 60)
      return t("infectionControl.worklist.sinceMinutes", { count: minutes });
    const hours = Math.floor(minutes / 60);
    if (hours < 48)
      return t("infectionControl.worklist.sinceHours", { count: hours });
    return t("infectionControl.worklist.sinceDays", {
      count: Math.floor(hours / 24),
    });
  };

  // a few columns, each grouping what goes together, so nothing wraps into
  // a narrow column: the patient with the admission and where they are, the
  // two deadlines together
  const allColumns: ColumnsType<IFollowedAdmission> = [
    // the scores first; ordered only by "Priorizar por", not by the headers
    {
      title: (
        <Tooltip title={t("infectionControl.worklist.globalScoreHint")}>
          {t("infectionControl.worklist.globalScoreShort")}
        </Tooltip>
      ),
      key: "globalScore",
      align: "center",
      width: 80,
      render: (_, admission) => (
        <ScoreBadge value={admission.globalScore} color={globalScoreColor} />
      ),
    },
    {
      title: (
        <Tooltip title={t("infectionControl.worklist.awareScoreHint")}>
          {t("infectionControl.worklist.awareScoreShort")}
        </Tooltip>
      ),
      key: "awareScore",
      align: "center",
      width: 80,
      render: (_, admission) => (
        <ScoreBadge
          value={admission.awareScore}
          color={() => awareScoreColor(admission.awareScoreLevel)}
          hint={awareLevelHint(admission.awareScoreLevel)}
        />
      ),
    },
    {
      title: t("infectionControl.worklist.patient"),
      key: "patient",
      render: (_, admission) => (
        <>
          <div className="patient-name">
            {admission.idPatient ? (
              <PatientNameCache idPatient={admission.idPatient} />
            ) : (
              "-"
            )}
          </div>
          {/* what a column of its own shows is left out here */}
          <div className="muted">
            {[
              !isShown("admission") && (
                <a
                  key="admission"
                  href={patientUrl(admission)}
                  target="_blank"
                  rel="noreferrer"
                  onClick={trackOpenPatient}
                >
                  {admission.admissionNumber}
                </a>
              ),
              !isShown("department") && admission.department,
              !isShown("bed") &&
                admission.bed &&
                `${t("infectionControl.worklist.bed")} ${admission.bed}`,
            ]
              .filter(Boolean)
              .flatMap((part, index) => (index ? [" · ", part] : [part]))}
          </div>
        </>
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
      render: (_, admission) => admission.department ?? "-",
    },
    {
      title: t("infectionControl.worklist.bed"),
      key: "bed",
      render: (_, admission) => admission.bed ?? "-",
    },
    {
      title: t("infectionControl.worklist.age"),
      key: "age",
      render: (_, admission) =>
        admission.birthdate ? formatAge(admission.birthdate) : "-",
    },
    {
      title: t("infectionControl.worklist.admissionDate"),
      key: "admissionDate",
      render: (_, admission) =>
        admission.admissionDate ? formatDate(admission.admissionDate) : "-",
    },
    {
      title: t("infectionControl.worklist.status"),
      key: "status",
      width: 130,
      render: (_, admission) => (
        <>
          <Tag color={InfectionControlStatusEnum.getColor(admission.status)}>
            {t(`infectionControl.followUp.status.${admission.status}`)}
          </Tag>
          <Tooltip
            title={t("infectionControl.followUp.since", {
              date: formatDateTime(admission.statusDate),
            })}
          >
            <div className="muted status-since">
              {since(admission.statusDate)}
            </div>
          </Tooltip>
        </>
      ),
    },
    {
      title: t("infectionControl.worklist.statusDate"),
      key: "statusDate",
      render: (_, admission) => formatDateTime(admission.statusDate),
    },
    {
      title: t("infectionControl.worklist.pendings"),
      key: "pendings",
      render: (_, admission) => {
        if (admission.pendings.length === 0) return "-";
        const [first, ...others] = admission.pendings.map((pending) =>
          describePending(pending, {}, t),
        );
        // the first one in the row, every one a hover away
        return (
          <div className="pending-cell">
            <span className="pendings-first">{first}</span>
            {others.length > 0 && (
              <Tooltip
                title={
                  <ul style={{ margin: 0, paddingLeft: 16 }}>
                    {[first, ...others].map((text, index) => (
                      <li key={index}>{text}</li>
                    ))}
                  </ul>
                }
              >
                <Tag className="pendings-more">+{others.length}</Tag>
              </Tooltip>
            )}
          </div>
        );
      },
    },
    {
      title: t("infectionControl.worklist.deadlines"),
      key: "deadlines",
      width: 150,
      render: (_, admission) =>
        !admission.nextReviewDate && !admission.earliestValidUntil ? (
          "-"
        ) : (
          <div className="deadlines">
            {(
              [
                ["deadlineReview", "nextReview", admission.nextReviewDate],
                ["deadlineValidity", "validity", admission.earliestValidUntil],
              ] as const
            ).map(
              ([label, hint, date]) =>
                date && (
                  <Tooltip
                    key={label}
                    title={t(`infectionControl.worklist.${hint}`)}
                  >
                    <div>
                      <span className="muted">
                        {t(`infectionControl.worklist.${label}`)}
                      </span>{" "}
                      <span className={isPast(date) ? "overdue" : ""}>
                        {formatDate(date)}
                      </span>
                    </div>
                  </Tooltip>
                ),
            )}
          </div>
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

  const listInfo = (
    <ListInfo
      data-kb="infectionControl.worklist.search"
      className={affixed && !isMobile ? "affixed" : ""}
    >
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
          <WorklistColumns hidden={hiddenColumns} onChange={changeColumns} />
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
        {/* the order, search and pages stay in sight while the list scrolls;
            not on phones, where the row wraps into half the screen */}
        {isMobile ? (
          listInfo
        ) : (
          <Affix offsetTop={0} onChange={(value) => setAffixed(!!value)}>
            {listInfo}
          </Affix>
        )}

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
