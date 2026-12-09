import { gzipSync } from "node:zlib";
import dayjs from "dayjs";
import type { Page, Request } from "@playwright/test";

import { test, expect, API_URL } from "../support/mockApi";
import { openMoreFilters } from "../support/advancedFilter";
import { loginWithFeatures } from "../support/featureLogin";

/**
 * Infection control filter of the intervention reports, shown only with the
 * INFECTION_CONTROL feature. An intervention is infection control's when
 * intervencao.tp_origem is 1 or a review recorded it (the backend's
 * intervention_service.is_infection_control).
 *
 * - Normal report (/relatorios/intervencoes): long-running-tasks writes
 *   `infectionControl` on each row of the cached file and the screen filters
 *   it. Files built before the flag have no key: not infection control.
 * - Consolidated report (/relatorios/consolidado/intervencoes): the screen
 *   sends `infection_control` (true, false or null for all) and the backend
 *   filters.
 */

const REPORT_URL = "/relatorios/intervencoes";
const CONSOLIDATED_URL = "/relatorios/consolidado/intervencoes";
const CACHE_URL = `${API_URL}/cache/intervention.json.gz`;
const NORMAL_FILTER = '[data-kb="reports.intervention.infectionControlFilter"]';
const CONSOLIDATED_FILTER =
  '[data-kb="reports.interventionConsolidated.infectionControlFilter"]';

// the screen filters by [start of month, header.date - 1 day]
const REFERENCE = dayjs().startOf("day");
const DAY = REFERENCE.subtract(1, "day");

type Row = Record<string, unknown>;

const buildRow = (index: number, overrides: Row = {}): Row => ({
  idPrescription: `${9000 + index}`,
  idPrescriptionDrug: `${90000 + index}`,
  admissionNumber: `${500 + index}`,
  date: `${DAY.format("YYYY-MM-DD")}T09:15:00`,
  error: false,
  cost: false,
  status: "a",
  responsible: "Fulano Beltrano",
  department: "Setor Teste",
  segment: "Segmento Teste",
  drug: "Medicamento Teste 10mg",
  reason: ["Dose inadequada"],
  prescriber: "Ciclano de Tal",
  idPatient: 700 + index,
  tags: [],
  substance: "Substancia Teste",
  substanceClass: null,
  substanceClassParent: null,
  economyType: "Não possui",
  idIntervention: 100 + index,
  ...overrides,
});

const ROWS: Row[] = [
  buildRow(1, { infectionControl: true }),
  buildRow(2, { infectionControl: true }),
  buildRow(3, { infectionControl: false }),
  // built before the flag
  buildRow(4),
];

function mockNormalReport(mockApi: any, rows: Row[] = ROWS) {
  mockApi.override("GET /reports/general/INTERVENTION", {
    json: {
      status: "success",
      data: { cached: true, url: CACHE_URL, availableReports: [] },
    },
  });

  const file = {
    header: {
      date: REFERENCE.format("YYYY-MM-DDTHH:mm:ss"),
      dateRange: "70",
      updatedAt: REFERENCE.format("YYYY-MM-DDTHH:mm:ss"),
      version: "1.0",
      count: rows.length,
      type: "current",
    },
    body: rows,
  };

  mockApi.override("GET /cache/intervention.json.gz", (route: any) =>
    route.fulfill({
      status: 200,
      contentType: "application/octet-stream",
      body: gzipSync(Buffer.from(JSON.stringify(file))),
    }),
  );
}

const totalInterventions = (page: Page) =>
  page
    .locator(".stats-title", { hasText: /^Intervenções$/ })
    .locator("xpath=following-sibling::div[1]");

const isConsolidated = (request: Request) =>
  request.method() === "POST" &&
  request.url().endsWith("/reports/consolidated/intervention");

function mockConsolidatedReport(mockApi: any) {
  mockApi.override("POST /reports/consolidated/intervention", {
    json: {
      status: "success",
      data: { totals: {}, days: [], updatedAt: null },
    },
  });
}

test.describe("with infection control", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("normal report: filters the infection control interventions", async ({
    page,
    mockApi,
  }) => {
    mockNormalReport(mockApi);
    await loginWithFeatures(page, mockApi, ["INFECTION_CONTROL"]);

    await page.goto(REPORT_URL);
    await expect(totalInterventions(page)).toHaveText("4", { timeout: 15000 });

    await openMoreFilters(page);
    const filter = page.locator(NORMAL_FILTER);
    await expect(filter).toContainText("Registrada pelo controle de infecção?");

    await filter.getByText("Sim", { exact: true }).click();
    await page.locator(".gtm-btn-search").click();
    await expect(totalInterventions(page)).toHaveText("2");

    await openMoreFilters(page);
    await filter.getByText("Não", { exact: true }).click();
    await page.locator(".gtm-btn-search").click();
    await expect(totalInterventions(page)).toHaveText("2");

    await openMoreFilters(page);
    await filter.getByText("Todos", { exact: true }).click();
    await page.locator(".gtm-btn-search").click();
    await expect(totalInterventions(page)).toHaveText("4");
  });

  test("normal report: a file built before the flag disables the filter", async ({
    page,
    mockApi,
  }) => {
    mockNormalReport(mockApi, [buildRow(1), buildRow(2)]);
    await loginWithFeatures(page, mockApi, ["INFECTION_CONTROL"]);

    await page.goto(REPORT_URL);
    await expect(totalInterventions(page)).toHaveText("2", { timeout: 15000 });

    await openMoreFilters(page);
    const filter = page.locator(NORMAL_FILTER);
    await expect(filter.getByRole("radio", { name: "Sim" })).toBeDisabled();
    await expect(filter).toContainText("Indisponível neste arquivo");
  });

  test("consolidated report: sends the infection control filter", async ({
    page,
    mockApi,
  }) => {
    mockConsolidatedReport(mockApi);
    await loginWithFeatures(page, mockApi, ["INFECTION_CONTROL"]);

    const first = page.waitForRequest(isConsolidated);
    await page.goto(CONSOLIDATED_URL);
    expect((await first).postDataJSON().infection_control).toBeNull();

    await openMoreFilters(page);
    const filter = page.locator(CONSOLIDATED_FILTER);
    await filter.getByText("Sim", { exact: true }).click();
    let next = page.waitForRequest(isConsolidated);
    await page.locator(".gtm-btn-search").click();
    expect((await next).postDataJSON().infection_control).toBe(true);

    await openMoreFilters(page);
    await filter.getByText("Não", { exact: true }).click();
    next = page.waitForRequest(isConsolidated);
    await page.locator(".gtm-btn-search").click();
    expect((await next).postDataJSON().infection_control).toBe(false);
  });
});

test("without infection control the filter is not offered", async ({
  page,
  mockApi,
}) => {
  mockNormalReport(mockApi);
  mockConsolidatedReport(mockApi);

  await page.goto(REPORT_URL);
  await expect(totalInterventions(page)).toHaveText("4", { timeout: 15000 });
  await openMoreFilters(page);
  await expect(page.locator(NORMAL_FILTER)).toHaveCount(0);

  const first = page.waitForRequest(isConsolidated);
  await page.goto(CONSOLIDATED_URL);
  expect((await first).postDataJSON().infection_control).toBeNull();
  await openMoreFilters(page);
  await expect(page.locator(CONSOLIDATED_FILTER)).toHaveCount(0);
});
