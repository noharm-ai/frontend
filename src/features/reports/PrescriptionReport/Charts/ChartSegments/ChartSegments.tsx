import type { EChartsOption } from "echarts";
import type { PrescriptionChartProps } from "../../prescriptionReportTypes";

import { EChartBase } from "components/EChartBase";
import { maskedName } from "utils/report";
import { FeatureService } from "services/FeatureService";
import Feature from "models/Feature";

export function ChartSegments({
  reportData,
  isLoading,
}: PrescriptionChartProps) {
  const hideNames = FeatureService.has(Feature.HIDE_NAMES);
  const chartOptions: EChartsOption = {
    tooltip: {
      trigger: "item",
    },
    legend: {
      top: "0",
      left: "center",
    },
    toolbox: {
      feature: {
        saveAsImage: { title: "Salvar como imagem" },
      },
    },
    series: [
      {
        type: "pie",
        radius: ["20%", "70%"],
        avoidLabelOverlap: true,
        itemStyle: {
          borderRadius: 10,
          borderColor: "#fff",
          borderWidth: 2,
        },
        label: {
          show: true,
        },
        labelLine: {
          show: true,
        },
        data: reportData?.segments
          ? reportData.segments.map((i, index) =>
              hideNames ? { ...i, name: maskedName(index) } : i,
            )
          : [],
        color: ["#9789D9", "#F78B52", "#67DBDD", "#B8B4E8", "#EAD76F"],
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
