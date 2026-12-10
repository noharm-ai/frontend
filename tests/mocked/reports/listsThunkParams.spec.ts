import type { Page, Request } from "@playwright/test";

import { test, expect } from "../support/mockApi";
import { openMoreFilters } from "../support/advancedFilter";
import { loginWithPermissions } from "../support/featureLogin";

/**
 * Thunks of features/lists/ListsSlice dispatched with params from TypeScript
 * screens: the params must reach the backend, and a failure must show the
 * error notification.
 *
 * - searchUsers: "Responsável" search of the consolidated intervention report
 *   (GET /users/search?term=…).
 * - getContactList: config managers link of a read-only admin screen
 *   (GET /user-admin/contact-list?role=CONFIG_MANAGER).
 */

const CONSOLIDATED_URL = "/relatorios/consolidado/intervencoes";

const isUserSearch = (request: Request) =>
  request.method() === "GET" && request.url().includes("/users/search");

const isContactList = (request: Request) =>
  request.method() === "GET" &&
  request.url().includes("/user-admin/contact-list");

function mockConsolidatedReport(mockApi: any) {
  mockApi.override("POST /reports/consolidated/intervention", {
    json: {
      status: "success",
      data: { totals: {}, days: [], updatedAt: null },
    },
  });
}

const responsibleInput = (page: Page) =>
  page
    .locator(".form-row")
    .filter({ hasText: "Responsável:" })
    .getByRole("combobox");

test.describe("consolidated report: user search", () => {
  test("sends the typed term and lists the users found", async ({
    page,
    mockApi,
  }) => {
    mockConsolidatedReport(mockApi);
    mockApi.override("GET /users/search", {
      json: {
        status: "success",
        data: [
          { id: 31, name: "Fulano Beltrano" },
          { id: 32, name: "Fulano de Tal" },
        ],
      },
    });

    await page.goto(CONSOLIDATED_URL);
    await openMoreFilters(page);

    const search = page.waitForRequest(isUserSearch);
    await responsibleInput(page).fill("Fulano");
    const request = await search;
    expect(new URL(request.url()).searchParams.get("term")).toBe("Fulano");

    await expect(
      page.locator(".ant-select-item-option", { hasText: "Fulano Beltrano" }),
    ).toBeVisible();
    await expect(
      page.locator(".ant-select-item-option", { hasText: "Fulano de Tal" }),
    ).toBeVisible();
  });

  test("a failed search shows the error", async ({ page, mockApi }) => {
    mockConsolidatedReport(mockApi);
    mockApi.override("GET /users/search", {
      status: 500,
      json: { status: "error", message: "Falha simulada na busca" },
    });

    await page.goto(CONSOLIDATED_URL);
    await openMoreFilters(page);

    const search = page.waitForRequest(isUserSearch);
    await responsibleInput(page).fill("Ciclano");
    await search;

    await expect(page.getByText("Falha simulada na busca")).toBeVisible();
  });
});

test.describe("config managers contact list", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  const openTagsReadOnly = async (page: Page, mockApi: any) => {
    mockApi.override("POST /admin/tag/list", {
      json: { status: "success", data: [] },
    });
    await loginWithPermissions(page, mockApi, [
      "READ_BASIC_FEATURES",
      "READ_PRESCRIPTION",
      "READ_TAGS",
    ]);
    await page.goto("/admin/tags");
  };

  test("asks for the config managers and lists them", async ({
    page,
    mockApi,
  }) => {
    mockApi.override("GET /user-admin/contact-list", {
      json: {
        status: "success",
        data: [{ id: 9, name: "Maria Teste", email: "maria@example.com" }],
      },
    });
    await openTagsReadOnly(page, mockApi);

    const contactList = page.waitForRequest(isContactList);
    await page.getByTestId("config-manager-link").click();
    const request = await contactList;
    expect(new URL(request.url()).searchParams.get("role")).toBe(
      "CONFIG_MANAGER",
    );

    await expect(
      page.getByRole("dialog").getByRole("cell", { name: "Maria Teste" }),
    ).toBeVisible();
  });

  test("a failed contact list shows the error", async ({ page, mockApi }) => {
    mockApi.override("GET /user-admin/contact-list", {
      status: 500,
      json: { status: "error", message: "Falha simulada nos gestores" },
    });
    await openTagsReadOnly(page, mockApi);

    await page.getByTestId("config-manager-link").click();

    await expect(page.getByText("Falha simulada nos gestores")).toBeVisible();
  });
});
