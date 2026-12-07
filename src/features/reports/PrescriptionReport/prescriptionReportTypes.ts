// Shape of the chart data built by getReportData in ./transformers.js.

export interface PrescriptionNameTotal {
  name: string;
  total: number;
}

export interface PrescriptionResponsibleSummary extends PrescriptionNameTotal {
  percentage: string;
}

export interface PrescriptionSegmentSummary {
  name: string;
  value: number;
  percentage: string;
}

export interface PrescriptionPlotPoint {
  date: string;
  total: number;
  checked: number;
}

/** One bar of the score and age range charts */
export interface PrescriptionCheckedSummary {
  total: number;
  checked: number;
  pending: number;
  // toFixed() result, or 0 when the bar has no prescriptions
  percentage: string | number;
}

export interface PrescriptionReportChartData {
  responsibles?: PrescriptionResponsibleSummary[];
  departments?: PrescriptionNameTotal[];
  segments?: PrescriptionSegmentSummary[];
  days?: string[];
  prescriptionPlotSeries?: PrescriptionPlotPoint[];
  scoreSummary?: PrescriptionCheckedSummary[];
  ageSummary?: PrescriptionCheckedSummary[];
}

export interface PrescriptionChartProps {
  reportData: PrescriptionReportChartData | null | undefined;
  isLoading: boolean;
}
