import type { TableColumnsType } from "antd";

import type { IMostFrequentExam } from "../ExamSlice";

export interface IMostFrequentRow extends IMostFrequentExam {
  key: string;
}

export const mostFrequentColumns = (): TableColumnsType<IMostFrequentRow> => {
  return [
    {
      title: "Exame",
      dataIndex: "type",
      align: "left",
      render: (_entry, record) => {
        return record.type;
      },
    },
    {
      title: "Quantidade",
      dataIndex: "count",
      render: (_entry, record) => {
        return record.count;
      },
    },
    {
      title: "Resultado mínimo",
      dataIndex: "min",
      render: (_entry, record) => {
        return record.min;
      },
    },
    {
      title: "Resultado máximo",
      dataIndex: "max",
      render: (_entry, record) => {
        return record.max;
      },
    },
  ];
};
