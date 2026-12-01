import { test, expect } from "../support/mockApi";
import type { MockApi } from "../support/mockApi";
import type { Page } from "@playwright/test";

/**
 * The `app` state (features/app/AppSlice) is persisted under `persist:app`
 * and holds the menu (sider) state, the prioritization filter, the hospital
 * integration config and the app version of the session.
 */

const PRIORITIZATION = "/priorizacao/pacientes/cards";

/** `persist:app` with each top-level key decoded, as redux-persist stores it */
const readPersistedApp = (page: Page) =>
  page.evaluate(() => {
    const raw = localStorage.getItem("persist:app");
    if (!raw) return null;
    const outer = JSON.parse(raw) as Record<string, string>;
    return Object.fromEntries(
      Object.entries(outer).map(([k, v]) => [k, JSON.parse(v)]),
    ) as Record<string, any>;
  });

/**
 * Rewrites `persist:app` once, before the app boots, so the test controls
 * what is rehydrated. Later reloads keep whatever the app saved.
 */
const patchPersistedAppOnce = (page: Page, patch: Record<string, unknown>) =>
  page.addInitScript((patchArg) => {
    if (sessionStorage.getItem("e2e-app-patched")) return;
    sessionStorage.setItem("e2e-app-patched", "1");

    const outer = JSON.parse(localStorage.getItem("persist:app") || "{}");
    Object.entries(patchArg).forEach(([k, v]) => {
      outer[k] = JSON.stringify(v);
    });
    localStorage.setItem("persist:app", JSON.stringify(outer));
  }, patch);

const prescriptionListBodies = (mockApi: MockApi) =>
  mockApi.requests
    .filter((r) => r.method === "POST" && r.path === "/prescriptions")
    .map((r) => JSON.parse(r.postData || "{}"));

const sider = (page: Page) => page.locator("aside.ant-layout-sider");

test("expanding the menu is remembered after a reload", async ({ page }) => {
  await page.goto(PRIORITIZATION);

  await expect(sider(page)).toHaveClass(/ant-layout-sider-collapsed/);
  await page.locator(".ant-layout-sider-trigger").click();
  await expect(sider(page)).not.toHaveClass(/ant-layout-sider-collapsed/);

  await expect
    .poll(async () => (await readPersistedApp(page))?.sider?.collapsed)
    .toBe(false);

  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Priorização por Pacientes" }),
  ).toBeVisible();
  await expect(sider(page)).not.toHaveClass(/ant-layout-sider-collapsed/);
});

test("a persisted prioritization filter is applied on load", async ({
  page,
  mockApi,
}) => {
  await patchPersistedAppOnce(page, {
    filter: {
      screeningList: {
        idSegment: [],
        idDepartment: [],
        idDrug: [],
        pending: 0,
        patientStatus: "ACTIVE",
      },
    },
  });

  await page.goto(PRIORITIZATION);

  await expect
    .poll(() => prescriptionListBodies(mockApi).length)
    .toBeGreaterThan(0);
  expect(prescriptionListBodies(mockApi)[0].patientStatus).toBe("ACTIVE");

  await page.getByRole("button", { name: "Ver mais" }).click();
  const patientStatus = page
    .locator(".ant-select")
    .filter({ has: page.locator("#patientStatus") });
  await expect(patientStatus.locator(".ant-select-content")).toHaveText(
    "Paciente internado",
  );
});

test("changing a filter is saved and sent with the next search", async ({
  page,
  mockApi,
}) => {
  mockApi.override("GET /segments/departments", {
    json: { status: "success", data: [] },
  });

  await page.goto(PRIORITIZATION);
  await page.getByRole("button", { name: "Ver mais" }).click();

  const patientStatus = page
    .locator(".ant-select")
    .filter({ has: page.locator("#patientStatus") });
  await patientStatus.click();
  await page.getByText("Paciente com alta", { exact: true }).last().click();

  await expect
    .poll(
      async () =>
        (await readPersistedApp(page))?.filter?.screeningList?.patientStatus,
    )
    .toBe("DISCHARGED");

  const before = prescriptionListBodies(mockApi).length;
  await page.getByRole("main").getByRole("button", { name: "search" }).click();
  await expect
    .poll(() => prescriptionListBodies(mockApi).length)
    .toBeGreaterThan(before);
  expect(prescriptionListBodies(mockApi).at(-1).patientStatus).toBe(
    "DISCHARGED",
  );
});

test("a legacy persisted entry with retired keys still loads", async ({
  page,
}) => {
  // keys the old reduxsauce duck persisted and nothing reads anymore. The old
  // duck had no persist version, so its entries carry version -1: that is what
  // makes redux-persist run the migration (the setup login already saved 0).
  await patchPersistedAppOnce(page, {
    help: { section: null },
    data: {},
    preferences: { journey: "cards" },
    _persist: { version: -1, rehydrated: true },
  });

  await page.goto(PRIORITIZATION);

  await expect(
    page.getByRole("heading", { name: "Priorização por Pacientes" }),
  ).toBeVisible();

  // once saved again, the entry is migrated: retired keys gone, the login
  // config and the version kept
  await expect
    .poll(async () => (await readPersistedApp(page))?._persist?.version)
    .toBe(0);
  const persisted = await readPersistedApp(page);
  expect(persisted).not.toHaveProperty("help");
  expect(persisted).not.toHaveProperty("data");
  expect(persisted).not.toHaveProperty("preferences");
  expect(persisted?.config?.nameUrl).toBeTruthy();
  expect(persisted?.currentVersion).toBeTruthy();
});

test("a session from another app version is sent back to login", async ({
  page,
}) => {
  await patchPersistedAppOnce(page, { currentVersion: "0.0.0-old" });

  await page.goto(PRIORITIZATION);

  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByPlaceholder("Email")).toBeVisible();
});
