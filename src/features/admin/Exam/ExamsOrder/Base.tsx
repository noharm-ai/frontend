import { useEffect } from "react";
import { useFormikContext } from "formik";
import type { FormikErrors, FormikTouched } from "formik";

import { Select } from "components/Inputs";
import { useAppDispatch, useAppSelector } from "src/store";
import { listExamsOrder, IAdminExam } from "../ExamSlice";

/** Slot name (`exam0`…`exam19`) → exam type shown in that position. */
type ExamSlots = Record<string, string | null>;

export interface IExamsOrderValues {
  idSegment: number | null;
  exams: ExamSlots;
  // kept in the values so reopening the modal reinitializes the form
  open: boolean;
}

export function ExamsOrderBase() {
  const dispatch = useAppDispatch();
  const { values, setFieldValue, errors, touched } =
    useFormikContext<IExamsOrderValues>();
  const list = useAppSelector((state) => state.admin.exam.setExamsOrder.list);
  const listLoading = useAppSelector(
    (state) => state.admin.exam.setExamsOrder.status === "loading",
  );
  const segmentList = useAppSelector((state) => state.segments.list);

  useEffect(() => {
    if (values.idSegment) {
      dispatch(listExamsOrder({ idSegment: values.idSegment })).then(
        (response: unknown) => {
          // a failed list leaves the slots as they are
          if (!listExamsOrder.fulfilled.match(response)) return;

          const examList = [...response.payload.data.data].sort((a, b) => {
            const v1 = a.order ?? 99;
            const v2 = b.order ?? 99;
            return v1 - v2;
          });

          Object.keys(values.exams).forEach((e, idx) => {
            setFieldValue(`exams.${e}`, examList[idx]?.type ?? "");
          });
        },
      );
    }
  }, [values.idSegment]); //eslint-disable-line

  const setExam = (attr: string, value: string | null) => {
    Object.keys(values.exams).forEach((e) => {
      if (values.exams[e] === value) {
        setFieldValue(`exams.${e}`, null);
      }
    });

    setFieldValue(`exams.${attr}`, value);
  };

  return (
    <>
      <div
        className={`form-row ${
          errors.idSegment && touched.idSegment ? "error" : ""
        }`}
      >
        <div className="form-label">
          <label>Segmento:</label>
        </div>
        <div className="form-input">
          <Select
            onChange={(value) => setFieldValue("idSegment", value)}
            value={values.idSegment}
            status={errors.idSegment && touched.idSegment ? "error" : undefined}
            placeholder="Selecione o segmento"
            optionFilterProp="children"
            showSearch
            autoFocus
            allowClear
          >
            {segmentList.map(({ id, description: text }) => (
              <Select.Option key={id} value={id}>
                {text}
              </Select.Option>
            ))}
          </Select>
        </div>
        {errors.idSegment && touched.idSegment && (
          <div className="form-error">{errors.idSegment}</div>
        )}
      </div>

      {values.idSegment && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "50% 50%",
            columnGap: "20px",
            background: "#fafafa",
            borderRadius: "8px",
            padding: "10px",
            marginTop: "20px",
          }}
        >
          {Object.keys(values.exams).map((e, idx) => (
            <ExamField
              key={e}
              errors={errors}
              touched={touched}
              values={values}
              listLoading={listLoading}
              list={list}
              idx={idx}
              e={e}
              setExam={setExam}
            />
          ))}
        </div>
      )}
    </>
  );
}

interface IExamFieldProps {
  errors: FormikErrors<IExamsOrderValues>;
  touched: FormikTouched<IExamsOrderValues>;
  values: IExamsOrderValues;
  listLoading: boolean;
  list: IAdminExam[];
  idx: number;
  e: string;
  setExam: (attr: string, value: string | null) => void;
}

function ExamField({
  errors,
  touched,
  values,
  listLoading,
  list,
  idx,
  e,
  setExam,
}: IExamFieldProps) {
  const examErrors = errors.exams as FormikErrors<ExamSlots> | undefined;
  const examTouched = touched.exams as FormikTouched<ExamSlots> | undefined;
  const error = examErrors?.[e] && examTouched?.[e] ? examErrors[e] : null;

  return (
    <div
      className={`form-row ${error ? "error" : ""}`}
      style={{ marginTop: "15px" }}
    >
      <div className="form-input">
        <Select
          onChange={(value) =>
            setExam(e, typeof value === "string" ? value : "")
          }
          value={values.exams[e]}
          status={error ? "error" : undefined}
          loading={listLoading}
          optionFilterProp="children"
          showSearch
          autoFocus
          allowClear
          prefix={`${idx + 1})`}
        >
          {list.map((item) => (
            <Select.Option key={item.type} value={item.type}>
              {item.name} ({item.type})
            </Select.Option>
          ))}
        </Select>
      </div>
      {error && <div className="form-error">{error}</div>}
    </div>
  );
}
