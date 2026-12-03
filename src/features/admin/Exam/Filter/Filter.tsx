import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { useAppDispatch, useAppSelector } from "src/store";
import AdvancedFilter from "components/AdvancedFilter";
import notification from "components/notification";
import { MainFilters } from "./MainFilters";
import { listExams, reset, IListExamsParams } from "../ExamSlice";

// the autoRefreshToken middleware returns a plain Promise of the thunk action
type ListExamsAction = Awaited<ReturnType<ReturnType<typeof listExams>>>;

export function Filter() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const isFetching =
    useAppSelector((state) => state.admin.exam.exams.status) === "loading";
  const initialValues: IListExamsParams = {
    idSegment: 1,
  };

  useEffect(() => {
    dispatch(listExams({ ...initialValues })).then(
      (response: ListExamsAction) => {
        if (listExams.rejected.match(response)) {
          notification.error({
            message: t("error.title"),
            description: t("error.description"),
          });
        }
      },
    );

    return () => {
      dispatch(reset());
    };
  }, []); //eslint-disable-line

  const search = (params: IListExamsParams) => {
    dispatch(listExams(params)).then((response: ListExamsAction) => {
      if (listExams.rejected.match(response)) {
        notification.error({
          message: t("error.title"),
          description: t("error.description"),
        });
      }
    });
  };

  return (
    <AdvancedFilter
      initialValues={initialValues}
      mainFilters={<MainFilters />}
      secondaryFilters={null}
      onSearch={search}
      onChangeValues={null}
      loading={isFetching}
      skipFilterList={["idSegment"]}
      memoryType={null}
    />
  );
}
