import type { Page } from "@playwright/test";

import { test, expect } from "../support/mockApi";
import type { MockApi } from "../support/mockApi";
import { loginWithAuth } from "../support/featureLogin";
import { fakeJwt } from "../support/token";
import {
  cacheKey,
  readStoredCache,
  webStorageText,
} from "../support/patientCache";

/**
 * The patient names cache (src/utils/patientCache.ts).
 *
 * Names resolved by the getname are kept between page loads, and between
 * logins, so a list of patients is not one name request per row every time.
 * On disk the cache is encrypted (AES-GCM, in IndexedDB) with a key the
 * backend hands to a logged-in session and the app keeps in memory only:
 * without a session the stored names cannot be read.
 *
 * The key comes with the login. A tab opened later asks the open tabs for it
 * (src/services/patientCacheKey.ts); only a session with no tab holding it
 * asks the backend (GET /names/cache-key) — as these tests do when they boot
 * from the saved storage state, where no tab ever logged in.
 */

const LIST = "/priorizacao/pacientes/cards";
// the default prescriptions fixture lists patient 99, born long enough ago
// for the name to be cacheable
const ID_PATIENT = 99;
const NAME = "Fulano Beltrano";
const LEGACY_KEY = "patientNamesCache_demo";

test.beforeEach(({ mockApi }) => {
  mockApi.override("POST /names", {
    json: [{ status: "success", idPatient: ID_PATIENT, name: NAME }],
  });
});

// The list loads when the page opens and again on "search", so a load asks for
// an uncached name more than once: the tests compare counts, before and after.
const nameRequests = (mockApi: MockApi) =>
  mockApi.requests.filter((r) => r.method === "POST" && r.path === "/names")
    .length;

const keyRequests = (mockApi: MockApi) =>
  mockApi.requests.filter(
    (r) => r.method === "GET" && r.path === "/names/cache-key",
  ).length;

const showList = async (page: Page, name = NAME) => {
  await page.getByRole("main").getByRole("button", { name: "search" }).click();
  await expect(page.getByText(name).first()).toBeVisible();
};

const openList = async (page: Page, name = NAME) => {
  await page.goto(LIST);
  await showList(page, name);
};

const storedNames = async (page: Page, key = cacheKey()) =>
  (await readStoredCache(page, key))?.entries.map(([, data]) => data.name) ??
  null;

/**
 * Waits until the app wrote the cache (it batches the writes). What is there
 * meanwhile may still be encrypted with another key: not readable yet.
 */
const expectStored = (page: Page, names: string[], key = cacheKey()) =>
  expect.poll(() => storedNames(page, key).catch(() => null)).toEqual(names);

test("names are stored encrypted, never in plain text", async ({ page }) => {
  await openList(page);
  await expectStored(page, [NAME]);

  const cache = await readStoredCache(page);
  expect(cache!.entries).toEqual([
    [String(ID_PATIENT), expect.objectContaining({ name: NAME, cache: true })],
  ]);
  // what is on disk is not readable
  expect(cache!.stored).not.toContain(NAME);
  expect(cache!.stored).not.toContain("Fulano");
  // and neither the names nor the key sit next to it
  const webStorage = await webStorageText(page);
  expect(webStorage).not.toContain("Fulano");
  expect(webStorage).not.toContain(cacheKey().key);
  expect(webStorage).not.toContain("patientNamesCache");
});

test("a reload takes the names from the stored cache", async ({
  page,
  mockApi,
}) => {
  await openList(page);
  await expectStored(page, [NAME]);
  const requested = nameRequests(mockApi);
  expect(requested).toBeGreaterThan(0);

  await page.reload();
  await showList(page);

  // the name on the screen came from the cache
  expect(nameRequests(mockApi)).toBe(requested);
  // no other tab had the key: each load asked the backend, once
  expect(keyRequests(mockApi)).toBe(2);
});

test.describe("across sessions", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the cache is still there after logging out and in again", async ({
    page,
    mockApi,
  }) => {
    await loginWithAuth(page, mockApi, {});
    await openList(page);
    await expectStored(page, [NAME]);
    const requested = nameRequests(mockApi);

    await page.getByText("E2E Test").first().click();
    await page.getByRole("menuitem", { name: "Sair" }).click();
    await expect(page.getByPlaceholder("Email")).toBeVisible();

    // logged out: the cache stays on disk, encrypted
    expect(await storedNames(page)).toEqual([NAME]);
    expect(await webStorageText(page)).not.toContain("Fulano");

    await loginWithAuth(page, mockApi, {});
    await openList(page);

    expect(nameRequests(mockApi)).toBe(requested);
    // both logins brought the key with them
    expect(keyRequests(mockApi)).toBe(0);
  });

  test("the key that came with the login reaches the tabs opened after it", async ({
    page,
    mockApi,
  }) => {
    await loginWithAuth(page, mockApi, {});
    await openList(page);
    await expectStored(page, [NAME]);
    const requested = nameRequests(mockApi);

    const tab = await page.context().newPage();
    await openList(tab);

    expect(keyRequests(mockApi)).toBe(0);
    expect(nameRequests(mockApi)).toBe(requested);
    expect(await webStorageText(tab)).not.toContain(cacheKey().key);
  });

  test("a login without the key (older backend) asks for it", async ({
    page,
    mockApi,
  }) => {
    await loginWithAuth(page, mockApi, { namesCacheKey: undefined });
    await openList(page);
    await expectStored(page, [NAME]);

    expect(keyRequests(mockApi)).toBe(1);
  });
});

