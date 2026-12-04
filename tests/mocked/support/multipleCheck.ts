import type { Page } from "@playwright/test";

import { expect } from "./mockApi";
import type { MockApi } from "./mockApi";
import { loadFixture } from "./defaultHandlers";

export const STATUS = "POST /prescriptions/status";
export const STATUS_PATH = "/prescriptions/status";

/**
 * Open the prioritization list with `rows` pending patients, select them all
 * and start the bulk check ("Checar paciente" on the multiple selection menu,
 * src/features/prescription/MultipleCheck). Returns once the run was started.
 */
export async function openBulkCheck(
  page: Page,
  mockApi: MockApi,
  rows: number,
) {
  const fixture = loadFixture<{ data: Record<string, unknown>[] }>(
    "prescriptions/list.json",
  );
  const [base] = fixture.data;
  fixture.data = Array.from({ length: rows }, (_, i) => ({
    ...base,
    idPrescription: 1000 + i,
    admissionNumber: 9000 + i,
    idPatient: 900 + i,
    namePatient: `Paciente Teste ${i}`,
  }));
  mockApi.override("POST /prescriptions", { json: fixture });

  await page.goto("/priorizacao/pacientes");
  await expect(
    page.getByRole("button", { name: `Pacientes pendentes ${rows}` }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Ativar seleção múltipla" }).click();
  await page.locator("thead").getByRole("button", { name: "border" }).click();
  await page.getByRole("button", { name: "ellipsis" }).click();
  await page.getByRole("menuitem", { name: "Checar paciente" }).click();
  await page.getByRole("button", { name: "Checar selecionados" }).click();
}

/** How many times the app posted a check. */
export const statusCalls = (mockApi: MockApi) =>
  mockApi.requests.filter((r) => r.path === STATUS_PATH).length;
