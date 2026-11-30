import type { Page } from "@playwright/test";

import { test, expect } from "../support/mockApi";
import type { MockApi } from "../support/mockApi";
import { loadFixture } from "../support/defaultHandlers";
import { loginWithPermissions } from "../support/featureLogin";

/**
 * Drug reference drawer (src/features/admin/DrugReferenceDrawer), opened from
 * the substance card of the drug dashboard by maintainers.
 *
 * Opening it stores the substance sctid in the store, which triggers
 * GET /admin/drug/ref?sctid=… and renders the sanitized reference HTML.
 */

const DASHBOARD_URL =
  "/painel-medicamentos/1/5200/paracetamol-750mg-comprimido";
const SCTID = "387517004";

const PERMISSIONS = [
  "READ_BASIC_FEATURES",
  "WRITE_BASIC_FEATURES",
  "READ_PRESCRIPTION",
  "READ_DRUG_ATTRIBUTES",
  "WRITE_DRUG_ATTRIBUTES",
  "MAINTAINER",
];

const ok = (data: unknown) => ({ json: { status: "success", data } });

function installDrugHandlers(mockApi: MockApi) {
  mockApi.override("GET /drugs/:idSegment", {
    json: loadFixture("drugs/segment-drugs.json"),
  });
  mockApi.override("GET /drugs/dashboard/:idSegment/:idDrug", {
    json: loadFixture("drugs/dashboard.json"),
  });
  mockApi.override("GET /drugs/attributes/:idSegment/:idDrug", {
    json: loadFixture("drugs/attributes.json"),
  });
  mockApi.override("GET /substance", ok([]));
}

async function openReference(page: Page, mockApi: MockApi) {
  await loginWithPermissions(page, mockApi, PERMISSIONS);
  await page.goto(DASHBOARD_URL);

  const request = page.waitForRequest((r) =>
    r.url().includes("/admin/drug/ref"),
  );
  await page.locator("button:has(.anticon-file-text)").first().click();

  return request;
}

const drawer = (page: Page) => page.getByRole("dialog");

test.use({ storageState: { cookies: [], origins: [] } });

test("opening the reference loads and shows the substance reference", async ({
  page,
  mockApi,
}) => {
  installDrugHandlers(mockApi);
  mockApi.override(
    "GET /admin/drug/ref",
    ok({
      name: "Paracetamol (referência)",
      ref: "<p><strong>Dose máxima:</strong> 4 g/dia</p><script>window.__xss = true</script>",
    }),
  );

  const request = await openReference(page, mockApi);
  expect(new URL(request.url()).searchParams.get("sctid")).toBe(SCTID);

  await expect(drawer(page)).toBeVisible();
  await expect(
    page.getByRole("dialog", { name: "Paracetamol (referência)" }),
  ).toBeVisible();
  await expect(drawer(page).getByText("Dose máxima:")).toBeVisible();
  await expect(drawer(page).locator("script")).toHaveCount(0);

  // closing clears the sctid, so the drawer goes away
  await drawer(page).getByRole("button", { name: "Fechar" }).click();
  await expect(drawer(page)).toBeHidden();
});

test("a failing reference fetch warns and shows the empty message", async ({
  page,
  mockApi,
}) => {
  installDrugHandlers(mockApi);
  mockApi.override("GET /admin/drug/ref", {
    status: 500,
    json: { status: "error", message: "boom" },
  });

  await openReference(page, mockApi);

  await expect(page.locator(".ant-notification-notice-error")).toBeVisible();
  await expect(drawer(page)).toBeVisible();
  await expect(
    drawer(page).getByText("Este medicamento não possui referência cadastrada"),
  ).toBeVisible();
  // without data the drawer falls back to a placeholder title
  await expect(page.getByRole("dialog", { name: "--" })).toBeVisible();
});
