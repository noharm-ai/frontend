import { EditOutlined, EyeOutlined } from "@ant-design/icons";
import type { TableColumnsType } from "antd";
import type { SortOrder } from "antd/es/table/interface";

import Tag from "components/Tag";
import Tooltip from "components/Tooltip";
import Button from "components/Button";
import { formatDateTime } from "utils/date";
import { canWriteExamConfig } from "../examPermissions";
import type { IAdminExam } from "../ExamSlice";

/** An exam row after toDataSource added the modal opener. */
export interface IExamRow extends IAdminExam {
  showModal: (record: IExamRow) => void;
}

const sortDirections: SortOrder[] = ["descend", "ascend"];

export const examColumns = (): TableColumnsType<IExamRow> => {
  const canWrite = canWriteExamConfig();

  return [
    {
      title: "Segmento",
      ellipsis: true,
      render: (_entry: unknown, record: IExamRow) => {
        return record.segment;
      },
    },
    {
      title: "Tipo",
      dataIndex: "type",
      sortDirections,
      sorter: (a, b) => a.type.localeCompare(b.type),
    },

    {
      title: "Nome",
      dataIndex: "name",
      align: "left",
      sortDirections,
      sorter: (a, b) => a.name.localeCompare(b.name),
    },
    {
      title: "Rótulo",
      align: "left",
      dataIndex: "initials",
      sortDirections,
      sorter: (a, b) => a.initials.localeCompare(b.initials),
    },
    {
      title: "Mínimo",
      dataIndex: "min",
    },
    {
      title: "Máximo",
      dataIndex: "max",
    },
    {
      title: "Referência",
      dataIndex: "ref",
      ellipsis: true,
    },
    {
      title: "Atualizado em",
      sorter: (a, b) => (a.updatedAt ?? "").localeCompare(b.updatedAt ?? ""),
      render: (_entry: unknown, record: IExamRow) =>
        record.updatedAt ? formatDateTime(record.updatedAt) : "--",
    },
    {
      title: "Situação",
      render: (_entry: unknown, record: IExamRow) => (
        <Tag color={record.active ? "green" : undefined}>
          {record.active ? "Ativo" : "Inativo"}
        </Tag>
      ),
    },
    {
      title: "Ações",
      key: "operations",
      width: 70,
      align: "center",
      render: (_text: unknown, record: IExamRow) => {
        return (
          <Tooltip title={canWrite ? "Alterar exame" : "Visualizar exame"}>
            <Button
              type="primary"
              className="gtm-bt-view-exam"
              onClick={() => record.showModal(record)}
              icon={canWrite ? <EditOutlined /> : <EyeOutlined />}
            ></Button>
          </Tooltip>
        );
      },
    },
  ];
};
