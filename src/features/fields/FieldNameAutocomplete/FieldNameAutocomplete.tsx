import { useState } from "react";
import { useTranslation } from "react-i18next";
import { debounce } from "lodash";
import { Spin, Flex, Tag } from "antd";
import type { SelectProps } from "antd";

import { useAppDispatch } from "src/store";
import { Select } from "components/Inputs";
import LoadBox from "components/LoadBox";
import { searchNames } from "features/lists/ListsSlice";
import notification from "components/notification";
import { getErrorMessage } from "utils/errorHandler";
import { formatCpf } from "utils/number";
import { formatDate } from "utils/date";
import { FeatureService } from "services/FeatureService";
import Feature from "models/Feature";

import { IListThunkResult, listThunkParams } from "../listThunk";

// a patient found by name (GET /names/search/:term)
interface IPatientName {
  idPatient: number;
  name: string;
  birthdate?: string | null;
  number?: string | null;
}

// one id in single mode, a list of ids in the default multiple mode
type PatientValue = number | number[];

interface IFieldNameAutocompleteProps extends Omit<
  SelectProps,
  "value" | "onChange" | "mode"
> {
  value?: PatientValue;
  onChange: (value: PatientValue) => void;
  // multiple by default; an empty string asks for a single patient
  mode?: SelectProps["mode"] | "";
}

export function FieldNameAutocomplete({
  value,
  onChange,
  mode,
  ...props
}: IFieldNameAutocompleteProps) {
  const dispatch = useAppDispatch();
  const { t } = useTranslation();
  const [options, setOptions] = useState<IPatientName[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchData = async (value: string) => {
    setLoading(true);

    dispatch(searchNames(listThunkParams({ term: value }))).then(
      (response: IListThunkResult<IPatientName>) => {
        setLoading(false);

        if (response.error) {
          notification.error({
            message: getErrorMessage(response, t),
          });
        } else {
          const { data } = response.payload;

          setOptions(data);
        }
      },
    );
  };

  const search = debounce((value: string) => {
    if (value.length < 3) return;
    fetchData(value);
  }, 800);

  return (
    <Flex align="center" gap={10}>
      <Select
        allowClear
        value={value}
        style={{ minWidth: "300px" }}
        notFoundContent={loading ? <LoadBox /> : "Nenhum resultado disponível"}
        onChange={(value) => onChange(value as PatientValue)}
        placeholder={loading ? "Carregando..." : "Digite para pesquisar"}
        mode={(mode ?? "multiple") || undefined}
        loading={loading}
        showSearch={{
          onSearch: (value) => search(value),
          filterOption: false,
          optionFilterProp: ["children"],
          autoClearSearchValue: false,
        }}
        {...props}
      >
        {options.map((option) => (
          <Select.Option value={option.idPatient} key={option.idPatient}>
            {option.name}{" "}
            {option.birthdate ? (
              <Tag style={{ marginLeft: "5px" }} color="blue">
                {formatDate(option.birthdate)}
              </Tag>
            ) : null}
            {option.number ? (
              <Tag style={{ marginLeft: "5px" }}>
                {formatCpf(option.number)}
              </Tag>
            ) : null}
          </Select.Option>
        ))}
        {FeatureService.has(Feature.STAGING_ACCESS) && (
          <Select.Option value={999}>Paciente Teste</Select.Option>
        )}
      </Select>
      <Spin spinning={loading} />
    </Flex>
  );
}
