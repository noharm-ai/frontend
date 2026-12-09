import { test, expect } from "../support/mockApi";
import type { Page } from "@playwright/test";
import { loginWithFeatures } from "../support/featureLogin";

/**
 * The searched fields of the prioritization filter (features/fields):
 * substance, substance class, tag and patient name. Each searches the backend
 * as the user types (or loads on the first click, for tags), and the chosen
 * options reach the prioritization search.
 */

const openFilters = async (page: Page) => {
  await page.goto("/priorizacao/pacientes/cards");
  await page.getByRole("button", { name: "Ver mais" }).click();
};

// the antd select that holds the field with this label
const fieldByLabel = (page: Page, label: string) =>
  page
    .locator(".form-row")
    .filter({
      has: page.locator("label", { hasText: new RegExp(`^${label}:$`) }),
    })
    .locator(".ant-select")
    .last();

// the body of the last prioritization search
// an option of the open dropdown
const option = (page: Page, text: string) =>
  page.locator(".ant-select-item-option-content", { hasText: text });

const lastSearchBody = (requests: { path: string; postData?: string }[]) => {
  const search = requests.filter((r) => r.path === "/prescriptions").at(-1);
  return search?.postData
    ? (JSON.parse(search.postData) as Record<string, unknown>)
    : undefined;
};

// the query param a request to this path is sent with
const queryOf = async (page: Page, path: string, param: string) => {
  const request = await page.waitForRequest(
    (r) => new URL(r.url()).pathname === path,
  );
  return new URL(request.url()).searchParams.get(param);
};

test.beforeEach(({ mockApi }) => {
  mockApi.override("GET /segments/departments", {
    json: { status: "success", data: [] },
  });
});

test("a substance and a class found by name filter the search", async ({
  page,
  mockApi,
}) => {
  mockApi.override("GET /substance/find", {
    json: {
      status: "success",
      data: [{ sctid: "100", name: "Substância Teste" }],
    },
  });
  mockApi.override("GET /substance/class/find", {
    json: {
      status: "success",
      data: [{ id: "J01", name: "Classe Teste", parent: "Antimicrobianos" }],
    },
  });

  await openFilters(page);

  const substance = fieldByLabel(page, "Substância");
  await substance.click();
  const substanceTerm = queryOf(page, "/substance/find", "term");
  await substance.locator("input").fill("subst");
  expect(await substanceTerm).toBe("subst");
  await option(page, "Substância Teste").click();
  await expect(substance).toContainText("Substância Teste");

  const substanceClass = fieldByLabel(page, "Classe de Substância");
  await substanceClass.click();
  const classTerm = queryOf(page, "/substance/class/find", "term");
  await substanceClass.locator("input").fill("cl");
  expect(await classTerm).toBe("cl");
  await option(page, "Antimicrobianos - Classe Teste").click();
  await expect(substanceClass).toContainText("Antimicrobianos - Classe Teste");

  await page.getByRole("main").getByRole("button", { name: "search" }).click();
  await expect
    .poll(() => lastSearchBody(mockApi.requests)?.substances)
    .toEqual(["100"]);
  expect(lastSearchBody(mockApi.requests)?.substanceClasses).toEqual(["J01"]);
});

test("a substance search that fails warns the user", async ({
  page,
  mockApi,
}) => {
  mockApi.override("GET /substance/find", {
    status: 500,
    json: { status: "error", message: "Falha na busca de substâncias" },
  });

  await openFilters(page);

  const substance = fieldByLabel(page, "Substância");
  await substance.click();
  await substance.locator("input").fill("subst");

  await expect(page.getByText("Falha na busca de substâncias")).toBeVisible();
});

test("the tags load on the first click and filter the search", async ({
  page,
  mockApi,
}) => {
  mockApi.override("GET /tag/list", {
    json: { status: "success", data: [{ name: "Marcador Teste" }] },
  });

  await openFilters(page);

  const tags = fieldByLabel(page, "Marcadores");
  const tagList = page.waitForRequest(
    (r) => new URL(r.url()).pathname === "/tag/list",
  );
  await tags.click();
  const params = new URL((await tagList).url()).searchParams;
  expect(params.get("tagType")).toBe("1");
  expect(params.get("active")).toBe("true");
  await option(page, "Marcador Teste").click();
  await expect(tags).toContainText("Marcador Teste");

  // loaded once: the list is kept in the store
  await tags.click();
  expect(mockApi.requests.filter((r) => r.path === "/tag/list")).toHaveLength(
    1,
  );

  await page.getByRole("main").getByRole("button", { name: "search" }).click();
  await expect
    .poll(() => lastSearchBody(mockApi.requests)?.tags)
    .toEqual(["Marcador Teste"]);
});

test("a tag list that fails warns the user", async ({ page, mockApi }) => {
  mockApi.override("GET /tag/list", {
    status: 500,
    json: { status: "error", message: "Falha ao carregar marcadores" },
  });

  await openFilters(page);
  await fieldByLabel(page, "Marcadores").click();

  await expect(page.getByText("Falha ao carregar marcadores")).toBeVisible();
});

test.describe("with the PEC integration", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("a patient found by name filters the search", async ({
    page,
    mockApi,
  }) => {
    mockApi.override("GET /names/search/:term", {
      json: {
        status: "success",
        data: [
          {
            idPatient: 4321,
            name: "Fulano Beltrano",
            birthdate: "1980-01-02",
            number: "00000000000",
          },
        ],
      },
    });

    await loginWithFeatures(page, mockApi, ["PEC"]);
    await openFilters(page);

    const name = fieldByLabel(page, "Nome Paciente");
    await name.click();
    await name.locator("input").fill("Fula");
    await option(page, "Fulano Beltrano").click();

    const searches = mockApi.requests.filter((r) =>
      r.path.startsWith("/names/search/"),
    );
    expect(searches.at(-1)?.path).toBe("/names/search/Fula");

    await page
      .getByRole("main")
      .getByRole("button", { name: "search" })
      .click();
    await expect
      .poll(() => lastSearchBody(mockApi.requests)?.idPatientByNameList)
      .toEqual([4321]);
  });

  test("a name search that fails warns the user", async ({ page, mockApi }) => {
    mockApi.override("GET /names/search/:term", {
      status: 500,
      json: { status: "error", message: "Falha na busca de nomes" },
    });

    await loginWithFeatures(page, mockApi, ["PEC"]);
    await openFilters(page);

    const name = fieldByLabel(page, "Nome Paciente");
    await name.click();
    await name.locator("input").fill("Fula");

    await expect(page.getByText("Falha na busca de nomes")).toBeVisible();
  });
});
