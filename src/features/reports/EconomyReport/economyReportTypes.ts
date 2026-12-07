// Shape of the chart data built by getReportData in ./transformers.js.

/**
 * A big.js amount. big.js ships no type declarations, so only the method the
 * charts call is described here.
 */
export interface EconomyAmount {
  toFixed(dp?: number): string;
}

export interface EconomyTotals {
  all: EconomyAmount;
  suspension: EconomyAmount;
  substitution: EconomyAmount;
}

/** One bar of the responsible, department and reason charts */
export interface EconomySummary {
  name: string;
  totals: EconomyTotals;
}

export interface EconomyReportChartData {
  responsibleSummary?: EconomySummary[];
  departmentsSummary?: EconomySummary[];
  reasonsSummary?: EconomySummary[];
}

export interface EconomyChartProps {
  reportData: EconomyReportChartData | null | undefined;
  isLoading: boolean;
}
