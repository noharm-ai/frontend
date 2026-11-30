import type { Page } from "@playwright/test";

import { test, expect } from "../support/mockApi";
import type { MockApi } from "../support/mockApi";
import { loadFixture } from "../support/defaultHandlers";
import { loginWithAuth } from "../support/featureLogin";

/**
 * Presmed form status (src/features/drugs/DrugFormStatus), shown on the
 * prescription screen when the schema has PRESMED_FORM and the user can read
 * dispensation.
 *
 * The box counts how many prescription drugs already have their form saved
 * (formValues.updated) and "Avaliar todos" saves every one of them at once
 * through PUT /prescriptions/drug/form — unless a required question is still
 * blank, in which case nothing is sent.
 */

const TEMPLATE_NAME = "Avaliação de Teste";

const formTemplate = {
  name: TEMPLATE_NAME,
  data: [
    {
      group: "Geral",
      questions: [
        {
          id: "q1",
          label: "Pergunta obrigatória",
          type: "text",
          required: true,
        },
        { id: "q2", label: "Pergunta opcional", type: "text" },
      ],
    },
  ],
};

const prescriptionWith = (
  formValues: Record<string, unknown>,
  template: unknown = formTemplate,
) => {
  const fixture = loadFixture<{
    data: { prescription: Record<string, unknown>[] } & Record<string, unknown>;
  }>("prescriptions/single-199.json");
  fixture.data.formTemplate = template;
  fixture.data.prescription = fixture.data.prescription.map((drug) => ({
    ...drug,
    formValues: formValues[drug.idPrescriptionDrug as string] ?? null,
  }));
  return fixture;
};

const formCalls = (mockApi: MockApi) =>
  mockApi.requests.filter(
    (r) => r.method === "PUT" && r.path === "/prescriptions/drug/form",
  );

// the styled container wraps the counter and the save action
const statusBox = (page: Page) =>
  page.locator("div:has(> .drug-form-status)").filter({
    hasText: TEMPLATE_NAME,
  });

async function openPrescription(
  page: Page,
  mockApi: MockApi,
  formValues: Record<string, unknown>,
  template?: unknown,
) {
  const auth = loadFixture<{ permissions: string[] }>("auth/authenticate.json");
  await loginWithAuth(page, mockApi, {
    features: ["PRESMED_FORM"],
    permissions: [...auth.permissions, "READ_DISPENSATION"],
  });

  mockApi.override("GET /prescriptions/:id", {
    json: prescriptionWith(formValues, template),
  });

  await page.goto("/prescricao/199");
  await expect(page.getByText("Dipirona 500mg")).toBeVisible();
}

test.use({ storageState: { cookies: [], origins: [] } });

test("saving all forms sends every drug as evaluated", async ({
  page,
  mockApi,
}) => {
  mockApi.override("PUT /prescriptions/drug/form", {
    json: { status: "success", data: {} },
  });
  await openPrescription(page, mockApi, {
    "9001": { q1: "sim", updated: true },
    "9002": { q1: "não" },
  });

  const box = statusBox(page);
  await expect(box.locator(".drug-form-status-content")).toHaveText("1 / 2");

  await box.locator("button:has(.anticon-save)").click();

  await expect(page.getByText("Uhu! Salvo com sucesso! :)")).toBeVisible();
  await expect(box.locator(".drug-form-status-content")).toHaveText("2 / 2");
  await expect(box.locator("button:has(.anticon-save)")).toBeDisabled();

  const calls = formCalls(mockApi);
  expect(calls).toHaveLength(1);
  expect(JSON.parse(calls[0].postData!)).toEqual({
    "9001": { q1: "sim", updated: true },
    "9002": { q1: "não", updated: true },
  });
});

test("a blank required question blocks the save", async ({ page, mockApi }) => {
  await openPrescription(page, mockApi, {
    "9001": { q1: "sim", updated: true },
    "9002": { q2: "só a opcional" },
  });

  const box = statusBox(page);
  await expect(box.locator(".drug-form-status-content")).toHaveText("1 / 2");

  await box.locator("button:has(.anticon-save)").click();

  await expect(
    page.getByText("Existem campos obrigatórios que não foram preenchidos."),
  ).toBeVisible();
  await expect(page.locator('tr[data-row-key="9002"]')).toHaveClass(
    /highlight/,
  );
  expect(formCalls(mockApi)).toHaveLength(0);
  await expect(box.locator(".drug-form-status-content")).toHaveText("1 / 2");
});

test("a failing save warns and keeps the count", async ({ page, mockApi }) => {
  mockApi.override("PUT /prescriptions/drug/form", {
    status: 500,
    json: { status: "error", message: "boom" },
  });
  await openPrescription(page, mockApi, {
    "9001": { q1: "sim", updated: true },
    "9002": { q1: "não" },
  });

  const box = statusBox(page);
  await box.locator("button:has(.anticon-save)").click();

  await expect(page.locator(".ant-notification-notice-error")).toBeVisible();
  expect(formCalls(mockApi)).toHaveLength(1);
  await expect(box.locator(".drug-form-status-content")).toHaveText("1 / 2");
  await expect(box.locator("button:has(.anticon-save)")).toBeEnabled();
});

test("without a form template the save does nothing", async ({
  page,
  mockApi,
}) => {
  await openPrescription(
    page,
    mockApi,
    { "9001": { q1: "sim", updated: true }, "9002": { q1: "não" } },
    null,
  );

  const box = page.locator("div:has(> .drug-form-status)");
  await expect(box.locator(".drug-form-status-content")).toHaveText("1 / 2");

  const pageErrors: Error[] = [];
  page.on("pageerror", (error) => pageErrors.push(error));

  await box.locator("button:has(.anticon-save)").click();

  await expect(box.locator(".drug-form-status-content")).toHaveText("1 / 2");
  expect(formCalls(mockApi)).toHaveLength(0);
  expect(pageErrors).toHaveLength(0);
});
