import { readFile } from "node:fs/promises";

import type { Page } from "@playwright/test";

import { test, expect } from "../support/mockApi";
import type { MockApi } from "../support/mockApi";
import { openSelect, pickOption } from "../support/antd";
import { openMoreFilters } from "../support/advancedFilter";

/**
 * Regulation indicators panel (/relatorios/regulacao/painel-indicadores,
 * src/features/regulation/IndicatorsPanelReport).
 *
 * The list is server-driven: the first load, every search and every page
 * change POST /reports/regulation/indicators-panel with the whole filter set,
 * and the table renders only what came back. The chosen indicator also decides
 * which date and which "has_*" flag the table reads from each row.
 *
 * The summary (GET /reports/regulation/indicators-summary) is fetched once, on
 * load, and feeds the "Resumo de Indicadores" modal. The CSV export sends the
 * filters of the last search to a separate endpoint and saves the answer as a
 * file.
 */

const REPORT_URL = "/relatorios/regulacao/painel-indicadores";
const PANEL = "/reports/regulation/indicators-panel";
const PANEL_CSV = "/reports/regulation/indicators-panel-csv";
const SUMMARY = "/reports/regulation/indicators-summary";

const DEFAULT_ORDER = [{ field: "name", direction: "asc" }];

const LIST = [
  {
    id: 1,
    name: "Fulano Beltrano",
    age: "34.7",
    birthdate: "1992-03-15T00:00:00",
    cpf: "12345678900",
    cns: "000000000000001",
    address: "Rua Exemplo, 100",
    health_unit: "UBS Centro",
    health_agent: "Agente Teste",
    responsible_team: "Equipe Azul",
    has_vaccine: true,
    hpv_vaccine_date: "2026-02-10T00:00:00",
    has_mammogram: false,
    mammogram_appointment_date: null,
  },
  {
    id: 2,
    name: "Ciclano de Tal",
    age: null,
    birthdate: null,
    cpf: null,
    cns: null,
    health_unit: "UBS Jardim",
    health_agent: "Agente Exemplo",
    responsible_team: "Equipe Verde",
    has_vaccine: false,
    hpv_vaccine_date: null,
    has_mammogram: true,
    mammogram_appointment_date: "2026-04-22T00:00:00",
  },
];

const SUMMARY_DATA = {
  HPV_EXAM: { value: 20.5, weight: 20 },
  HPV_VACCINE: { value: 15, weight: 30 },
  SEXUAL_ATTENTION_APPOINTMENT: { value: 10.25, weight: 30 },
  MAMMOGRAM_EXAM: { value: 5, weight: 20 },
};

const rows = (page: Page) =>
  page.locator(".ant-table-tbody tr.ant-table-row").filter({ visible: true });

const panelCalls = (mockApi: MockApi, path = PANEL) =>
  mockApi.requests.filter((r) => r.method === "POST" && r.path === path);

/**
 * The payload of the most recent call to `path`. Asserts one was sent first,
 * so a page that never called fails with that, and not with a TypeError.
 */
const lastPayload = (mockApi: MockApi, path = PANEL) => {
  const calls = panelCalls(mockApi, path);
  expect(calls, `no request reached ${path}`).not.toHaveLength(0);
  return JSON.parse(calls.at(-1)!.postData!);
};

/** The filter fields carry no id, so each one is reached through its label. */
const filterField = (page: Page, label: string) =>
  page.locator(`xpath=//label[normalize-space(text())="${label}"]/parent::div`);

const secondaryInput = (page: Page, label: string) =>
  page
    .locator(".form-row .form-row")
    .filter({ hasText: label })
    .locator("input");

const statistic = (page: Page, title: string) =>
  page.getByRole("dialog").locator(".ant-statistic").filter({ hasText: title });

function installHandlers(
  mockApi: MockApi,
  { list = LIST, count = LIST.length, summary = SUMMARY_DATA } = {},
) {
  mockApi.override(`POST ${PANEL}`, {
    json: { status: "success", data: { data: list, count } },
  });
  mockApi.override(`GET ${SUMMARY}`, {
    json: { status: "success", data: summary },
  });
}

async function openReport(page: Page, expectedRows = LIST.length) {
  await page.goto(REPORT_URL);
  await expect(
    page.getByRole("heading", { name: "Juntos pela Saúde: Indicadores" }),
  ).toBeVisible();
  await expect(rows(page)).toHaveCount(expectedRows);
}

