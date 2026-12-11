import { Formik } from "formik";
import type { ModalProps } from "antd";
import * as Yup from "yup";
import { useTranslation } from "react-i18next";

import notification from "components/notification";
import Heading from "components/Heading";
import DefaultModal from "components/Modal";
import { Select } from "components/Inputs";
import { Form } from "styles/Form.style";
import { getErrorMessage } from "utils/errorHandler";
import { useAppDispatch, useAppSelector } from "src/store";

import { copyExams, ICopyExamsParams } from "../ExamSlice";

interface ICopyExamsProps extends Omit<ModalProps, "open"> {
  open: boolean;
  setOpen: (open: boolean) => void;
}

export function CopyExams({ open, setOpen, ...props }: ICopyExamsProps) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const status = useAppSelector((state) => state.admin.exam.copyExams.status);
  const segmentList = useAppSelector((state) => state.segments.list);

  const validationSchema = Yup.object().shape({
    idSegmentOrigin: Yup.string()
      .nullable()
      .required(t("validation.requiredField")),
    idSegmentDestiny: Yup.string()
      .nullable()
      .required(t("validation.requiredField")),
  });
  const initialValues: ICopyExamsParams = {
    idSegmentOrigin: null,
    idSegmentDestiny: null,
  };

  const onSave = (params: ICopyExamsParams) => {
    dispatch(copyExams(params)).then((response: unknown) => {
      if (copyExams.rejected.match(response)) {
        notification.error({
          message: getErrorMessage(response, t),
        });
      } else if (copyExams.fulfilled.match(response)) {
        setOpen(false);

        notification.success({
          message: "Exames copiados!",
          description: `${response.payload.data.data} exames inseridos`,
        });
      }
    });
  };

  const onCancel = () => {
    setOpen(false);
  };

  return (
    <Formik
      enableReinitialize
      onSubmit={onSave}
      initialValues={initialValues}
      validationSchema={validationSchema}
    >
      {({ handleSubmit, errors, touched, values, setFieldValue }) => (
        <DefaultModal
          open={open}
          width={500}
          centered
          destroyOnHidden
          onCancel={onCancel}
          onOk={() => handleSubmit()}
          okText="Iniciar cópia"
          cancelText={t("actions.cancel")}
          confirmLoading={status === "loading"}
          okButtonProps={{
            disabled: status === "loading",
          }}
          cancelButtonProps={{
            disabled: status === "loading",
          }}
          {...props}
        >
          <header>
            <Heading $margin="0 0 11px">Copiar Exames</Heading>
          </header>

          <Form onSubmit={handleSubmit}>
            <p>
              Esta ação copia a configuração de exames entre o segmento{" "}
              <strong>origem</strong> e o segmento <strong>destino</strong>.
            </p>
            <p>
              Caso o destino já possua exames configurados, serão apenas
              acrescentados os novos exames que existirem na origem.
            </p>
            <div
              className={`form-row ${
                errors.idSegmentOrigin && touched.idSegmentOrigin ? "error" : ""
              }`}
            >
              <div className="form-label">
                <label>Segmento origem:</label>
              </div>
              <div className="form-input">
                <Select
                  onChange={(value) => setFieldValue("idSegmentOrigin", value)}
                  value={values.idSegmentOrigin}
                  status={
                    errors.idSegmentOrigin && touched.idSegmentOrigin
                      ? "error"
                      : undefined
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
              {errors.idSegmentOrigin && touched.idSegmentOrigin && (
                <div className="form-error">{errors.idSegmentOrigin}</div>
              )}
            </div>

            <div
              className={`form-row ${
                errors.idSegmentOrigin && touched.idSegmentOrigin ? "error" : ""
              }`}
            >
              <div className="form-label">
                <label>Segmento destino:</label>
              </div>
              <div className="form-input">
                <Select
                  onChange={(value) => setFieldValue("idSegmentDestiny", value)}
                  value={values.idSegmentDestiny}
                  status={
                    errors.idSegmentDestiny && touched.idSegmentDestiny
                      ? "error"
                      : undefined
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
              {errors.idSegmentDestiny && touched.idSegmentDestiny && (
                <div className="form-error">{errors.idSegmentDestiny}</div>
              )}
            </div>
          </Form>
        </DefaultModal>
      )}
    </Formik>
  );
}
