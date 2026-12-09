import { test, expect } from "../support/mockApi";
import type { Page } from "@playwright/test";

/**
 * The `user` state (features/user/UserSlice) holds the logged account built
 * from the authentication payload: name, permissions, features, api key of the
 * requests... It is persisted under `persist:user`, so a reload keeps the
 * session, and logging out clears it.
 */

const PRIORITIZATION = "/priorizacao/pacientes/cards";

/** `persist:user` with each top-level key decoded, as redux-persist stores it */
const readPersistedUser = (page: Page) =>
  page.evaluate(() => {
    const raw = localStorage.getItem("persist:user");
    if (!raw) return null;
    const outer = JSON.parse(raw) as Record<string, string>;
    return Object.fromEntries(
      Object.entries(outer).map(([k, v]) => [k, JSON.parse(v)]),
    ) as Record<string, any>;
  });

/**
 * Rewrites `persist:user` once, before the app boots, so the test controls
 * what is rehydrated. Later reloads keep whatever the app saved.
 */
const patchPersistedUserOnce = (page: Page, patch: Record<string, unknown>) =>
  page.addInitScript((patchArg) => {
    if (sessionStorage.getItem("e2e-user-patched")) return;
    sessionStorage.setItem("e2e-user-patched", "1");

    const outer = JSON.parse(localStorage.getItem("persist:user") || "{}");
    Object.entries(patchArg).forEach(([k, v]) => {
      outer[k] = JSON.stringify(v);
    });
    localStorage.setItem("persist:user", JSON.stringify(outer));
  }, patch);

const prioritizationHeading = (page: Page) =>
  page.getByRole("heading", { name: "Priorização por Pacientes" });

test("the logged user is kept after a reload", async ({ page }) => {
  await page.goto(PRIORITIZATION);
  await expect(prioritizationHeading(page)).toBeVisible();

  const persisted = await readPersistedUser(page);
  expect(persisted?.account?.userName).toBe("E2E Test");
  expect(persisted?.account?.permissions?.length).toBeGreaterThan(0);
  // a running login is never persisted
  expect(persisted).not.toHaveProperty("isLogging");

  await page.reload();
  await expect(prioritizationHeading(page)).toBeVisible();
  await expect(page.getByText("E2E Test").first()).toBeVisible();
});

test("logging out clears the persisted user", async ({ page }) => {
  await page.goto(PRIORITIZATION);
  await expect(prioritizationHeading(page)).toBeVisible();

  await page.getByText("E2E Test").first().click();
  await page.getByRole("menuitem", { name: "Sair" }).click();

  await expect(page).toHaveURL(/\/login/);
  await expect
    .poll(async () => (await readPersistedUser(page))?.account?.userName)
    .toBe("");
  const persisted = await readPersistedUser(page);
  expect(persisted?.account?.permissions).toEqual([]);
  expect(persisted?.account).not.toHaveProperty("apiKey");
});

test("a legacy persisted entry with retired keys still loads", async ({
  page,
}) => {
  // keys the old reduxsauce duck persisted and nothing reads. The old duck had
  // no persist version, so its entries carry version -1: that is what makes
  // redux-persist run the migration (the setup login already saved 0).
  await patchPersistedUserOnce(page, {
    keepMeLogged: true,
    isLogged: true,
    _persist: { version: -1, rehydrated: true },
  });

  await page.goto(PRIORITIZATION);
  await expect(prioritizationHeading(page)).toBeVisible();
  await expect(page.getByText("E2E Test").first()).toBeVisible();

  // once saved again, the entry is migrated: retired keys gone, the account
  // kept
  await expect
    .poll(async () => (await readPersistedUser(page))?._persist?.version)
    .toBe(0);
  const persisted = await readPersistedUser(page);
  expect(persisted).not.toHaveProperty("keepMeLogged");
  expect(persisted).not.toHaveProperty("isLogged");
  expect(persisted?.account?.userName).toBe("E2E Test");
});
