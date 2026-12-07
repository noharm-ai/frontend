import { gzipSync } from "node:zlib";
import { readFile } from "node:fs/promises";
import dayjs from "dayjs";
import type { Page } from "@playwright/test";

import { test, expect, API_URL } from "../support/mockApi";

/**
 * Pharmacoeconomy report (/relatorios/economia,
 * src/features/reports/EconomyReport).
 *
 * GET /reports/general/ECONOMY answers where the cached file is; the file is
 * downloaded, decompressed in the browser and summarized locally
 * (transformers.js). By default the period runs from the first day of the
 * month of `header.date - 1 day` to `header.date - 1 day`, only accepted
 * outcomes ("a") with a positive economy/day count, and each intervention's
 * economy days are clipped to the period.
 */

const REPORT_URL = "/relatorios/economia";
const ENDPOINT = "GET /reports/general/ECONOMY";
const CACHE_PATH = "/cache/economy.json.gz";

const TODAY = dayjs().startOf("day");
const PERIOD_END = TODAY.subtract(1, "day");
const PERIOD_START = PERIOD_END.startOf("month");
const PERIOD_DAYS = PERIOD_END.diff(PERIOD_START, "day") + 1;
const fmt = (d: dayjs.Dayjs) => d.format("YYYY-MM-DD");

