import type { Page } from "@playwright/test";

/**
 * The encrypted patient names cache (src/utils/patientCache.ts): the key the
 * mocked GET /names/cache-key answers, and readers of what the app stored.
 *
 * The key is built from a seed, not written down, so no secret-looking
 * literal sits in the repository; another seed stands for another user.
 */
export const cacheKey = (seed = 7) => ({
  key: Buffer.alloc(32, seed).toString("base64"),
  keyId: `e2e-cache-${seed}`,
});

export type StoredCache = {
  /** [id, data] pairs, least recently used first, decrypted with the key */
  entries: [string, { name: string; cache: boolean }][];
  /** the encrypted bytes as they sit on disk, one character per byte */
  stored: string;
};

/**
 * Reads the cache the app stored for a key straight from IndexedDB. Null when
 * no names are stored for it. Throws when the key does not decrypt it.
 */
export const readStoredCache = (
  page: Page,
  key = cacheKey(),
): Promise<StoredCache | null> =>
  page.evaluate(async ({ key, keyId }) => {
    const DB_NAME = "noharm-patient-names";

    // opening a database that is not there would create it without its
    // store, and the app would then fail to use it
    const databases = await indexedDB.databases();
    if (!databases.some((db) => db.name === DB_NAME)) {
      return null;
    }

    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const record = await new Promise<any>((resolve, reject) => {
      const request = db
        .transaction("caches", "readonly")
        .objectStore("caches")
        .get(keyId);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();

    // a cleared cache leaves a record without names: only the clear's token
    if (!record?.data) {
      return null;
    }

    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      Uint8Array.from(atob(key), (c) => c.charCodeAt(0)),
      "AES-GCM",
      false,
      ["decrypt"],
    );
    const plain = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: record.iv,
        additionalData: new TextEncoder().encode(`${record.v}:${keyId}`),
      },
      cryptoKey,
      record.data,
    );

    return {
      entries: JSON.parse(new TextDecoder().decode(plain)),
      stored: Array.from(new Uint8Array(record.data), (byte) =>
        String.fromCharCode(byte),
      ).join(""),
    };
  }, key);

/** Everything the page keeps in localStorage and sessionStorage, as text. */
export const webStorageText = (page: Page): Promise<string> =>
  page.evaluate(() =>
    [localStorage, sessionStorage]
      .flatMap((storage) => Object.entries(storage))
      .map(([key, value]) => `${key}=${value}`)
      .join("\n"),
  );