async function search(page: Page, mockApi: MockApi) {
  const before = panelCalls(mockApi).length;
  await page.locator("button.gtm-btn-search").click();
  await expect
    .poll(() => panelCalls(mockApi).length, { timeout: 10000 })
    .toBe(before + 1);
}

/**
 * Opens the float menu and takes the pointer off its trigger. The trigger's
 * "Menu" tooltip opens upwards, over the export button, and stays there for
 * as long as the pointer rests on the trigger (or on the tooltip itself).
 */
async function openFloatMenu(page: Page) {
  await page
    .locator(".ant-float-btn")
    .filter({ has: page.locator('[aria-label="menu"]') })
    .click();
  await page.mouse.move(0, 0);
  await expect(
    page.locator(".ant-tooltip").filter({ hasText: "Menu" }),
  ).toBeHidden();
}

const exportButton = (page: Page) =>
  page
    .locator(".ant-float-btn")
    .filter({ has: page.locator('[aria-label="download"]') });

test("the first load asks for the HPV vaccine indicator and renders its date and status", async ({
  page,
  mockApi,
}) => {
  installHandlers(mockApi);
  await openReport(page);

  expect(lastPayload(mockApi)).toEqual({
    name: null,
    has_indicator: null,
    indicator: "HPV_VACCINE",
    limit: 100,
    offset: 0,
    order: DEFAULT_ORDER,
  });

  await expect(
    page.getByRole("columnheader", { name: "Data da Vacina" }),
  ).toBeVisible();

  const first = rows(page).first();
  await expect(first).toContainText("Fulano Beltrano");
  // the age arrives as a decimal and is shown truncated
  await expect(
    first.getByRole("cell", { name: "34", exact: true }),
  ).toBeVisible();
  await expect(first).toContainText("UBS Centro");
  await expect(first).toContainText("10/02/2026");
  await expect(first).toContainText("Concluído");

  const second = rows(page).nth(1);
  await expect(second).toContainText("Ciclano de Tal");
  // a patient without an age gets a dash, never "NaN"
  await expect(
    second.getByRole("cell", { name: "-", exact: true }),
  ).toBeVisible();
  await expect(second).toContainText("Pendente");

  await expect(page.getByText("1-2 de 2 itens").first()).toBeVisible();
});

test("a search sends the chosen indicator and filters, and the table follows the indicator", async ({
  page,
  mockApi,
}) => {
  installHandlers(mockApi);
  await openReport(page);
  const callsOnLoad = panelCalls(mockApi).length;

  await openSelect(filterField(page, "Indicador"));
  await pickOption(page, "Prevenção do Câncer: Mamografia");
  await filterField(page, "Situação").getByText("Pendente").click();

  await openMoreFilters(page);
  await secondaryInput(page, "Nome:").fill("Fulano");
  await secondaryInput(page, "Unidade de saúde:").fill("UBS Centro");

  // changing the filters is local until the search button is pressed
  expect(panelCalls(mockApi)).toHaveLength(callsOnLoad);
  await expect(
    page.getByRole("columnheader", { name: "Data da Vacina" }),
  ).toBeVisible();

  await search(page, mockApi);

  expect(lastPayload(mockApi)).toMatchObject({
    indicator: "MAMMOGRAM_EXAM",
    has_indicator: false,
    name: "Fulano",
    health_unit: "UBS Centro",
    limit: 100,
    offset: 0,
    order: DEFAULT_ORDER,
  });

  // the same rows are now read through the mammogram fields
  await expect(
    page.getByRole("columnheader", { name: "Data do Exame" }),
  ).toBeVisible();
  await expect(
    page.getByRole("columnheader", { name: "Data da Vacina" }),
  ).toHaveCount(0);
  await expect(rows(page).first()).toContainText("Pendente");
  await expect(rows(page).nth(1)).toContainText("22/04/2026");
  await expect(rows(page).nth(1)).toContainText("Concluído");
});

test("paging keeps the filters of the last search and moves the offset", async ({
  page,
  mockApi,
}) => {
  installHandlers(mockApi, { count: 250 });
  await openReport(page);

  await filterField(page, "Situação").getByText("Concluído").click();
  await search(page, mockApi);
  const callsBefore = panelCalls(mockApi).length;

  await expect(page.getByText("1-100 de 250 itens").first()).toBeVisible();
  await page.locator(".ant-pagination-item-3").first().click();

  await expect
    .poll(() => panelCalls(mockApi).length, { timeout: 10000 })
    .toBe(callsBefore + 1);
  expect(lastPayload(mockApi)).toMatchObject({
    indicator: "HPV_VACCINE",
    has_indicator: true,
    limit: 100,
    offset: 200,
  });
  await expect(page.getByText("201-250 de 250 itens").first()).toBeVisible();
});

