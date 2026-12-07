import { gzipSync } from "node:zlib";
import dayjs from "dayjs";
import type { Page } from "@playwright/test";

import { test, expect, API_URL } from "../support/mockApi";

/**
 * Prescription report (/relatorios/prescricoes,
 * src/features/reports/PrescriptionReport).
 *
 * GET /reports/general/PRESCRIPTION answers where the cached file of the day
 * is. The file is downloaded, decompressed in the browser and summarized
 * locally (transformers.js): by default from the first day of the month of
 * `header.date - 1 day` to `header.date - 1 day`. Each row is one
 * prescription; the age range chart only shows when the rows carry `age`.
 */

const REPORT_URL = "/relatorios/prescricoes";
const ENDPOINT = "GET /reports/general/PRESCRIPTION";
const CACHE_PATH = "/cache/prescription.json.gz";

const TODAY = dayjs().startOf("day");
// the report filters up to the day before the file date
const DAY = TODAY.subtract(1, "day").format("YYYY-MM-DD");

type Row = Record<string, unknown>;

const buildRow = (overrides: Row): Row => ({
  date: DAY,
  admissionNumber: 501,
  checked: true,
  itens: 1,
  checkedItens: 1,
  responsible: "Fulano Beltrano",
  department: "Setor Teste A",
  segment: "Segmento A",
  globalScore: 20,
  clinicalNote: 0,
  age: 45,
  tags: [],
  ...overrides,
});

const ROWS: Row[] = [
  buildRow({ itens: 4, checkedItens: 4 }),
  buildRow({ checked: false, itens: 2, checkedItens: 0 }),
  buildRow({
    admissionNumber: 502,
    itens: 3,
    checkedItens: 3,
    responsible: "Ciclano de Tal",
    department: "Setor Teste B",
    segment: "Segmento B",
  }),
  buildRow({
    admissionNumber: 503,
    checked: false,
    checkedItens: 0,
    department: "Setor Teste B",
    segment: "Segmento B",
  }),
  // the file day itself is out of the default period
  buildRow({
    date: TODAY.format("YYYY-MM-DD"),
    admissionNumber: 504,
    segment: "Segmento B",
  }),
];

const mockReport = (mockApi: any, rows: Row[]) => {
  mockApi.override(ENDPOINT, {
    json: {
      status: "success",
      data: {
        cached: true,
        url: `${API_URL}${CACHE_PATH}`,
        availableReports: [],
      },
    },
  });

  const file = {
    header: {
      date: TODAY.format("YYYY-MM-DDTHH:mm:ss"),
      dateRange: "60",
      updatedAt: TODAY.format("YYYY-MM-DDTHH:mm:ss"),
      version: "1.0",
      count: rows.length,
      type: "current",
    },
    body: rows,
  };

  mockApi.override(`GET ${CACHE_PATH}`, (route: any) =>
    route.fulfill({
      status: 200,
      contentType: "application/octet-stream",
      body: gzipSync(Buffer.from(JSON.stringify(file))),
    }),
  );
};

const waitForReport = (page: Page) =>
  expect(page.locator(".report-filter-list")).toContainText(
    dayjs(DAY).format("DD/MM/YY"),
    { timeout: 15000 },
  );

/** The value of the summary card with the given title */
const stat = (page: Page, title: string) =>
  page
    .locator(".stats-title")
    .getByText(title, { exact: true })
    .locator("xpath=following-sibling::div[1]");

/** The canvas of the chart under the given section title */
const chartCanvas = (page: Page, title: string) =>
  page
    .getByRole("heading", { name: title, exact: true })
    .locator("xpath=following::canvas[1]");

/** The element ECharts draws into: it holds the canvas and the tooltip */
const chartRoot = (page: Page, title: string) =>
  chartCanvas(page, title).locator("xpath=../..");

/** Hover the chart canvas at a fraction of its size; ECharts then writes its
 * tooltip as HTML next to the canvas. */
const hoverChart = async (page: Page, title: string, x: number, y: number) => {
  const canvas = chartCanvas(page, title);
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  if (!box) throw new Error(`chart "${title}" has no canvas`);
  await canvas.hover({ position: { x: box.width * x, y: box.height * y } });
  return chartRoot(page, title);
};

const CHART_TITLES = [
  "Prescrições por Dia",
  "Checagem por Responsável",
  "Prescrições por Escore",
  "Top 20 Setores",
  "Checagem por Segmento",
];

