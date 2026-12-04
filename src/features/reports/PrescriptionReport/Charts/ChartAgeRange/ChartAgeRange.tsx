import type {
  DefaultLabelFormatterCallbackParams,
  EChartsOption,
} from "echarts";
import type { PrescriptionChartProps } from "../../prescriptionReportTypes";

import { EChartBase } from "components/EChartBase";

interface CheckedBarDatum {
  value: number;
  total: number;
  percentage: string | number;
}

export function ChartAgeRange({
  reportData,
  isLoading,
}: PrescriptionChartProps) {
  const data = reportData?.ageSummary ? reportData?.ageSummary : [];
  const chartOptions: EChartsOption = {
    tooltip: {
      trigger: "axis",
      axisPointer: {
        type: "shadow",
      },
    },
    legend: {},
    grid: {
      left: "3%",
      right: "3%",
      bottom: "2%",
      containLabel: true,
    },
    yAxis: {
      type: "value",
      boundaryGap: [0, 0.01],
    },
    xAxis: {
      type: "category",
      data: ["0-17", "18-39", "40-59", "60-79", "80+"],
    },
    toolbox: {
      feature: {
        saveAsImage: { title: "Salvar como imagem" },
      },
    },
    series: [
      {
        name: "Prescrições Pendentes",
        type: "bar",
        color: "#ccc",
        stack: "total",
        data: data.map((i) => ({
          value: i.pending,
        })),
      },
      {
        name: "Prescrições Checadas",
        type: "bar",
        color: "#90BF71",
        stack: "total",
        data: data.map((i) => ({
          value: i.checked,
          total: i.total,
          percentage: i.percentage,
        })),
        label: {
          show: true,
          position: "top",
          valueAnimation: true,
          formatter: (params: DefaultLabelFormatterCallbackParams) => {
            const datum = params.data as CheckedBarDatum;
            return `Total: ${datum.total}\nChecados: ${datum.percentage}%`;
          },
        },
      },
    ],
  };

  return (
    <EChartBase
      option={chartOptions}
      style={{ height: "40vh", minHeight: "600px" }}
      loading={isLoading}
      settings={undefined}
      theme={undefined}
      onClick={undefined}
    />
  );
}
