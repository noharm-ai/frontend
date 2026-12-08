import type { Page, Route } from "@playwright/test";

import { test, expect } from "../support/mockApi";
import type { MockApi } from "../support/mockApi";
import { loginWithPermissions } from "../support/featureLogin";

/**
 * Navegar Paciente (patient card menu on the prescription screen): copies the
 * patient to the navigation schema (POST /navigation/copy). A patient copied
 * before is not blocked: the user is warned and may copy it again, which
 * resends the request with force.
 */

const ALREADY_IN_NAVIGATION = {
  status: 400,
  json: {
    status: "error",
    message: "Este paciente já foi copiado para a navegação.",
    code: "errors.patientAlreadyInNavigation",
  },
};

const COPIED = {
  status: 200,
  json: {
    status: "success",
    data: { success: true, data: { to_admission_number: 4242 } },
  },
};

test.use({ storageState: { cookies: [], origins: [] } });

/** Answers the first copy as already in navigation and the forced one as copied. */
function mockCopyOfPatientInNavigation(mockApi: MockApi) {
  mockApi.override("POST /navigation/copy", async (route: Route) => {
    const body = route.request().postDataJSON();
    const reply = body.force ? COPIED : ALREADY_IN_NAVIGATION;
    await route.fulfill({
      status: reply.status,
      contentType: "application/json",
      body: JSON.stringify(reply.json),
    });
  });
}

async function openNavigateModal(page: Page, mockApi: MockApi) {
  await loginWithPermissions(page, mockApi, [
    "READ_BASIC_FEATURES",
    "WRITE_BASIC_FEATURES",
    "READ_PRESCRIPTION",
    "WRITE_PRESCRIPTION",
    "NAV_COPY_PATIENT",
  ]);

  await page.goto("/prescricao/199");
  await expect(
    page.getByRole("heading", { name: "Prescrição nº 199 Liberada em" }),
  ).toBeVisible({ timeout: 15000 });

  await page.locator(".gtm-bt-patient-menu").click();
  await page.getByRole("menuitem", { name: "Navegar Paciente" }).click();

  const modal = page
    .locator(".ant-modal")
    .filter({ has: page.getByRole("heading", { name: "Navegar Paciente" }) });
  await expect(modal).toBeVisible();
  await modal
    .locator(".form-row")
    .filter({ hasText: "Telefone do paciente" })
    .locator("input")
    .fill("(00) 00000-0000");

  return modal;
}

function copyCalls(mockApi: MockApi) {
  return mockApi.requests
    .filter((r) => r.path === "/navigation/copy")
    .map((r) => JSON.parse(r.postData!));
}

test("copies a patient already in navigation after the user confirms", async ({
  page,
  mockApi,
}) => {
  mockCopyOfPatientInNavigation(mockApi);

  const modal = await openNavigateModal(page, mockApi);
  await modal.getByRole("button", { name: "Navegar paciente" }).click();

  const confirm = page.locator(".ant-modal-confirm");
  await expect(
    confirm.locator(".ant-modal-confirm-title", {
      hasText: "Paciente já navegado",
    }),
  ).toBeVisible();
  // a warning, not an error
  await expect(page.locator(".ant-notification-notice-error")).toHaveCount(0);

  await confirm.getByRole("button", { name: "Navegar mesmo assim" }).click();

  await expect(
    page.getByText("Paciente copiado para navegação!"),
  ).toBeVisible();

  const calls = copyCalls(mockApi);
  expect(calls).toHaveLength(2);
  expect(calls[0]).toMatchObject({ force: false });
  expect(calls[1]).toMatchObject({ force: true });
});

test("does not copy a patient already in navigation when the user cancels", async ({
  page,
  mockApi,
}) => {
  mockCopyOfPatientInNavigation(mockApi);

  const modal = await openNavigateModal(page, mockApi);
  await modal.getByRole("button", { name: "Navegar paciente" }).click();

  const confirm = page.locator(".ant-modal-confirm");
  await expect(
    confirm.locator(".ant-modal-confirm-title", {
      hasText: "Paciente já navegado",
    }),
  ).toBeVisible();
  await confirm.getByRole("button", { name: "Cancelar" }).click();

  await expect(confirm).toHaveCount(0);
  // the navigate modal stays open
  await expect(
    modal.getByRole("button", { name: "Navegar paciente" }),
  ).toBeVisible();
  expect(copyCalls(mockApi)).toHaveLength(1);
});

test("other copy errors are still shown as errors", async ({
  page,
  mockApi,
}) => {
  mockApi.override("POST /navigation/copy", {
    status: 400,
    json: {
      status: "error",
      message: "Não há prescrição para este atendimento",
      code: "errors.businessRules",
    },
  });

  const modal = await openNavigateModal(page, mockApi);
  await modal.getByRole("button", { name: "Navegar paciente" }).click();

  await expect(page.locator(".ant-notification-notice-error")).toBeVisible();
  await expect(page.locator(".ant-modal-confirm")).toHaveCount(0);
});
