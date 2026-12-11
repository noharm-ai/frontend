import { test, expect } from "../support/mockApi";
import type { MockApi } from "../support/mockApi";
import { loginWithAuth } from "../support/featureLogin";
import type { Page } from "@playwright/test";

/**
 * /admin/exames: the "Card de Exames" modal, which sets the exams shown in the
 * prescription screen and their order. Covers how the segment's exams fill the
 * slots (by `order`, unordered last), moving an exam to another slot, the
 * payload it saves and how a server error is shown.
 */

const PERMISSIONS = [
  "READ_BASIC_FEATURES",
  "READ_PRESCRIPTION",
  "READ_CONFIG_EXAMS",
  "WRITE_CONFIG_EXAMS",
];

const ok = (data: unknown) => ({ json: { status: "success", data } });

const segments = [
  { id: 1, description: "Adulto", status: 1 },
  { id: 2, description: "Pediatria", status: 1 },
];

const exam = (type: string, name: string, order: number | null) => ({
  idSegment: 2,
  segment: "Pediatria",
  type,
  name,
  initials: name.slice(0, 3),
  ref: "",
  min: 0,
  max: 1,
  order,
  active: true,
  updatedAt: null,
});

// unsorted on purpose: the modal sorts by order, nulls last
const segmentExams = [
  exam("hb", "Hemoglobina", 2),
  exam("k", "Potassio", null),
  exam("creatinina", "Creatinina", 1),
];

const SLOTS = 20;

const openOrderModal = async (page: Page, mockApi: MockApi) => {
  mockApi.override("POST /admin/exam/list", ok(segmentExams));
  mockApi.override("GET /admin/exam/types", ok([]));
  mockApi.override("GET /admin/exam/list-global", ok([]));
  await loginWithAuth(page, mockApi, { permissions: PERMISSIONS, segments });
  await page.goto("/admin/exames");
  await expect(page.locator('[data-kb="admin.exams.title"]')).toBeVisible();

  await page.getByRole("button", { name: "Card de Exames" }).click();
  const modal = page.getByRole("dialog").filter({ hasText: "Card de Exames" });
  await expect(modal).toBeVisible();

  // pick the segment: the searchable select filters by the typed text
  const segmentRow = modal
    .locator(".form-row")
    .filter({ hasText: "Segmento:" });
  await segmentRow.locator(".ant-select").click();
  await page.keyboard.type("Pediatria");
  await page.keyboard.press("Enter");
  await expect(segmentRow.locator(".ant-select")).toContainText("Pediatria");

  return modal;
};

// slot N (1-based) is the select whose prefix is "N)"
const slot = (modal: ReturnType<Page["getByRole"]>, n: number) =>
  modal
    .locator(".form-row")
    .filter({ has: modal.page().getByText(`${n})`, { exact: true }) })
    .locator(".ant-select");

const orderRequests = (mockApi: MockApi) =>
  mockApi.requests.filter(
    (r) => r.method === "POST" && r.path === "/admin/exam/order",
  );

test.use({ storageState: { cookies: [], origins: [] } });

test("fills the slots by order, moves an exam and saves the order", async ({
  page,
  mockApi,
}) => {
  mockApi.override("POST /admin/exam/order", ok(true));
  const modal = await openOrderModal(page, mockApi);

  // the segment's exams were requested
  const listCalls = mockApi.requests.filter(
    (r) =>
      r.method === "POST" &&
      r.path === "/admin/exam/list" &&
      JSON.parse(r.postData ?? "{}").idSegment === 2,
  );
  expect(listCalls.length).toBeGreaterThan(0);

  await expect(slot(modal, 1)).toContainText("Creatinina (creatinina)");
  await expect(slot(modal, 2)).toContainText("Hemoglobina (hb)");
  await expect(slot(modal, 3)).toContainText("Potassio (k)");
  await expect(slot(modal, 4)).not.toContainText("(");

  // choosing an exam already in a slot moves it: the old slot is cleared
  await slot(modal, 4).click();
  await page.keyboard.type("Creatinina");
  await page.keyboard.press("Enter");
  await expect(slot(modal, 4)).toContainText("Creatinina (creatinina)");
  await expect(slot(modal, 1)).not.toContainText("Creatinina");

  await modal.getByRole("button", { name: "Salvar" }).click();

  await expect(page.getByText("Card de exames atualizado!")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const calls = orderRequests(mockApi);
  expect(calls).toHaveLength(1);
  const expected: (string | null)[] = Array(SLOTS).fill("");
  expected[0] = null;
  expected[1] = "hb";
  expected[2] = "k";
  expected[3] = "creatinina";
  expect(JSON.parse(calls[0].postData ?? "{}")).toEqual({
    idSegment: 2,
    exams: expected,
  });
});

test("a server error keeps the modal open with the message", async ({
  page,
  mockApi,
}) => {
  mockApi.override("POST /admin/exam/order", {
    status: 500,
    json: { status: "error", message: "Falha ao salvar o card" },
  });
  const modal = await openOrderModal(page, mockApi);
  await expect(slot(modal, 1)).toContainText("Creatinina (creatinina)");

  await modal.getByRole("button", { name: "Salvar" }).click();

  await expect(page.getByText("Falha ao salvar o card")).toBeVisible();
  await expect(modal).toBeVisible();
  await expect(page.getByText("Card de exames atualizado!")).toHaveCount(0);
  expect(orderRequests(mockApi)).toHaveLength(1);
});
