import type { Page } from "@playwright/test";

import { test, expect } from "../support/mockApi";
import type { MockApi } from "../support/mockApi";
import { loadFixture } from "../support/defaultHandlers";
import { loginWithAuth, loginWithFeatures } from "../support/featureLogin";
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
const OTHER_ID = 98;
const OTHER_NAME = "Ciclano de Tal";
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

const logout = async (page: Page) => {
  await page.getByText("E2E Test").first().click();
  await page.getByRole("menuitem", { name: "Sair" }).click();
  await expect(page.getByPlaceholder("Email")).toBeVisible();
};

const clearCache = async (page: Page) => {
  await page.goto("/configuracoes/usuario");
  await page
    .getByRole("button", { name: "Limpar cache de nomes dos pacientes" })
    .click();
  await expect(page.getByText("Cache limpo com sucesso!")).toBeVisible();
};

/** The list of the prioritization, with its one prescription of a patient. */
const listOf = (idPatient: number) => {
  const list = loadFixture<{ data: Record<string, unknown>[] }>(
    "prescriptions/list.json",
  );
  list.data[0].idPatient = idPatient;
  list.data[0].namePatient = `Paciente ${idPatient}`;

  return { json: list };
};

/** An older version's plain-text cache, seeded once, before the app loads. */
const seedLegacyCache = (page: Page, name: string) =>
  page.addInitScript(
    ([key, name, idPatient]) => {
      if (sessionStorage.getItem("e2e-legacy-seeded")) return;
      sessionStorage.setItem("e2e-legacy-seeded", "1");

      const entry = [String(idPatient), { idPatient, name, cache: true }];
      localStorage.setItem(key as string, JSON.stringify([entry]));
      // another schema's cache cannot be moved: it is only dropped
      localStorage.setItem("patientNamesCache_zztest", JSON.stringify([entry]));
    },
    [LEGACY_KEY, name, ID_PATIENT] as const,
  );

const showList = async (page: Page, name = NAME) => {
  await page.getByRole("main").getByRole("button", { name: "search" }).click();
  await expect(page.getByText(name).first()).toBeVisible();
};

const openList = async (page: Page, name = NAME) => {
  await page.goto(LIST);
  await showList(page, name);
};