test("draws the charts from the summarized prescriptions", async ({
  page,
  mockApi,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  mockReport(mockApi, ROWS);
  await page.goto(REPORT_URL);

  await expect(
    page.locator('[data-kb="reports.prescription.title"]'),
  ).toContainText("Prescrições");
  await waitForReport(page);

  // 4 rows in the period (the file day is left out), 2 of them checked
  await expect(stat(page, "Total de Prescrições")).toHaveText("4");
  await expect(stat(page, "Prescrições Checadas")).toHaveText("2");

  // one day in the period: 4 prescriptions, 2 checked
  const days = await hoverChart(page, "Prescrições por Dia", 0.5, 0.5);
  await expect(days).toContainText(dayjs(DAY).format("DD/MM/YYYY"));
  await expect(days).toContainText(/Prescrições\s*4/);
  await expect(days).toContainText(/Prescrições Checadas\s*2/);

  // each responsible checked 1 of the 2 checked prescriptions
  const responsibles = await hoverChart(
    page,
    "Checagem por Responsável",
    0.5,
    0.5,
  );
  await expect(responsibles).toContainText(
    /Prescrições Checadas por Responsável\s*(Fulano Beltrano|Ciclano de Tal):\s*1 \(50\.0%\)/,
  );

  // every row has score 20 (yellow): 2 pending, 2 checked
  const scores = await hoverChart(page, "Prescrições por Escore", 0.38, 0.5);
  await expect(scores).toContainText("Amarelo");
  await expect(scores).toContainText(/Prescrições Pendentes\s*2/);
  await expect(scores).toContainText(/Prescrições Checadas\s*2/);

  // one checked prescription in each department
  const departments = await hoverChart(page, "Top 20 Setores", 0.5, 0.5);
  await expect(departments).toContainText(
    /(Setor Teste A|Setor Teste B)\s*Prescrições Checadas por Setor\s*1/,
  );

  // two segments with one checked prescription each: hover the right half of
  // the ring
  const segmentsCanvas = chartCanvas(page, "Checagem por Segmento");
  const box = await segmentsCanvas.boundingBox();
  if (!box) throw new Error("segments chart has no canvas");
  const ring = (Math.min(box.width, box.height) / 2) * 0.45;
  await segmentsCanvas.hover({
    position: { x: box.width / 2 + ring, y: box.height / 2 },
  });
  await expect(chartRoot(page, "Checagem por Segmento")).toContainText(
    /Segmento (A|B)\s*1/,
  );

  // every row is 45 years old (40-59, the third of five bars)
  const ages = await hoverChart(page, "Prescrições por Faixa Etária", 0.5, 0.5);
  await expect(ages).toContainText("40-59");
  await expect(ages).toContainText(/Prescrições Pendentes\s*2/);
  await expect(ages).toContainText(/Prescrições Checadas\s*2/);

  expect(pageErrors).toEqual([]);
});

test("without ages the age range chart is not shown", async ({
  page,
  mockApi,
}) => {
  mockReport(
    mockApi,
    ROWS.map(({ age: _age, ...row }) => row),
  );
  await page.goto(REPORT_URL);
  await waitForReport(page);
  await expect(stat(page, "Total de Prescrições")).toHaveText("4");

  for (const title of CHART_TITLES) {
    await expect(chartCanvas(page, title)).toBeVisible();
  }
  await expect(
    page.getByRole("heading", {
      name: "Prescrições por Faixa Etária",
      exact: true,
    }),
  ).toHaveCount(0);
});

test("a failed request shows the error and still mounts the charts", async ({
  page,
  mockApi,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  mockApi.override(ENDPOINT, {
    status: 500,
    json: { status: "error", message: "boom" },
  });
  await page.goto(REPORT_URL);

  // the dev server runs React.StrictMode, which mounts the page (and so
  // opens the modal) twice
  const modal = page.getByRole("dialog").last();
  await expect(modal).toContainText("Não foi possível exibir este relatório.");

  // the charts still mount, without data, without breaking the page
  for (const title of CHART_TITLES) {
    await expect(chartCanvas(page, title)).toBeAttached();
  }

  expect(pageErrors).toEqual([]);
});

test("the responsibles tooltip shows a name with HTML as text", async ({
  page,
  mockApi,
}) => {
  mockReport(mockApi, [buildRow({ responsible: "<i>Fulano Beltrano</i>" })]);
  await page.goto(REPORT_URL);
  await waitForReport(page);

  const responsibles = await hoverChart(
    page,
    "Checagem por Responsável",
    0.5,
    0.5,
  );
  await expect(responsibles).toContainText("<i>Fulano Beltrano</i>: 1");
  await expect(responsibles.locator("i")).toHaveCount(0);
});
