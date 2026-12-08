import "styled-components";
import { UserOutlined } from "@ant-design/icons";
import { useFormik } from "formik";
import * as Yup from "yup";
import { useTranslation } from "react-i18next";

import notification from "components/notification";
import Button from "components/Button";
import { Input } from "components/Inputs";
import { useAppDispatch, useAppSelector } from "store/index";
import { forgotPassword } from "../PasswordSlice";

const initialValues = {
  email: "",
};
const validationSchema = Yup.object().shape({
  email: Yup.string()
    .email("Ops! Formato de email inválido.")
    .required("Você se esqueceu de inserir o seu email."),
});

export function ForgotPassword() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const isSaving = useAppSelector(
    (state) => state.password.forgotPassword.status === "loading",
  );

  const {
    values,
    errors,
    touched,
    handleChange,
    handleBlur,
    handleSubmit,
    resetForm,
  } = useFormik({
    initialValues,
    validationSchema,
    onSubmit: async (values) => {
      const action = await dispatch(forgotPassword(values.email));

      if (forgotPassword.rejected.match(action)) {
        const err = action.payload;
        console.error(err);
        notification.error({
          message: t("error.title"),
          description:
            (typeof err === "object" && err?.message) || t("error.description"),
        });
        return;
      }

      notification.success({
        message: `Se o e-mail existir na plataforma, será enviado para ${action.payload} as instruções para alterar a senha`,
      });
      resetForm();
    },
  });

  return (
    <>
      <Input
        placeholder={t("login.email")}
        prefix={<UserOutlined />}
        name="email"
        type="email"
        value={values.email}
        onBlur={handleBlur}
        onChange={handleChange}
        status={errors.email && touched.email ? "error" : ""}
        size="large"
        className="input"
      />

      <Button
        type="primary"
        block
        onClick={() => handleSubmit()}
        loading={isSaving}
        disabled={isSaving}
        size="large"
      >
        {t("actions.send")}
      </Button>
    </>
  );
}
