import type {
  EChartsOption,
  TooltipComponentFormatterCallbackParams,
} from "echarts";
import { format } from "echarts";
import type { PrescriptionChartProps } from "../../prescriptionReportTypes";

import { EChartBase } from "components/EChartBase";
import { HIDDEN_NAME } from "utils/report";
import { FeatureService } from "services/FeatureService";
import Feature from "models/Feature";

interface ResponsibleBarDatum {
  value: number;
  percentage: string;
}

export function ChartResponsibles({
  reportData,
  isLoading,
}: PrescriptionChartProps) {
  const hideNames = FeatureService.has(Feature.HIDE_NAMES);
  const chartOptions: EChartsOption = {
    tooltip: {
      trigger: "axis",
      axisPointer: {
        type: "shadow",
      },
      formatter: function (params: TooltipComponentFormatterCallbackParams) {
        const sData = Array.isArray(params) ? params[0] : params;
        if (!sData) return "";
        const data = sData.data as ResponsibleBarDatum;
        // ECharts renders the formatter's string as HTML: escape the names
        return `${format.encodeHTML(sData.seriesName ?? "")}<br />
                <strong>${format.encodeHTML(sData.name)}:</strong> ${data.value} (${data.percentage}%)`;
      },
    },
    legend: {},
    grid: {
      left: "3%",
      right: "10%",
      bottom: "2%",
      containLabel: true,
    },
    xAxis: {
      type: "value",
      boundaryGap: [0, 0.01],
    },
    yAxis: {
      type: "category",
      data: reportData?.responsibles
        ? reportData?.responsibles.map((i) =>
            hideNames ? HIDDEN_NAME : i.name,
          )
        : [],
    },
    toolbox: {
      feature: {
        saveAsImage: { title: "Salvar como imagem" },
      },
    },
    series: [
      {
        name: "Prescrições Checadas por Responsável",
        type: "bar",
        color: "#90BF71",
        data: reportData?.responsibles
          ? reportData?.responsibles.map((i) => ({
              value: i.total,
              percentage: i.percentage,
            }))
          : [],
        label: {
          show: true,
          position: "right",
          valueAnimation: true,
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
