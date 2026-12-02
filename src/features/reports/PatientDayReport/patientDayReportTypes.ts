// Shape of the chart data built by getReportData in ./transformers.js.

export interface PatientDayNameTotal {
  name: string;
  total: number;
}

export interface PatientDayResponsibleSummary extends PatientDayNameTotal {
  percentage: string;
}

export interface PatientDaySegmentSummary {
  name: string;
  value: number;
  percentage: string;
}

export interface PatientDayPlotPoint {
  date: string;
  total: number;
  checked: number;
}

export interface PatientDayScoreSummary {
  total: number;
  checked: number;
  pending: number;
  // toFixed() result, or 0 when the score has no patient-days
  percentage: string | number;
}

export interface PatientDayReportChartData {
  responsibles?: PatientDayResponsibleSummary[];
  departments?: PatientDayNameTotal[];
  segments?: PatientDaySegmentSummary[];
  days?: string[];
  prescriptionPlotSeries?: PatientDayPlotPoint[];
  scoreSummary?: PatientDayScoreSummary[];
}

export interface PatientDayChartProps {
  reportData: PatientDayReportChartData | null | undefined;
  isLoading: boolean;
}