/** The same user comes back from the identity provider, in a tab. */
const loginBySso = async (
  tab: Page,
  mockApi: MockApi,
  overrides: Record<string, unknown> = {},
) => {
  mockApi.override("GET /auth-provider/:schema", {
    json: { status: "success", data: { flow: "implicit" } },
  });
  mockApi.override("POST /auth-provider", {
    json: {
      status: "success",
      data: { ...loadFixture("auth/authenticate.json"), ...overrides },
    },
  });
  await tab.goto("/login-callback/demo#id_token=e2e");
  await expect(tab.getByText("E2E Test").first()).toBeVisible();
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

    await logout(page);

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

  test("logging in again in another tab keeps the names of the open ones", async ({
    page,
    mockApi,
  }) => {
    await loginWithAuth(page, mockApi, {});
    await openList(page);
    await expectStored(page, [NAME]);
    const requested = nameRequests(mockApi);

    // the same user comes back from the identity provider in another tab:
    // nothing changed for the first one
    const tab = await page.context().newPage();
    await loginBySso(tab, mockApi);
    await openList(tab);

    await expect(page.getByText(NAME).first()).toBeVisible();
    expect(nameRequests(mockApi)).toBe(requested);
    expect(keyRequests(mockApi)).toBe(0);
  });

  test("the names come back to the other tabs once logged in again", async ({
    page,
    mockApi,
  }) => {
    await loginWithAuth(page, mockApi, {});
    await openList(page);
    const tab = await page.context().newPage();
    await openList(tab);
    await expectStored(page, [NAME]);
    const requested = nameRequests(mockApi);

    await logout(page);
    await expect(tab.getByText(NAME)).toHaveCount(0);

    // the other tab opens the cache of the new session by itself
    await loginWithAuth(page, mockApi, {});
    await expect(tab.getByText(NAME).first()).toBeVisible();
    expect(nameRequests(mockApi)).toBe(requested);
    expect(keyRequests(mockApi)).toBe(0);
  });

  test("a schema without getname drops the plain-text cache of an older version", async ({
    page,
    mockApi,
  }) => {
    await seedLegacyCache(page, "Maria Teste");
    await loginWithFeatures(page, mockApi, ["DISABLE_GETNAME"]);

    // no cache is ever opened there to take it over
    await expect
      .poll(() => webStorageText(page))
      .not.toContain("patientNamesCache");
    expect(keyRequests(mockApi)).toBe(0);
  });

  test("a second load keeps the loading state of the names still on their way", async ({
    page,
    mockApi,
  }) => {
    // no key: the names live in memory only, and nothing waits for the cache
    mockApi.override("GET /names/cache-key", {
      status: 500,
      json: { status: "error" },
    });
    // the getname takes a token of its own: the first comes at once, the
    // next one only when the test lets it
    let tokens = 0;
    let releaseToken = () => {};
    const tokenHeld = new Promise<void>((resolve) => (releaseToken = resolve));
    mockApi.override("GET /names/auth-token", async (route) => {
      tokens += 1;
      if (tokens > 1) await tokenHeld;
      await route.fulfill({ json: { status: "success", data: "e2e-token" } });
    });
    // and the names do not answer until the test lets them
    let releaseNames = () => {};
    const namesHeld = new Promise<void>((resolve) => (releaseNames = resolve));
    mockApi.override("POST /names", async (route) => {
      await namesHeld;
      await route.fulfill({
        json: [{ status: "success", idPatient: ID_PATIENT, name: NAME }],
      });
    });

    await loginWithAuth(page, mockApi, {
      getnameType: "auth",
      namesCacheKey: undefined,
    });
    await page.goto(LIST);
    // the list loaded and asked for the name, which is on its way
    await expect.poll(() => nameRequests(mockApi)).toBe(1);
    const card = page.getByRole("main");
    await expect(card.locator(".ant-spin").first()).toBeVisible();

    // a second load of the same patients, held at its token
    await card.getByRole("button", { name: "search" }).click();
    await expect.poll(() => tokens).toBe(2);

    // the name of the first one is still loading, not given up on
    await expect(card.locator(".ant-spin").first()).toBeVisible();
    await expect(card.getByText(`Paciente ${ID_PATIENT}`)).toHaveCount(0);

    releaseToken();
    releaseNames();
    await expect(page.getByText(NAME).first()).toBeVisible();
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

test("a login in another tab keeps the names a tab only has in memory", async ({
  page,
  mockApi,
}) => {
  // as in a page served without https: this tab stores nothing and never
  // had a key, its names are in memory only
  await page.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", { value: undefined });
  });
  await openList(page);
  expect(keyRequests(mockApi)).toBe(0);

  const tab = await page.context().newPage();
  await loginBySso(tab, mockApi);
  await openList(tab);

  // the same session: its names are still its own
  await expect(page.getByText(NAME).first()).toBeVisible();
});

test("a session that shows no names takes them out of every tab", async ({
  page,
  mockApi,
}) => {
  await openList(page);
  await expectStored(page, [NAME]);

  // the same user, in the same schema, starts a session without names (a
  // training recording): the backend gives it no key
  mockApi.override("GET /names/cache-key", {
    json: { status: "success", data: null },
  });
  const tab = await page.context().newPage();
  await loginBySso(tab, mockApi, {
    namesCacheKey: null,
    userFeatures: ["DISABLE_GETNAME"],
  });

  // the names of the session before are not on any screen
  await expect(page.getByText(NAME)).toHaveCount(0);
  await tab.goto(LIST);
  await expect(tab.getByText(`Paciente ${ID_PATIENT}`).first()).toBeVisible();
  await expect(tab.getByText(NAME)).toHaveCount(0);
  // what is stored stays, closed, for the sessions that do show them
  expect(await storedNames(page)).toEqual([NAME]);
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
  await tab.addInitScript(
    (token) => {
      localStorage.setItem("ac1", token.substring(0, 10));
      localStorage.setItem("ac2", token.substring(10));
    },
    fakeJwt(undefined, { sub: "2" }),
  );
  await openList(tab);

  expect(keyRequests(mockApi)).toBe(2);
});

test("logging out in one tab takes the names out of the other tabs", async ({
  page,
}) => {
  await openList(page);
  const tab = await page.context().newPage();
  await openList(tab);

  await logout(page);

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

test("the key is asked for again later without holding the names back", async ({
  page,
  mockApi,
}) => {
  await page.clock.install();
  mockApi.override("GET /names/cache-key", {
    status: 500,
    json: { status: "error" },
  });
  await openList(page);
  expect(keyRequests(mockApi)).toBe(1);

  // past the wait the key is asked for again, and this time the backend
  // takes its time to answer
  await page.clock.fastForward(61_000);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  mockApi.override("GET /names/cache-key", async (route) => {
    await held;
    await route.fulfill({ json: { status: "success", data: cacheKey() } });
  });
  mockApi.override("POST /prescriptions", listOf(OTHER_ID));
  mockApi.override("POST /names", {
    json: [{ status: "success", idPatient: OTHER_ID, name: OTHER_NAME }],
  });

  // the names do not wait for it
  await showList(page, OTHER_NAME);
  await expect.poll(() => keyRequests(mockApi)).toBe(2);

  // and when it comes, the ones resolved meanwhile are stored
  release();
  await expectStored(page, [NAME, OTHER_NAME]);
});

test("names whose write failed are written by a later try", async ({
  page,
}) => {
  await page.clock.install();
  await page.addInitScript(() => {
    // the first write to IndexedDB fails
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      if (!sessionStorage.getItem("e2e-put-failed")) {
        sessionStorage.setItem("e2e-put-failed", "1");
        throw new DOMException("e2e", "UnknownError");
      }
      return put.apply(this, args);
    };
  });

  await openList(page);
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("e2e-put-failed")))
    .toBe("1");
  expect(await readStoredCache(page)).toBeNull();

  // no other name arrives: the write is tried again by itself
  await page.clock.fastForward(31_000);
  await expectStored(page, [NAME]);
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
  await seedLegacyCache(page, legacyName);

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

  await clearCache(page);

  await expect.poll(() => readStoredCache(page)).toBeNull();

  await openList(page);
  expect(nameRequests(mockApi)).toBeGreaterThan(requested);
});

