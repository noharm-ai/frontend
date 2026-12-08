import type { Page } from "@playwright/test";

import { test, expect, type MockApi } from "../support/mockApi";
import { loginWithFeatures } from "../support/featureLogin";
import { loadFixture } from "../support/defaultHandlers";

/**
 * Infection control status in the patient prioritization. In a schema with
 * INFECTION_CONTROL, POST /prescriptions (agg) brings each patient's status
 * (infectionControlStatus: 1 pending, 2 revised, 3 closed, null not
 * followed); the cards show it, the table doesn't, and the filter panel
 * filters by it (infectionControlStatus, 0 for not followed).
 */

type Row = Record<string, unknown>;

const rows = (statuses: (number | null | undefined)[]) => {
  const fixture = loadFixture<{ status: string; data: Row[] }>(
    "prescriptions/list.json",
  );
  const base = fixture.data[0];
  fixture.data = statuses.map((status, i) => {
    const row: Row = {
      ...base,
      idPrescription: 2000 + i,
      admissionNumber: 8000 + i,
      idPatient: 800 + i,
      namePatient: `Paciente Teste ${i}`,
    };
    if (status !== undefined) {
      row.infectionControlStatus = status;
    }
    return row;
  });
  return fixture;
};

async function showCards(page: Page, mockApi: MockApi, data: unknown) {
  mockApi.override("POST /prescriptions", { json: data });
  await page.goto("/priorizacao/pacientes/cards");
  await page
    .getByRole("main")
    .getByRole("button", { name: "search" })
    .first()
    .click();
}

test.use({ storageState: { cookies: [], origins: [] } });

test("the cards show each patient's status", async ({ page, mockApi }) => {
  await loginWithFeatures(page, mockApi, ["INFECTION_CONTROL"]);
  await showCards(page, mockApi, rows([1, 2, 3, null]));

  await expect(
    page.getByTestId("prioritization-infection-control-status"),
  ).toHaveText(["Pendente", "Revisado", "Encerrado", "Não acompanhado"]);
});

test("the cards show nothing when the backend doesn't send it", async ({
  page,
  mockApi,
}) => {
  await loginWithFeatures(page, mockApi, []);
  await showCards(page, mockApi, rows([undefined]));

  await expect(page.getByText("UTI ADULTO")).toBeVisible();
  await expect(
    page.getByTestId("prioritization-infection-control-status"),
  ).toHaveCount(0);
});

test("the table doesn't show it", async ({ page, mockApi }) => {
  await loginWithFeatures(page, mockApi, ["INFECTION_CONTROL"]);
  mockApi.override("POST /prescriptions", { json: rows([1, null]) });

  await page.goto("/priorizacao/pacientes");

  await expect(page.locator("tbody tr").first()).toBeVisible();
  await expect(
    page.getByRole("columnheader", { name: "Controle de infecção" }),
  ).toHaveCount(0);
  await expect(page.getByTestId("infection-control-status-tag")).toHaveCount(0);
});

const lastListBody = (mockApi: MockApi) => {
  const posts = mockApi.requests.filter((r) => r.path === "/prescriptions");
  return JSON.parse(posts[posts.length - 1].postData!);
};

test("filters by the status", async ({ page, mockApi }) => {
  await loginWithFeatures(page, mockApi, ["INFECTION_CONTROL"]);
  mockApi.override("POST /prescriptions", { json: rows([1]) });

  await page.goto("/priorizacao/pacientes/cards");
  await page.getByRole("button", { name: "Ver mais" }).click();

  const field = page
    .locator(".ant-select")
    .filter({ has: page.locator("#infectionControlStatus") });
  await field.click();
  await page
    .locator(".ant-select-dropdown")
    .getByText("Pendente", { exact: true })
    .click();
  await page
    .locator(".ant-select-dropdown")
    .getByText("Não acompanhado", { exact: true })
    .click();
  await expect(field).toHaveClass(/warning/);

  await page
    .getByRole("main")
    .getByRole("button", { name: "search" })
    .first()
    .click();

  await expect
    .poll(() => lastListBody(mockApi).infectionControlStatus)
    .toEqual([1, 0]);
});

test("has no filter without the feature", async ({ page, mockApi }) => {
  await loginWithFeatures(page, mockApi, []);

  await page.goto("/priorizacao/pacientes/cards");
  await page.getByRole("button", { name: "Ver mais" }).click();

  await expect(page.locator("#patientStatus")).toBeAttached();
  await expect(page.locator("#infectionControlStatus")).toHaveCount(0);
});
