import { useContext } from "react";
import { useTranslation } from "react-i18next";

import { useAppSelector } from "src/store";
import { Select } from "components/Inputs";
import Heading from "components/Heading";
import { Col } from "components/Grid";
import { AdvancedFilterContext } from "components/AdvancedFilter";
import type { IListExamsParams } from "../ExamSlice";

// what components/AdvancedFilter (still JS) hands its filters through context
interface FilterContextValue {
  values: IListExamsParams;
  setFieldValue: (values: Partial<IListExamsParams>) => void;
}

export function MainFilters() {
  const { t } = useTranslation();
  const segments = useAppSelector((state) => state.segments.list);
  const { values, setFieldValue } = useContext(
    AdvancedFilterContext,
  ) as FilterContextValue;

  return (
    <>
      <Col md={6}>
        <Heading as="label" htmlFor="segments" $size="16px">
          {t("screeningList.segment")}:
        </Heading>
        <Select
          id="idSegment"
          style={{ width: "100%" }}
          placeholder="Selecione um segmento..."
          value={values.idSegment}
          onChange={(val) =>
            setFieldValue({ idSegment: val as number | string })
          }
          showSearch
        >
          {segments.map(({ id, description: text }) => (
            <Select.Option key={id} value={id}>
              {text}
            </Select.Option>
          ))}
        </Select>
      </Col>
    </>
  );
}
