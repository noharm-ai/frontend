import { useState } from "react";
import { useTranslation } from "react-i18next";
import { debounce } from "lodash";
import type { SelectProps } from "antd";

import { useAppDispatch } from "src/store";
import { Select } from "components/Inputs";
import LoadBox from "components/LoadBox";
import { searchSubstances } from "features/lists/ListsSlice";
import notification from "components/notification";
import { getErrorMessage } from "utils/errorHandler";

import { IListThunkResult, listThunkParams } from "../listThunk";

// a substance found by name (GET /substance/find)
interface ISubstance {
  sctid: string;
  name: string;
}

// a chosen substance (labelInValue): its sctid and name
export interface ISubstanceValue {
  value: string | number;
  label: string;
}

// TODO(ts): the options seeded from `value` carry `id`, not `sctid`, so they
// render without a value until the first search; kept as it was (typing only)
type SubstanceOption = ISubstance | { id: string | number; name: string };

// V lets a caller keep its own shape for the chosen substances
interface IFieldSubstanceAutocompleteProps<
  V extends ISubstanceValue,
> extends Omit<SelectProps, "value" | "onChange"> {
  value?: V[];
  onChange: (value: V[]) => void;
}

export function FieldSubstanceAutocomplete<
  V extends ISubstanceValue = ISubstanceValue,
>({ value, onChange, ...props }: IFieldSubstanceAutocompleteProps<V>) {
  const dispatch = useAppDispatch();
  const { t } = useTranslation();
  const [options, setOptions] = useState<SubstanceOption[]>(() =>
    value && value.length
      ? value.map((i) => ({ id: i.value, name: i.label }))
      : [],
  );
  const [loading, setLoading] = useState(false);

  const fetchData = async (value: string) => {
    setLoading(true);

    dispatch(searchSubstances(listThunkParams({ term: value }))).then(
      (response: IListThunkResult<ISubstance>) => {
        setLoading(false);

        if (response.error) {
          notification.error({
            message: getErrorMessage(response, t),
          });
        } else {
          const { data } = response.payload;
          if (data.length) {
            setOptions(data);
          }
        }
      },
    );
  };

  const search = debounce((value: string) => {
    if (value.length < 3) return;
    fetchData(value);
  }, 800);

  return (
    <div style={{ position: "relative" }} id="substance-autocomplete">
      <Select
        labelInValue
        allowClear
        value={value}
        style={{ minWidth: "300px" }}
        notFoundContent={loading ? <LoadBox /> : null}
        onChange={(value) => onChange(value as V[])}
        placeholder={loading ? "Carregando..." : "Digite para pesquisar"}
        mode="multiple"
        loading={loading}
        // the container is the div above, rendered with this select
        getPopupContainer={() =>
          document.getElementById("substance-autocomplete") as HTMLElement
        }
        showSearch={{
          onSearch: (value) => search(value),
          filterOption: false,
          optionFilterProp: ["children"],
          autoClearSearchValue: false,
        }}
        {...props}
      >
        {options.map((option) => {
          const sctid = "sctid" in option ? option.sctid : undefined;

          return (
            <Select.Option value={sctid} key={sctid}>
              {option.name}
            </Select.Option>
          );
        })}
      </Select>
    </div>
  );
}
