import { useState } from "react";
import { useTranslation } from "react-i18next";
import { debounce } from "lodash";
import { LoadingOutlined } from "@ant-design/icons";
import { Flex } from "antd";
import type { SelectProps } from "antd";

import { useAppDispatch } from "src/store";
import { Select } from "components/Inputs";
import LoadBox from "components/LoadBox";
import { searchSubstanceClasses } from "features/lists/ListsSlice";
import notification from "components/notification";
import { getErrorMessage } from "utils/errorHandler";

import { IListThunkResult, listThunkParams } from "../listThunk";

// a substance class found by name (GET /substance/class/find)
interface ISubstanceClass {
  id: string;
  name: string;
  parent?: string | null;
}

// a chosen class (labelInValue): its id and name
export interface ISubstanceClassValue {
  value: string;
  label: string;
}

interface IFieldSubstanceClassAutocompleteProps extends Omit<
  SelectProps,
  "value" | "onChange"
> {
  value?: ISubstanceClassValue[];
  onChange: (value: ISubstanceClassValue[]) => void;
}

export function FieldSubstanceClassAutocomplete({
  value,
  onChange,
  ...props
}: IFieldSubstanceClassAutocompleteProps) {
  const dispatch = useAppDispatch();
  const { t } = useTranslation();
  const [options, setOptions] = useState<ISubstanceClass[]>(() =>
    value && value.length
      ? value.map((i) => ({ id: i.value, name: i.label }))
      : [],
  );
  const [loading, setLoading] = useState(false);

  const fetchData = async (value: string) => {
    setLoading(true);

    dispatch(searchSubstanceClasses(listThunkParams({ term: value }))).then(
      (response: IListThunkResult<ISubstanceClass>) => {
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
    if (value.length < 2) return;
    fetchData(value);
  }, 800);

  return (
    <Flex>
      <div style={{ flex: 1, maxWidth: "100%" }} id="class-autocomplete">
        <Select
          labelInValue
          allowClear
          value={value}
          style={{ minWidth: "300px", maxWidth: "100%" }}
          notFoundContent={loading ? <LoadBox /> : null}
          onChange={(value) => onChange(value as ISubstanceClassValue[])}
          placeholder={loading ? "Carregando..." : "Digite para pesquisar"}
          mode="multiple"
          loading={loading}
          // the container is the div above, rendered with this select
          getPopupContainer={() =>
            document.getElementById("class-autocomplete") as HTMLElement
          }
          showSearch={{
            onSearch: (value) => search(value),
            filterOption: false,
            optionFilterProp: ["children"],
            autoClearSearchValue: false,
          }}
          {...props}
        >
          {options.map((option) => (
            <Select.Option value={option.id} key={option.id}>
              {option.parent
                ? `${option.parent} - ${option.name}`
                : option.name}
            </Select.Option>
          ))}
        </Select>
      </div>
      {loading && (
        <div style={{ width: "30px" }}>
          <Flex align="center" justify="center" style={{ height: "100%" }}>
            <LoadingOutlined />
          </Flex>
        </div>
      )}
    </Flex>
  );
}
