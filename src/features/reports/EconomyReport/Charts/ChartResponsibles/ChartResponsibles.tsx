import type {
  DefaultLabelFormatterCallbackParams,
  EChartsOption,
  TooltipComponentFormatterCallbackParams,
} from "echarts";
import { format } from "echarts";
import type { EconomyChartProps } from "../../economyReportTypes";

import { EChartBase } from "components/EChartBase";
import { HIDDEN_NAME } from "utils/report";
import { FeatureService } from "services/FeatureService";
import Feature from "models/Feature";
import { formatCurrency } from "utils/number";

interface EconomyBarDatum {
  value: string;
  total: string;
}

// axis-trigger tooltips also get the hovered category, which echarts' types leave out
type AxisTooltipParam = DefaultLabelFormatterCallbackParams & {
  axisValue?: string | number;
};

export function ChartResponsibles({
  reportData,
  isLoading,
}: EconomyChartProps) {
  const hideNames = FeatureService.has(Feature.HIDE_NAMES);
  const chartOptions: EChartsOption = {
    tooltip: {
      trigger: "axis",
      axisPointer: {
        type: "shadow",
      },
      formatter: function (params: TooltipComponentFormatterCallbackParams) {
        const list = (
          Array.isArray(params) ? params : [params]
        ) as AxisTooltipParam[];
        if (!list.length) return "";
        // ECharts renders the formatter's string as HTML: escape the names
        const labels = list.map((p) => {
          return `<strong>${format.encodeHTML(p.seriesName ?? "")}:</strong> R$ ${formatCurrency(
            p.value,
          )}`;
        });

        return `${format.encodeHTML(String(list[0].axisValue ?? ""))}<br/> ${labels.join("<br/>")}`;
      },
    },
    legend: {},
    grid: {
      left: "3%",
      right: "15%",
      bottom: "2%",
      containLabel: true,
    },
    xAxis: {
      type: "value",
      boundaryGap: [0, 0.01],
    },
    yAxis: {
      type: "category",
      data: reportData?.responsibleSummary
        ? reportData?.responsibleSummary.map((i) =>
            hideNames ? HIDDEN_NAME : i.name,
          )
        : [],
      axisLabel: {
        overflow: "break",
        width: 150,
      },
    },
    toolbox: {
      feature: {
        saveAsImage: { title: "Salvar como imagem" },
      },
    },
    series: [
      {
        name: "Suspensão",
        type: "bar",
        color: "#9789D9",
        stack: "total",
        data: reportData?.responsibleSummary
          ? reportData?.responsibleSummary.map((i) => ({
              value: i.totals["suspension"].toFixed(2),
              total: i.totals["all"].toFixed(2),
            }))
          : [],
      },
      {
        name: "Substituição",
        type: "bar",
        color: "#F78B52",
        stack: "total",
        data: reportData?.responsibleSummary
          ? reportData?.responsibleSummary.map((i) => ({
              value: i.totals["substitution"].toFixed(2),
              total: i.totals["all"].toFixed(2),
            }))
          : [],
        label: {
          show: true,
          position: "right",
          valueAnimation: true,
          formatter: (params: DefaultLabelFormatterCallbackParams) => {
            const data = params.data as EconomyBarDatum;
            return `R$ ${formatCurrency(data.total)}`;
          },
        },
      },
    ],
  };

  return (
    <EChartBase
      option={chartOptions}
      style={{ height: "60vh", minHeight: "700px" }}
      loading={isLoading}
      settings={undefined}
      theme={undefined}
      onClick={undefined}
    />
  );
}