test("a cache cleared while it could not be opened stays cleared", async ({
  page,
  mockApi,
}) => {
  await openList(page);
  await expectStored(page, [NAME]);

  // the key cannot be had: the stored cache is out of reach when it is cleared
  mockApi.override("GET /names/cache-key", {
    status: 500,
    json: { status: "error" },
  });
  await clearCache(page);
  expect(await storedNames(page)).toEqual([NAME]);

  // a later page load, with the key again, drops it before reading it
  mockApi.override("GET /names/cache-key", {
    json: { status: "success", data: cacheKey() },
  });
  const requested = nameRequests(mockApi);
  await openList(page);

  expect(nameRequests(mockApi)).toBeGreaterThan(requested);
  // what told it to holds no name, and is gone
  expect(await webStorageText(page)).not.toContain("patientNamesDiscard");
});

test.describe("between tabs", () => {
  test("clearing the cache in one tab clears it in the others", async ({
    page,
    mockApi,
  }) => {
    await openList(page);
    await expectStored(page, [NAME]);

    const tab = await page.context().newPage();
    await clearCache(tab);

    // the name left the memory of the tab that was showing it
    await expect(page.getByText(NAME)).toHaveCount(0);
    await expect.poll(() => readStoredCache(page)).toBeNull();

    // so its next write stores what the getname says now, not what it had
    const renamed = "Maria Teste";
    mockApi.override("POST /names", {
      json: [{ status: "success", idPatient: ID_PATIENT, name: renamed }],
    });
    await showList(page, renamed);
    await expectStored(page, [renamed]);
  });

  test("a tab that was not told of a clear does not write the cleared names back", async ({
    page,
    mockApi,
  }) => {
    // this tab never hears the others clear the cache: as when its write
    // comes right after the clear, before the word of it
    await page.addInitScript(() => {
      const Real = window.BroadcastChannel;
      window.BroadcastChannel = class extends Real {
        constructor(name: string) {
          super(name);
          if (name === "noharm-patient-names") {
            Object.defineProperty(this, "onmessage", {
              get: () => null,
              set: () => {},
            });
          }
        }
      };
    });
    await openList(page);
    await expectStored(page, [NAME]);

    const tab = await page.context().newPage();
    await clearCache(tab);
    await expect.poll(() => readStoredCache(page)).toBeNull();
    await expect(page.getByText(NAME).first()).toBeVisible();

    // its next write finds the cache cleared: the name it held from before
    // does not go back to the disk
    mockApi.override("POST /prescriptions", listOf(OTHER_ID));
    mockApi.override("POST /names", {
      json: [{ status: "success", idPatient: OTHER_ID, name: OTHER_NAME }],
    });
    await showList(page, OTHER_NAME);
    await page.waitForTimeout(1500);
    expect(await readStoredCache(page)).toBeNull();

    // and from then on it stores what it resolves
    await showList(page, OTHER_NAME);
    await expectStored(page, [OTHER_NAME]);
  });

  test("a tab does not overwrite the names another tab stored", async ({
    page,
    mockApi,
  }) => {
    // this tab opens the cache while the getname is failing: it has no name
    mockApi.override("POST /names", { status: 500, json: [] });
    await page.goto(LIST);
    await page
      .getByRole("main")
      .getByRole("button", { name: "search" })
      .click();
    await expect.poll(() => nameRequests(mockApi)).toBeGreaterThan(0);

    // another tab resolves a patient and stores it
    mockApi.override("POST /prescriptions", listOf(OTHER_ID));
    mockApi.override("POST /names", {
      json: [{ status: "success", idPatient: OTHER_ID, name: OTHER_NAME }],
    });
    const tab = await page.context().newPage();
    await openList(tab, OTHER_NAME);
    await expectStored(tab, [OTHER_NAME]);

    // the first one resolves its own and writes: both are stored
    mockApi.override("POST /prescriptions", listOf(ID_PATIENT));
    mockApi.override("POST /names", {
      json: [{ status: "success", idPatient: ID_PATIENT, name: NAME }],
    });
    await showList(page);
    await expectStored(page, [OTHER_NAME, NAME]);
  });
});

