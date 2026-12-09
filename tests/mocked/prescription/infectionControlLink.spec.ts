import type { Page } from "@playwright/test";

import { test, expect } from "../support/mockApi";
import type { MockApi } from "../support/mockApi";
import { loginWithAuth } from "../support/featureLogin";

/**
 * Abrir Controle de Infecção (patient card menu on the prescription screen):
 * opens the infection control view of the admission in a new tab. Shown only
 * when the schema has the INFECTION_CONTROL feature and the user may read it.
 */

const PERMISSIONS = [
  "READ_BASIC_FEATURES",
  "WRITE_BASIC_FEATURES",
  "READ_PRESCRIPTION",
  "WRITE_PRESCRIPTION",
];

test.use({ storageState: { cookies: [], origins: [] } });

test.beforeEach(async ({ page }) => {
  // window.open is stubbed: the infection control page has its own specs
  await page.addInitScript(() => {
    const opened: string[] = [];
    (window as unknown as { __opened: string[] }).__opened = opened;
    window.open = (url?: string | URL) => {
      opened.push(String(url));
      return null;
    };
  });
});

const opened = (page: Page) =>
  page.evaluate(() => (window as unknown as { __opened: string[] }).__opened);

async function openPatientMenu(
  page: Page,
  mockApi: MockApi,
  auth: { features: string[]; permissions: string[] },
) {
  await loginWithAuth(page, mockApi, auth);

  await page.goto("/prescricao/199");
  await expect(
    page.getByRole("heading", { name: "Prescrição nº 199 Liberada em" }),
  ).toBeVisible({ timeout: 15000 });

  await page.locator(".gtm-bt-patient-menu").click();
  // the menu is open once its first option shows
  await expect(page.getByRole("menuitem", { name: "Editar" })).toBeVisible();
}

test("opens the infection control of the admission", async ({
  page,
  mockApi,
}) => {
  await openPatientMenu(page, mockApi, {
    features: ["INFECTION_CONTROL"],
    permissions: [...PERMISSIONS, "READ_INFECTION_CONTROL"],
  });

  await page
    .getByRole("menuitem", { name: "Abrir Controle de Infecção" })
    .click();

  await expect.poll(() => opened(page)).toEqual(["/controle-infeccao/9999"]);
});

test("is hidden without the infection control feature", async ({
  page,
  mockApi,
}) => {
  await openPatientMenu(page, mockApi, {
    features: [],
    permissions: [...PERMISSIONS, "READ_INFECTION_CONTROL"],
  });

  await expect(
    page.getByRole("menuitem", { name: "Abrir Controle de Infecção" }),
  ).toHaveCount(0);
});

test("is hidden without permission to read the infection control", async ({
  page,
  mockApi,
}) => {
  await openPatientMenu(page, mockApi, {
    features: ["INFECTION_CONTROL"],
    permissions: PERMISSIONS,
  });

  await expect(
    page.getByRole("menuitem", { name: "Abrir Controle de Infecção" }),
  ).toHaveCount(0);
});
