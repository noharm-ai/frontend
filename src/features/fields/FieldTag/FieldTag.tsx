import { useTranslation } from "react-i18next";
import { Empty, Spin } from "antd";
import type { SelectProps } from "antd";

import { useAppDispatch, useAppSelector } from "src/store";
import { Select } from "components/Inputs";
import { getTags } from "features/lists/ListsSlice";
import notification from "components/notification";
import { getErrorMessage } from "utils/errorHandler";

import { IListThunkResult, listThunkParams } from "../listThunk";

// a tag of the list (GET /tag/list); tags are chosen by name
interface ITag {
  name: string;
}

interface IFieldTagProps extends Omit<SelectProps, "value" | "onChange"> {
  value?: string[] | null;
  onChange: (value: string[]) => void;
  // the tags of this type are loaded on the first click (TagTypeEnum)
  tagType?: number;
}

export function FieldTag({
  value,
  onChange,
  tagType,
  ...props
}: IFieldTagProps) {
  const dispatch = useAppDispatch();
  const { t } = useTranslation();
  const options: ITag[] = useAppSelector((state) => state.lists.getTags.list);
  const status = useAppSelector((state) => state.lists.getTags.status);

  const fetchTags = () => {
    if (tagType && options.length === 0) {
      dispatch(getTags(listThunkParams({ tagType, active: true }))).then(
        (response: IListThunkResult<ITag>) => {
          if (response.error) {
            notification.error({
              message: getErrorMessage(response, t),
              description: "tags",
            });
          }
        },
      );
    }
  };

  return (
    <Select
      allowClear
      value={value}
      style={{ minWidth: "300px", maxWidth: "100%" }}
      onChange={(value) => onChange(value as string[])}
      mode="multiple"
      loading={status === "loading"}
      placeholder="Selecione os marcadores"
      onClick={fetchTags}
      notFoundContent={status === "loading" ? <Spin size="small" /> : <Empty />}
      showSearch={{
        filterOption: true,
        optionFilterProp: "children",
        autoClearSearchValue: false,
      }}
      {...props}
    >
      {options.map((option) => (
        <Select.Option value={option.name} key={option.name}>
          {option.name}
        </Select.Option>
      ))}
    </Select>
  );
}
