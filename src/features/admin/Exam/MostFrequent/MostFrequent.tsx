import { useEffect, useState } from "react";
import type { ChangeEvent, Key } from "react";
import { Formik } from "formik";
import type { TableColumnsType } from "antd";
import type { TableRowSelection } from "antd/es/table/interface";
import * as Yup from "yup";
import { useTranslation } from "react-i18next";

import notification from "components/notification";
import Heading from "components/Heading";
import DefaultModal from "components/Modal";
import { ExpandableTable } from "components/Table";
import Empty from "components/Empty";
import { Input, Select } from "components/Inputs";
import { getErrorMessage } from "utils/errorHandler";
import { Form } from "styles/Form.style";
import { useAppDispatch, useAppSelector } from "src/store";

import { fetchMostFrequent, addMostFrequent } from "../ExamSlice";
import { mostFrequentColumns, IMostFrequentRow } from "./columns";
import { FilterContainer } from "./MostFrequent.style";

interface IMostFrequentProps {
  open: boolean;
  setOpen: (open: boolean) => void;
}

interface IMostFrequentValues {
  selectedKeys: Key[];
  selectedExams: IMostFrequentRow[];
  idSegment: number | null;
}

interface IFilter {
  type: string | null;
}

export function MostFrequent({ open, setOpen }: IMostFrequentProps) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const segmentList = useAppSelector((state) => state.segments.list);
  const exams = useAppSelector(
    (state) => state.admin.exam.fetchMostFrequent.list,
  );
  const fetchStatus = useAppSelector(
    (state) => state.admin.exam.fetchMostFrequent.status,
  );
  const saveStatus = useAppSelector(
    (state) => state.admin.exam.addMostFrequent.status,
  );

  const [filter, setFilter] = useState<IFilter>({
    type: null,
  });

  useEffect(() => {
    if (open) {
      dispatch(fetchMostFrequent()).then((response: unknown) => {
        if (fetchMostFrequent.rejected.match(response)) {
          notification.error({
            message: getErrorMessage(response, t),
          });
        }
      });
    }
  }, [open, dispatch, t]);

  const validationSchema = Yup.object().shape({
    idSegment: Yup.string().nullable().required(t("validation.requiredField")),
    selectedExams: Yup.array().min(1, "Selecione ao menos um exame"),
  });

  const initialValues: IMostFrequentValues = {
    selectedKeys: [],
    selectedExams: [],
    idSegment: null,
  };

  const filterList = () => {
    if (!exams) return [];

    return exams.filter((i) => {
      let show = true;

      if (filter.type) {
        const type = filter.type;
        show = show && i.type.toLowerCase().includes(type.toLowerCase());
      }

      return show;
    });
  };

  const onSave = (params: IMostFrequentValues) => {
    const save = () => {
      const payload = {
        idSegment: params.idSegment,
        examTypes: params.selectedExams.map((e) => e.type),
      };

      dispatch(addMostFrequent(payload)).then((response: unknown) => {
        if (addMostFrequent.rejected.match(response)) {
          notification.error({
            message: getErrorMessage(response, t),
          });
        } else {
          notification.success({
            message: "Exames inseridos com sucesso!",
            description:
              "Recarregue a página para ver os resultados. Os exames inseridos estão inativos. Eles devem ser configurados antes de ativar.",
          });
          setOpen(false);
        }
      });
    };

    DefaultModal.confirm({
      title: "Confirma a inclusao dos exames selecionados?",
      content: (
        <>
          <p>
            <strong>{params.selectedKeys.length}</strong> exames selecionados
          </p>
        </>
      ),
      onOk: save,
      okText: "Confirmar",
      cancelText: "Cancelar",
      width: 500,
    });
  };

  const onCancel = () => {
    setOpen(false);
    setFilter({
      type: null,
    });
  };

  const getDatasource = (): IMostFrequentRow[] => {
    return filterList().map((d) => ({
      key: `${d.type}`,
      ...d,
    }));
  };

  const rowSelection = (
    selected: Key[],
    setFieldValue: (field: string, value: unknown) => unknown,
    // components/Table is still JS, so it types its rows as unknown
  ): TableRowSelection<unknown> => ({
    type: "checkbox",
    selectedRowKeys: selected,
    preserveSelectedRowKeys: true,
    onChange: (selectedRowKeys, selectedRows) => {
      setFieldValue("selectedKeys", selectedRowKeys);
      setFieldValue("selectedExams", selectedRows);
    },
  });

  if (!open) {
    return null;
  }

  return (
    <Formik
      enableReinitialize
      onSubmit={onSave}
      initialValues={initialValues}
      validationSchema={validationSchema}
    >
      {({ handleSubmit, values, setFieldValue, errors, touched }) => (
        <DefaultModal
          open={open}
          width={"60vw"}
          centered
          destroyOnHidden
          onCancel={onCancel}
          onOk={() => handleSubmit()}
          okText="Adicionar Exames"
          cancelText={t("actions.cancel")}
          confirmLoading={saveStatus === "loading"}
          okButtonProps={{
            disabled: saveStatus === "loading",
          }}
          cancelButtonProps={{
            disabled: saveStatus === "loading",
          }}
          maskClosable={false}
        >
          <header>
            <Heading style={{ fontSize: "20px" }}>
              Exames Mais Frequentes
            </Heading>
          </header>

          <Form onSubmit={handleSubmit}>
            <FilterContainer>
              <div className="info">
                {values.selectedKeys.length} exames selecionados
              </div>
              <div>
                <Input
                  style={{ width: 300 }}
                  placeholder="Procurar por exame"
                  allowClear
                  onChange={(ev: ChangeEvent<HTMLInputElement>) =>
                    setFilter({
                      ...filter,
                      ...{ type: ev.target.value },
                    })
                  }
                />
              </div>
            </FilterContainer>

            {errors.selectedExams && touched.selectedExams && (
              <div className="form-error">{String(errors.selectedExams)}</div>
            )}

            <ExpandableTable
              rowSelection={rowSelection(values.selectedKeys, setFieldValue)}
              columns={mostFrequentColumns() as TableColumnsType<unknown>}
              loading={fetchStatus === "loading"}
              locale={{
                emptyText: (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="Nenhum departamento encontrado."
                  />
                ),
              }}
              dataSource={fetchStatus !== "loading" ? getDatasource() : []}
              showSorterTooltip={false}
            />

            <div
              className={`form-row ${
                errors.idSegment && touched.idSegment ? "error" : ""
              }`}
            >
              <div className="form-label">
                <label>Segmento destino:</label>
              </div>
              <div className="form-input">
                <Select
                  onChange={(value) => setFieldValue("idSegment", value)}
                  value={values.idSegment}
                  status={
                    errors.idSegment && touched.idSegment ? "error" : undefined
                  }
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
          </Form>
        </DefaultModal>
      )}
    </Formik>
  );
}
