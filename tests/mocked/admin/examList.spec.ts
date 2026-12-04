import { test, expect } from "../support/mockApi";
import type { MockApi } from "../support/mockApi";
import { loginWithAuth } from "../support/featureLogin";
import type { Page } from "@playwright/test";

/**
 * /admin/exames: the exam list, its segment filter and the table columns.
 * Loads the first segment on open, reloads with the chosen segment on search,
 * shows a notification when the list fails, and opens the exam form from a
 * row in edit or read-only mode depending on the write permission.
 */

const READ_PERMISSIONS = [
  "READ_BASIC_FEATURES",
  "READ_PRESCRIPTION",
  "READ_CONFIG_EXAMS",
];
const WRITE_PERMISSIONS = [...READ_PERMISSIONS, "WRITE_CONFIG_EXAMS"];

const ok = (data: unknown) => ({ json: { status: "success", data } });

const segments = [
  { id: 1, description: "Adulto", status: 1 },
  { id: 2, description: "Pediatria", status: 1 },
];

const adultExams = [
  {
    idSegment: 1,
    segment: "Adulto",
    type: "creatinina",
    name: "Creatinina",
    initials: "Cr",
    min: 0.5,
    max: 1.2,
    ref: "mg/dL",
    active: true,
    updatedAt: "2026-01-15T10:30:00",
  },
  {
    idSegment: 1,
    segment: "Adulto",
    type: "potassio",
    name: "Potássio",
    initials: "K",
    min: 3.5,
    max: 5.1,
    ref: "mEq/L",
    active: false,
    updatedAt: null,
  },
];

const pediatricExams = [
  {
    idSegment: 2,
    segment: "Pediatria",
    type: "hemoglobina",
    name: "Hemoglobina",
    initials: "Hb",
    min: 11,
    max: 16,
    ref: "g/dL",
    active: true,
    updatedAt: null,
  },
];

const listCalls = (mockApi: MockApi) =>
  mockApi.requests.filter(
    (r) => r.method === "POST" && r.path === "/admin/exam/list",
  );

const openExams = async (
  page: Page,
  mockApi: MockApi,
  permissions: string[] = WRITE_PERMISSIONS,
) => {
  mockApi.override("GET /admin/exam/types", ok([]));
  mockApi.override("GET /admin/exam/list-global", ok([]));
  // the segment list comes with the login
  await loginWithAuth(page, mockApi, { permissions, segments });
  await page.goto("/admin/exames");
  await expect(page.locator('[data-kb="admin.exams.title"]')).toBeVisible();
};

test.use({ storageState: { cookies: [], origins: [] } });

test("lists the first segment's exams on open", async ({ page, mockApi }) => {
  mockApi.override("POST /admin/exam/list", ok(adultExams));
  await openExams(page, mockApi);

  const creatinine = page.getByRole("row").filter({ hasText: "creatinina" });
  await expect(creatinine).toContainText("Adulto");
  await expect(creatinine).toContainText("Creatinina");
  await expect(creatinine).toContainText("Cr");
  await expect(creatinine).toContainText("mg/dL");
  await expect(creatinine).toContainText("Ativo");
  await expect(creatinine).toContainText("15/01/2026");

  const potassium = page.getByRole("row").filter({ hasText: "potassio" });
  await expect(potassium).toContainText("Inativo");
  await expect(potassium).toContainText("--");

  const calls = listCalls(mockApi);
  expect(calls.length).toBeGreaterThan(0);
  expect(JSON.parse(calls[0].postData ?? "{}")).toMatchObject({
    idSegment: 1,
  });
});

test("searching another segment reloads the list with it", async ({
  page,
  mockApi,
}) => {
  mockApi.override("POST /admin/exam/list", ok(adultExams));
  await openExams(page, mockApi);
  await expect(
    page.getByRole("row").filter({ hasText: "creatinina" }),
  ).toBeVisible();

  mockApi.override("POST /admin/exam/list", ok(pediatricExams));
  await page
    .locator(".ant-col")
    .filter({ hasText: "Segmento:" })
    .locator(".ant-select")
    .click();
  await page
    .locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden)")
    .getByText("Pediatria", { exact: true })
    .click();
  await page.locator(".gtm-btn-search").click();

  await expect(
    page.getByRole("row").filter({ hasText: "hemoglobina" }),
  ).toBeVisible();
  await expect(
    page.getByRole("row").filter({ hasText: "creatinina" }),
  ).toHaveCount(0);

  const calls = listCalls(mockApi);
  expect(JSON.parse(calls[calls.length - 1].postData ?? "{}")).toMatchObject({
    idSegment: 2,
  });
});

test("a failed list shows the error notification", async ({
  page,
  mockApi,
}) => {
  mockApi.override("POST /admin/exam/list", {
    status: 500,
    json: { status: "error", message: "Falha" },
  });
  await openExams(page, mockApi);

  await expect(
    page
      .locator(".ant-notification")
      .getByText("Ops! Algo de errado aconteceu.")
      // StrictMode runs the mount effect twice in dev, so two may show
      .first(),
  ).toBeVisible();
  await expect(page.getByText("Nenhum dado encontrado.")).toBeVisible();
});

test("a row opens the exam form, read-only without write permission", async ({
  page,
  mockApi,
}) => {
  mockApi.override("POST /admin/exam/list", ok(adultExams));
  mockApi.override("POST /admin/exam/get", ok(adultExams[0]));
  await openExams(page, mockApi, READ_PERMISSIONS);

  const creatinine = page.getByRole("row").filter({ hasText: "creatinina" });
  await creatinine.locator(".gtm-bt-view-exam").hover();
  await expect(page.getByRole("tooltip")).toHaveText("Visualizar exame");
  await creatinine.locator(".gtm-bt-view-exam").click();

  await expect(page.getByRole("dialog")).toBeVisible();
  const calls = mockApi.requests.filter(
    (r) => r.method === "POST" && r.path === "/admin/exam/get",
  );
  expect(calls.length).toBeGreaterThan(0);
  expect(JSON.parse(calls[0].postData ?? "{}")).toMatchObject({
    idSegment: 1,
    examType: "creatinina",
  });
});

test("with write permission a row offers to edit the exam", async ({
  page,
  mockApi,
}) => {
  mockApi.override("POST /admin/exam/list", ok(adultExams));
  await openExams(page, mockApi);

  const creatinine = page.getByRole("row").filter({ hasText: "creatinina" });
  await creatinine.locator(".gtm-bt-view-exam").hover();
  await expect(page.getByRole("tooltip")).toHaveText("Alterar exame");
});