const brl = (value: number) =>
  `R$ ${value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

type Row = Record<string, unknown>;

const buildRow = (overrides: Row): Row => ({
  idIntervention: 100,
  admissionNumber: 501,
  iniDate: fmt(PERIOD_END),
  endDate: fmt(PERIOD_END),
  economyDayValue: "1",
  economyDayValueManual: false,
  economyType: 2,
  economyTypeDescription: "Substituição",
  status: "a",
  statusDescription: "Aceita",
  interventionReasonArray: ["Dose elevada"],
  originDrug: "Medicamento Origem A",
  destinyDrug: "Medicamento Substituto A",
  originPriceDay: "2",
  destinyPriceDay: "1",
  responsible: "Fulano Beltrano",
  outcomeResponsible: "Ciclano de Tal",
  department: "Setor Teste A",
  segment: "Segmento A",
  insurance: "Convênio Teste",
  tags: [],
  ...overrides,
});

const ROWS: Row[] = [
  // starts before and ends after the period: counts every day of it
  buildRow({
    idIntervention: 101,
    iniDate: fmt(PERIOD_START.subtract(10, "day")),
    endDate: fmt(TODAY.add(10, "day")),
    economyDayValue: "10.50",
    originPriceDay: "20",
    destinyPriceDay: "9.50",
  }),
  // a manual suspension of one day
  buildRow({
    idIntervention: 102,
    admissionNumber: 502,
    economyType: 1,
    economyTypeDescription: "Suspensão",
    economyDayValue: "4",
    economyDayValueManual: true,
    originPriceDay: null,
    destinyPriceDay: null,
  }),
  // a negative suspension: left out by the default "positive" filter
  buildRow({
    idIntervention: 103,
    admissionNumber: 503,
    economyType: 1,
    economyTypeDescription: "Suspensão",
    economyDayValue: "-3",
  }),
  // not accepted: left out by the default outcome filter
  buildRow({
    idIntervention: 104,
    status: "n",
    statusDescription: "Não Aceita",
    economyDayValue: "100",
  }),
  // the file day itself is out of the default period
  buildRow({
    idIntervention: 105,
    iniDate: fmt(TODAY),
    endDate: fmt(TODAY),
    economyDayValue: "1000",
  }),
];

const DEFAULT_TOTAL = 10.5 * PERIOD_DAYS + 4;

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
      dateRange: 360,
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
    `${PERIOD_START.format("DD/MM/YY")} até ${PERIOD_END.format("DD/MM/YY")}`,
    { timeout: 15000 },
  );

const economyCard = (page: Page) =>
  page
    .locator(".stats-title")
    .getByText("Economia", { exact: true })
    .locator("xpath=following-sibling::div[1]");

// the table is virtual: its rows are divs, not table rows
const tableRow = (page: Page, id: number) =>
  page.locator(".ant-table-row").filter({
    has: page.locator(".ant-table-cell").getByText(`${id}`, { exact: true }),
  });

const filterCol = (page: Page, label: string) =>
  page
    .locator(".ant-col")
    .filter({ has: page.getByText(label, { exact: true }) });

const exportCsv = async (page: Page) => {
  await page
    .locator(".ant-float-btn")
    .filter({ has: page.locator('[aria-label="menu"]') })
    .click();
  const downloadPromise = page.waitForEvent("download");
  await page
    .locator(".ant-float-btn")
    .filter({ has: page.locator('[aria-label="download"]') })
    .click();
  const download = await downloadPromise;

  const csv = await readFile(await download.path(), "utf8");
  const [header, ...lines] = csv
    .split("\r\n")
    .filter(Boolean)
    .map(parseCsvLine);
  return { header, lines };
};

/** Splits a CSV line on the commas outside double quotes */
const parseCsvLine = (line: string) =>
  (line.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? [])
    .slice(0, -1)
    .map((cell) => cell.replace(/,$/, "").replace(/^"(.*)"$/, "$1"));

test("sums only accepted, positive economy clipped to the default period", async ({
  page,
  mockApi,
}) => {
  mockReport(mockApi, ROWS);
  await page.goto(REPORT_URL);

  await expect(page.locator('[data-kb="reports.economy.title"]')).toContainText(
    "Farmacoeconomia",
  );
  await waitForReport(page);

  await expect(economyCard(page)).toHaveText(brl(DEFAULT_TOTAL));

  // only the accepted, positive, in-period interventions are listed
  await expect(page.getByText("2 registro(s)")).toBeVisible();
  await expect(tableRow(page, 103)).toHaveCount(0);
  await expect(tableRow(page, 104)).toHaveCount(0);
  await expect(tableRow(page, 105)).toHaveCount(0);

  // 101 runs past both ends of the period: only the period's days count,
  // and the costs follow the same days
  const clipped = tableRow(page, 101);
  await expect(clipped).toContainText(brl(10.5 * PERIOD_DAYS));
  await expect(clipped).toContainText(PERIOD_START.format("DD/MM/YYYY"));
  await expect(clipped).toContainText(PERIOD_END.format("DD/MM/YYYY"));
  await expect(clipped).toContainText(brl(20 * PERIOD_DAYS));
  await expect(clipped).toContainText(brl(9.5 * PERIOD_DAYS));
  await expect(clipped).toContainText("Medicamento Substituto A");

  // a manual economy has no origin/substitute cost, and a suspension no
  // substitute drug
  const manual = tableRow(page, 102);
  await expect(manual).toContainText(brl(4));
  await expect(manual).toContainText("Sim");
  await expect(manual.getByText("Manual")).toHaveCount(2);
  await expect(manual).toContainText("--");
  await expect(manual).not.toContainText("Medicamento Substituto A");

  // the table summary matches the card and adds up the economy days
  const summary = page.getByRole("row", { name: /^Total/ });
  await expect(summary).toContainText(brl(DEFAULT_TOTAL));
  await expect(summary).toContainText(`${PERIOD_DAYS + 1}`);
});

test("economy type and value filters narrow the totals", async ({
  page,
  mockApi,
}) => {
  mockReport(mockApi, ROWS);
  await page.goto(REPORT_URL);
  await waitForReport(page);
  await expect(economyCard(page)).toHaveText(brl(DEFAULT_TOTAL));

  await page.getByText("Ver mais").click();
  await filterCol(page, "Tipo economia:")
    .getByText("Suspensão", { exact: true })
    .click();
  await filterCol(page, "Valor Economia/Dia:")
    .getByText("Todos", { exact: true })
    .click();
  await page.locator(".gtm-btn-search").click();

  // the two suspensions, the negative one included: 4 - 3
  await expect(economyCard(page)).toHaveText(brl(1));
  await expect(page.getByText("2 registro(s)")).toBeVisible();
  await expect(tableRow(page, 103)).toContainText(brl(-3));
  await expect(tableRow(page, 101)).toHaveCount(0);

  // only the negative ones (searching closes the extra filters)
  await page.getByText("Ver mais").click();
  await filterCol(page, "Valor Economia/Dia:")
    .getByText("Negativo", { exact: true })
    .click();
  await page.locator(".gtm-btn-search").click();

  await expect(economyCard(page)).toHaveText(brl(-3));
  await expect(page.getByText("1 registro(s)")).toBeVisible();
});

test("the CSV exports the filtered rows with their processed values", async ({
  page,
  mockApi,
}) => {
  mockReport(mockApi, ROWS);
  await page.goto(REPORT_URL);
  await waitForReport(page);
  await expect(page.getByText("2 registro(s)")).toBeVisible();

  const { header, lines } = await exportCsv(page);

  // the processed fields are flattened into translated columns
  expect(header).toContain("DIAS DE ECONOMIA");
  expect(header).toContain("VALOR ECONOMIA");
  expect(header).not.toContain("processed");

  expect(lines).toHaveLength(2);
  const days = header.indexOf("DIAS DE ECONOMIA");
  const byId = Object.fromEntries(lines.map((cells) => [cells[0], cells]));
  expect(Object.keys(byId).sort()).toEqual(["101", "102"]);
  expect(byId["101"][days]).toBe(`${PERIOD_DAYS}`);
  expect(byId["102"][days]).toBe("1");
});

test("a report not processed yet explains it instead of an empty page", async ({
  page,
  mockApi,
}) => {
  mockApi.override(ENDPOINT, {
    json: { status: "success", data: { cached: false } },
  });
  await page.goto(REPORT_URL);

  // the dev server runs React.StrictMode, which mounts the page (and so
  // opens the modal) twice
  const modal = page.getByRole("dialog").last();
  await expect(modal).toContainText("Não foi possível exibir este relatório.");
  await expect(modal).toContainText("ainda não foi processado");
  await expect(economyCard(page)).toHaveText("R$ -");
  expect(
    mockApi.requests.filter((r: any) => r.path === CACHE_PATH),
  ).toHaveLength(0);
});

/** The canvas of the chart under the given section title */
const chartCanvas = (page: Page, title: string) =>
  page
    .getByRole("heading", { name: title, exact: true })
    .locator("xpath=following::canvas[1]");

/** Hover the middle of the chart canvas; ECharts then writes its tooltip as
 * HTML in the element it draws into, next to the canvas. */
const hoverChart = async (page: Page, title: string) => {
  const canvas = chartCanvas(page, title);
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  if (!box) throw new Error(`chart "${title}" has no canvas`);
  await canvas.hover({ position: { x: box.width * 0.5, y: box.height * 0.5 } });
  return canvas.locator("xpath=../..");
};

test("the department and reason charts total the economy by type", async ({
  page,
  mockApi,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  mockReport(mockApi, ROWS);
  await page.goto(REPORT_URL);
  await waitForReport(page);

  // both counted interventions share the department and the reason
  for (const [title, category] of [
    ["Desfecho por Setor", "Setor Teste A"],
    ["Economia por Motivo", "Dose elevada"],
  ]) {
    const chart = await hoverChart(page, title);
    await expect(chart).toContainText(category);
    await expect(chart).toContainText(`Suspensão: ${brl(4)}`);
    await expect(chart).toContainText(
      `Substituição: ${brl(10.5 * PERIOD_DAYS)}`,
    );
  }

  expect(pageErrors).toEqual([]);
});

test("the chart tooltips show a department with HTML as text", async ({
  page,
  mockApi,
}) => {
  mockReport(mockApi, [buildRow({ department: "<i>Setor Teste B</i>" })]);
  await page.goto(REPORT_URL);
  await waitForReport(page);

  const departments = await hoverChart(page, "Desfecho por Setor");
  await expect(departments).toContainText("<i>Setor Teste B</i>");
  await expect(departments.locator("i")).toHaveCount(0);
});
