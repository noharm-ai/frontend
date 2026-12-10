import { useContext, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Tag } from "antd";

import { useAppDispatch, useAppSelector } from "src/store";
import { Select } from "components/Inputs";
import Heading from "components/Heading";
import { Col } from "components/Grid";
import { AdvancedFilterContext } from "components/AdvancedFilter";
import { getSegmentDepartments } from "features/lists/ListsSlice";
import { getUniqBy } from "utils/report";
import { getErrorMessage } from "utils/errorHandler";
import notification from "components/notification";
import { InfectionControlStatusEnum } from "models/InfectionControlEnum";

import { StatusChips } from "./MainFilters.style";

// each status with the class that tints its chip
const STATUSES = [
  { value: InfectionControlStatusEnum.PENDING, className: "pending" },
  { value: InfectionControlStatusEnum.REVISED, className: "revised" },
  { value: InfectionControlStatusEnum.CLOSED, className: "closed" },
];

interface ISegmentDepartment {
  idDepartment: number;
  idSegment: number;
  label: string;
}

interface ISegment {
  id: number | string;
  description: string;
}

/** Status, segment and department, always in sight */
export function MainFilters() {
  const dispatch = useAppDispatch();
  const { t } = useTranslation();
  const { values, setFieldValue } = useContext(AdvancedFilterContext) as any;

  const departments = useAppSelector(
    (state: any) => state.lists.getSegmentDepartments,
  );
  // loaded at login
  const segments: ISegment[] = useAppSelector(
    (state: any) => state.segments.list ?? [],
  );

  // the departments of the chosen segments, all of them with none chosen
  const departmentsOf = (idSegment: number[]): ISegmentDepartment[] =>
    getUniqBy(
      (departments.list as ISegmentDepartment[]).filter(
        (d) => !idSegment.length || idSegment.includes(d.idSegment),
      ),
      "idDepartment",
    );

  // the departments are fetched only when needed: when the user opens the
  // department filter, or when the filter holds departments (the filters of
  // the last visit, a saved filter applied), so the chosen ones show their
  // names. Fetched once per visit to the worklist, as before: the list
  // another screen left in the store is shown meanwhile, but a department
  // created or moved since, or a list a request sent before a schema switch
  // left behind, is replaced. A failed fetch is reported, and tried again on
  // the next open or when the chosen departments change
  const fetchedHere = useRef(false);
  const loadDepartments = () => {
    if (fetchedHere.current && departments.status !== "failed") return;
    fetchedHere.current = true;
    dispatch(getSegmentDepartments()).then((response: unknown) => {
      if (getSegmentDepartments.rejected.match(response)) {
        notification.error({ message: getErrorMessage(response, t) });
      }
    });
  };

  const chosenDepartments = (values.idDepartment ?? []).join(",");
  useEffect(() => {
    if (chosenDepartments) loadDepartments();
  }, [chosenDepartments]); // eslint-disable-line react-hooks/exhaustive-deps

  // the chosen departments that belong to the chosen segments
  const departmentsIn = (idSegment: number[], idDepartment: number[]) => {
    const available = departmentsOf(idSegment).map((d) => d.idDepartment);
    return idDepartment.filter((id) => available.includes(id));
  };

  // a department left out of the chosen segments is dropped from the filter;
  // with no departments known yet none is dropped (it would drop them all),
  // the effect below does it once they arrive
  const handleSegmentChange = (idSegment: number[]) => {
    const known =
      departments.status === "succeeded" || departments.list.length > 0;
    setFieldValue({
      idSegment,
      idDepartment: known
        ? departmentsIn(idSegment, values.idDepartment ?? [])
        : values.idDepartment,
    });
  };

  // the segments changed while the departments loaded: drop, now they are
  // known, the ones left out of the chosen segments
  useEffect(() => {
    if (departments.status !== "succeeded") return;
    const chosen: number[] = values.idDepartment ?? [];
    const kept = departmentsIn(values.idSegment ?? [], chosen);
    if (kept.length !== chosen.length) setFieldValue({ idDepartment: kept });
  }, [departments.status]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {/* as wide as the chips, so the selects follow right after them */}
      <Col xs={24} md={{ flex: "none" }}>
        <Heading
          {...({ as: "label", id: "status-label", $size: "14px" } as any)}
        >
          {t("infectionControl.worklist.status")}:
        </Heading>
        {/* every status in sight, a click away; none checked lists them all */}
        <StatusChips>
          <Tag.CheckableTagGroup
            id="status"
            role="group"
            aria-labelledby="status-label"
            className="status-chips"
            multiple
            value={values.status ?? []}
            onChange={(status) => setFieldValue({ status })}
            options={STATUSES.map(({ value, className }) => ({
              value,
              className,
              label: (
                <>
                  <span className="status-dot" aria-hidden />
                  {t(`infectionControl.followUp.status.${value}`)}
                </>
              ),
            }))}
          />
        </StatusChips>
      </Col>
      <Col xs={24} md={{ flex: "1 1 180px" }}>
        <Heading
          {...({ as: "label", htmlFor: "segments", $size: "14px" } as any)}
        >
          {t("infectionControl.worklist.filters.segment")}:
        </Heading>
        <Select
          id="segments"
          style={{ width: "100%" }}
          mode="multiple"
          allowClear
          maxTagCount="responsive"
          optionFilterProp="children"
          placeholder={t(
            "infectionControl.worklist.filters.segmentPlaceholder",
          )}
          value={values.idSegment ?? []}
          onChange={(idSegment) => handleSegmentChange(idSegment as number[])}
        >
          {segments.map(({ id, description }) => (
            <Select.Option key={id} value={Number(id)}>
              {description}
            </Select.Option>
          ))}
        </Select>
      </Col>
      <Col xs={24} md={{ flex: "1 1 180px" }}>
        <Heading
          {...({ as: "label", htmlFor: "departments", $size: "14px" } as any)}
        >
          {t("screeningList.labelDepartment")}:
        </Heading>
        <Select
          id="departments"
          style={{ width: "100%" }}
          mode="multiple"
          allowClear
          maxTagCount="responsive"
          optionFilterProp="children"
          autoClearSearchValue={false}
          placeholder={t("screeningList.labelDepartmentPlaceholder")}
          loading={departments.status === "loading"}
          onOpenChange={(open: boolean) => open && loadDepartments()}
          value={values.idDepartment}
          onChange={(idDepartment: any) => setFieldValue({ idDepartment })}
        >
          {departmentsOf(values.idSegment ?? []).map(
            ({ idDepartment, idSegment, label }) => (
              <Select.Option
                key={`${idSegment}-${idDepartment}`}
                value={idDepartment}
              >
                {label}
              </Select.Option>
            ),
          )}
        </Select>
      </Col>
    </>
  );
}