test.describe("a browser that cannot keep the encrypted cache", () => {
  test("shows the names even when IndexedDB never answers", async ({
    page,
    mockApi,
  }) => {
    await page.addInitScript(() => {
      // a request nothing ever comes out of: neither success nor error
      IDBFactory.prototype.open = () => ({}) as IDBOpenDBRequest;
    });

    await page.goto(LIST);
    await page
      .getByRole("main")
      .getByRole("button", { name: "search" })
      .click();

    // the cache is given up on, and the names come from the getname
    await expect(page.getByText(NAME).first()).toBeVisible({ timeout: 15000 });
    expect(nameRequests(mockApi)).toBeGreaterThan(0);
  });

  test("drops the plain-text cache of an older version", async ({
    page,
    mockApi,
  }) => {
    await seedLegacyCache(page, "Maria Teste");
    await page.addInitScript(() => {
      // as in a page served without https
      Object.defineProperty(window, "indexedDB", { value: undefined });
    });

    await openList(page);

    // nothing to store the names in: they were requested, and the old cache
    // was not left behind
    expect(nameRequests(mockApi)).toBeGreaterThan(0);
    expect(keyRequests(mockApi)).toBe(0);
    const webStorage = await webStorageText(page);
    expect(webStorage).not.toContain("patientNamesCache");
    expect(webStorage).not.toContain("Maria");
  });
});