test("a new tab takes the key from a tab that has it", async ({
  page,
  mockApi,
}) => {
  await openList(page);
  await expectStored(page, [NAME]);
  const requested = nameRequests(mockApi);
  expect(keyRequests(mockApi)).toBe(1);

  const tab = await page.context().newPage();
  await openList(tab);
  // and that tab can hand it on, even once the first one is gone
  await page.close();
  const another = await tab.context().newPage();
  await openList(another);

  // neither tab asked the backend, and both read the stored names
  expect(keyRequests(mockApi)).toBe(1);
  expect(nameRequests(mockApi)).toBe(requested);
});

test("a tab does not hand its key to a tab of another session", async ({
  page,
  mockApi,
}) => {
  await openList(page);
  await expectStored(page, [NAME]);
  expect(keyRequests(mockApi)).toBe(1);

  // another user logged in: the tokens, which every tab shares, are theirs
  const tab = await page.context().newPage();
  await tab.addInitScript((token) => {
    localStorage.setItem("ac1", token.substring(0, 10));
    localStorage.setItem("ac2", token.substring(10));
  }, fakeJwt(undefined, { sub: "2" }));
  await openList(tab);

  expect(keyRequests(mockApi)).toBe(2);
});

test("logging out in one tab takes the names out of the other tabs", async ({
  page,
}) => {
  await openList(page);
  const tab = await page.context().newPage();
  await openList(tab);

  await page.getByText("E2E Test").first().click();
  await page.getByRole("menuitem", { name: "Sair" }).click();
  await expect(page.getByPlaceholder("Email")).toBeVisible();

  // the other tab no longer has the name in memory
  await expect(tab.getByText(NAME)).toHaveCount(0);
  // the cache itself stays, for the next login
  expect(await storedNames(page)).toEqual([NAME]);
});

test("another user's key does not open the cache", async ({
  page,
  mockApi,
}) => {
  await openList(page);
  await expectStored(page, [NAME]);
  const requested = nameRequests(mockApi);

  const other = cacheKey(9);
  mockApi.override("GET /names/cache-key", {
    json: { status: "success", data: other },
  });
  await page.reload();
  await showList(page);

  // nothing readable for this key: the name was requested again
  expect(nameRequests(mockApi)).toBeGreaterThan(requested);
  // each user has a cache of their own
  await expectStored(page, [NAME], other);
  expect(await storedNames(page)).toEqual([NAME]);
});

test("a key that changed (backend secret rotated) starts the cache over", async ({
  page,
  mockApi,
}) => {
  await openList(page);
  await expectStored(page, [NAME]);
  const requested = nameRequests(mockApi);

  // same record, another key
  const rotated = { ...cacheKey(9), keyId: cacheKey().keyId };
  mockApi.override("GET /names/cache-key", {
    json: { status: "success", data: rotated },
  });
  await page.reload();
  await showList(page);

  expect(nameRequests(mockApi)).toBeGreaterThan(requested);
  await expectStored(page, [NAME], rotated);
});

test("without the key the names stay in memory only", async ({
  page,
  mockApi,
}) => {
  mockApi.override("GET /names/cache-key", {
    status: 500,
    json: { status: "error" },
  });

  await openList(page);

  // past the cache's write delay nothing was stored, in any storage
  await page.waitForTimeout(800);
  expect(await readStoredCache(page)).toBeNull();
  expect(await webStorageText(page)).not.toContain("Fulano");
  const requested = nameRequests(mockApi);

  await page.reload();
  await showList(page);
  expect(nameRequests(mockApi)).toBeGreaterThan(requested);
});

test("a backend without the endpoint answers something else: memory only", async ({
  page,
  mockApi,
}) => {
  // what GET /names/<id> would answer
  mockApi.override("GET /names/cache-key", {
    json: { status: "success", idPatient: 0, name: "Paciente 0" },
  });

  await openList(page);

  await page.waitForTimeout(800);
  expect(await readStoredCache(page)).toBeNull();
  expect(await webStorageText(page)).not.toContain("Fulano");
});

test("the plain-text cache of an older version is moved into the encrypted one", async ({
  page,
  mockApi,
}) => {
  const legacyName = "Maria Teste";
  await page.addInitScript(
    ([key, name, idPatient]) => {
      if (sessionStorage.getItem("e2e-legacy-seeded")) return;
      sessionStorage.setItem("e2e-legacy-seeded", "1");

      const entry = [String(idPatient), { idPatient, name, cache: true }];
      localStorage.setItem(key as string, JSON.stringify([entry]));
      // another schema's cache cannot be moved: it is only dropped
      localStorage.setItem("patientNamesCache_zztest", JSON.stringify([entry]));
    },
    [LEGACY_KEY, legacyName, ID_PATIENT] as const,
  );

  await openList(page, legacyName);

  // the old cache answered: no name was requested
  expect(nameRequests(mockApi)).toBe(0);
  await expectStored(page, [legacyName]);
  expect(await webStorageText(page)).not.toContain("patientNamesCache");
  expect(await webStorageText(page)).not.toContain(legacyName);

  await page.reload();
  await showList(page, legacyName);
  expect(nameRequests(mockApi)).toBe(0);
});

test("clearing the cache drops the stored one too", async ({
  page,
  mockApi,
}) => {
  await openList(page);
  await expectStored(page, [NAME]);
  const requested = nameRequests(mockApi);

  await page.goto("/configuracoes/usuario");
  await page
    .getByRole("button", { name: "Limpar cache de nomes dos pacientes" })
    .click();
  await expect(page.getByText("Cache limpo com sucesso!")).toBeVisible();

  await expect.poll(() => readStoredCache(page)).toBeNull();

  await openList(page);
  expect(nameRequests(mockApi)).toBeGreaterThan(requested);
});