test("expanding a row shows the patient's documents and care team", async ({
  page,
  mockApi,
}) => {
  installHandlers(mockApi);
  await openReport(page);

  await rows(page).first().locator(".ant-table-row-expand-icon").click();

  const details = page
    .locator(".ant-table-expanded-row")
    .filter({ visible: true });
  await expect(details).toHaveCount(1);
  await expect(details).toContainText("15/03/1992");
  await expect(details).toContainText("123.456.789-00");
  await expect(details).toContainText("000000000000001");
  await expect(details).toContainText("Rua Exemplo, 100");
  await expect(details).toContainText("Equipe Azul");
});

test("a failed search warns the user and leaves the table empty", async ({
  page,
  mockApi,
}) => {
  installHandlers(mockApi);
  await openReport(page);

  mockApi.override(`POST ${PANEL}`, {
    status: 500,
    json: { status: "error", message: "Erro inesperado" },
  });
  await search(page, mockApi);

  await expect(page.getByText("Ops! Algo de errado aconteceu.")).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByText("Nenhum registro encontrado.")).toBeVisible();
});

test("the summary modal shows each indicator against its weight and classifies the total", async ({
  page,
  mockApi,
}) => {
  installHandlers(mockApi);
  await openReport(page);

  // the summary is loaded with the page, not when the modal opens
  expect(
    mockApi.requests.filter((r) => r.method === "GET" && r.path === SUMMARY),
  ).toHaveLength(1);

  await page.getByRole("button", { name: "Resumo de Indicadores" }).click();

  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText("Painel: Prevenção do Câncer na Mulher"),
  ).toBeVisible();

  await expect(statistic(page, "(B) Vacinação HPV")).toContainText("15.00");
  await expect(statistic(page, "(B) Vacinação HPV")).toContainText("/ 30");
  await expect(
    statistic(page, "(A) Rastreamento para câncer do colo de útero"),
  ).toContainText("20.50");
  // 20.5 + 15 + 10.25 + 5 = 50.75, rounded up, lands in the "Bom" band
  await expect(dialog.getByText("Bom: 51")).toBeVisible();
});

test("a summary that fails to load shows zeroed indicators instead of breaking the page", async ({
  page,
  mockApi,
}) => {
  installHandlers(mockApi);
  mockApi.override(`GET ${SUMMARY}`, {
    status: 500,
    json: { status: "error", message: "Erro inesperado" },
  });
  await openReport(page);

  await page.getByRole("button", { name: "Resumo de Indicadores" }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Regular: 0")).toBeVisible();
  const hpv = statistic(page, "(B) Vacinação HPV");
  await expect(hpv).toContainText("0.00");
  await expect(hpv).not.toContainText("/");
});

test("the CSV export sends the filters of the last search and saves the file", async ({
  page,
  mockApi,
}) => {
  const csv = "nome;situacao\r\nFulano Beltrano;Pendente\r\n";
  installHandlers(mockApi);
  mockApi.override(`POST ${PANEL_CSV}`, { body: csv });
  await openReport(page);

  await filterField(page, "Situação").getByText("Pendente").click();
  await search(page, mockApi);
  await expect(rows(page)).toHaveCount(LIST.length);

  await openFloatMenu(page);
  const downloadPromise = page.waitForEvent("download");
  await exportButton(page).click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe("relatorio.csv");
  expect(await readFile(await download.path(), "utf8")).toBe(csv);

  // the export is not paged like the list: it asks for the first 1000 rows
  expect(lastPayload(mockApi, PANEL_CSV)).toEqual({
    name: null,
    has_indicator: false,
    indicator: "HPV_VACCINE",
    limit: 1000,
    offset: 0,
    order: DEFAULT_ORDER,
  });
});

test("a failed CSV export warns the user", async ({ page, mockApi }) => {
  installHandlers(mockApi);
  mockApi.override(`POST ${PANEL_CSV}`, {
    status: 500,
    json: { status: "error", message: "Erro inesperado" },
  });
  await openReport(page);

  await openFloatMenu(page);
  await exportButton(page).click();

  await expect(page.getByText("Erro ao exportar arquivo")).toBeVisible();
});
