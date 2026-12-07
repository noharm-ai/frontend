import type { PatientData } from "./patientCache";

/**
 * Where the patient names cache lives on disk: one record per user and schema
 * in IndexedDB, encrypted with AES-GCM.
 *
 * The key comes from the backend, with the login, and is only ever held in
 * memory (services/patientCacheKey). What is on disk cannot be read without a
 * logged-in session, and the same user gets the same key at every login, so
 * the cache outlives the session.
 */

export type CacheEntries = [string, PatientData][];

/** The login's `namesCacheKey`, also what GET /names/cache-key answers. */
export type CacheKey = {
  /** base64 of the 32 bytes of an AES-256 key */
  key: string;
  /** id of the record the cache of this user and schema is stored under */
  keyId: string;
};

export interface Vault {
  /** Stored entries, or null when there are none or they cannot be read. */
  read(): Promise<CacheEntries | null>;
  /**
   * Replaces what is stored by what `merge` makes of it, or leaves it alone
   * when `merge` answers null. No other tab writes in between, so what
   * another tab stored is merged, not overwritten.
   *
   * `cleared` tells `merge` that the cache was cleared since this tab last
   * looked, by a clear it was not told of (`expect`): the names it holds
   * from before must not be written back.
   */
  update(
    merge: (
      stored: CacheEntries | null,
      cleared: boolean,
    ) => CacheEntries | null,
  ): Promise<void>;
  /**
   * Tells of a clear this tab knows of, its own or one another tab told it
   * of, each named by a token: `update` does not report it.
   */
  expect(token: string): void;
  /**
   * Drops what is stored, unless the clear named by `token` was already
   * made: every tab told of a clear makes it, and only the first one drops
   * anything, so the names stored after it stay.
   */
  clear(token: string): Promise<void>;
}

type StoredRecord = {
  v: number;
  /** token of the last clear: what is stored, if anything, came after it */
  cleared?: string;
  // absent in what a clear leaves: no names, only its token
  iv?: Uint8Array<ArrayBuffer>;
  data?: ArrayBuffer;
};

type Stored = { entries: CacheEntries | null; cleared: string | null };

const DB_NAME = "noharm-patient-names";
const STORE = "caches";
const FORMAT = 1;
const KEY_BYTES = 32;
const IV_BYTES = 12;
// IndexedDB has been seen to never answer (a broken profile, a browser bug):
// past this long an operation is given up on, as a failure.
const DB_TIMEOUT = 3000;
// How long a tab waits for the others to finish writing before giving up.
const LOCK_TIMEOUT = 10000;
const LOCK_PREFIX = "noharm-patient-names:";

const noAnswer = () => new Error("patient cache db did not answer");

/** Whether this browser can keep an encrypted cache at all. */
export function isVaultSupported(): boolean {
  return typeof indexedDB !== "undefined" && !!globalThis.crypto?.subtle;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let expired = false;
    const timer = setTimeout(() => {
      expired = true;
      reject(noAnswer());
    }, DB_TIMEOUT);

    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => {
      clearTimeout(timer);
      if (expired) {
        // answered after it was given up on: nobody is waiting for it
        request.result.close();
      } else {
        resolve(request.result);
      }
    };
    request.onerror = () => {
      clearTimeout(timer);
      expired = true;
      reject(request.error);
    };
    request.onblocked = () => {
      clearTimeout(timer);
      // given up on, but the request goes on: when it gets through, the
      // connection is closed instead of left open for good
      expired = true;
      reject(new Error("patient cache db is blocked"));
    };
  });
}

// One short-lived connection per operation: writes are already batched by the
// cache, and nothing is left open to block a later version upgrade.
async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      const timer = setTimeout(() => {
        reject(noAnswer());
        try {
          tx.abort();
        } catch {
          // already finished
        }
      }, DB_TIMEOUT);
      const fail = () => {
        clearTimeout(timer);
        reject(tx.error ?? request.error);
      };

      tx.oncomplete = () => {
        clearTimeout(timer);
        resolve(request.result);
      };
      tx.onerror = fail;
      tx.onabort = fail;
    });
  } finally {
    db.close();
  }
}

// Runs a task alone among the tabs, so one tab's read-then-write is not
// crossed by another's. A browser without Web Locks just runs it.
function alone<T>(name: string, task: () => Promise<T>): Promise<T> {
  const locks = globalThis.navigator?.locks;
  if (!locks) return task();

  const giveUp = new AbortController();
  const timer = setTimeout(() => giveUp.abort(), LOCK_TIMEOUT);

  return locks.request(name, { signal: giveUp.signal }, () => {
    clearTimeout(timer);
    return task();
  });
}

function decodeKey(key: unknown): Uint8Array<ArrayBuffer> {
  if (typeof key !== "string") {
    throw new Error("invalid patient cache key");
  }

  const bytes = Uint8Array.from(atob(key), (c) => c.charCodeAt(0));
  if (bytes.length !== KEY_BYTES) {
    throw new Error("invalid patient cache key");
  }
  return bytes;
}

/**
 * Opens the encrypted cache of one user and schema. Rejects when the key is
 * malformed or the browser has no WebCrypto / IndexedDB (e.g. a page served
 * without https): the caller then keeps the names in memory only.
 */
export async function openVault(cacheKey: CacheKey): Promise<Vault> {
  if (!isVaultSupported()) {
    throw new Error("encrypted storage is not available");
  }

  const { keyId } = cacheKey ?? {};
  if (typeof keyId !== "string" || !keyId) {
    throw new Error("invalid patient cache key");
  }

  const raw = decodeKey(cacheKey.key);
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
  raw.fill(0);

  // ties what is stored to its record and format: a record copied under
  // another id, or read as another format, does not decrypt
  const additionalData = new TextEncoder().encode(`${FORMAT}:${keyId}`);
  const lockName = LOCK_PREFIX + keyId;

  // The clear what is stored was at when this tab last looked, and the ones
  // it knows of: a clear that is neither was made without this tab knowing.
  let seen: string | null = null;
  const expected = new Set<string>();

  const get = () =>
    withStore<StoredRecord | undefined>("readonly", (store) =>
      store.get(keyId),
    );

  const load = async (): Promise<Stored> => {
    const record = await get();

    if (!record || record.v !== FORMAT) {
      return { entries: null, cleared: null };
    }

    const cleared = typeof record.cleared === "string" ? record.cleared : null;
    if (!record.iv || !record.data) {
      return { entries: null, cleared };
    }

    try {
      const plain = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: record.iv, additionalData },
        key,
        record.data,
      );
      const entries = JSON.parse(new TextDecoder().decode(plain));
      return { entries: Array.isArray(entries) ? entries : null, cleared };
    } catch {
      // another key (the backend secret changed) or a corrupted record:
      // start over, the next write replaces it
      return { entries: null, cleared };
    }
  };

  const write = async (
    entries: CacheEntries,
    cleared: string | null,
  ): Promise<void> => {
    const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const data = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData },
      key,
      new TextEncoder().encode(JSON.stringify(entries)),
    );
    const record: StoredRecord = { v: FORMAT, iv, data };
    if (cleared !== null) record.cleared = cleared;

    await withStore("readwrite", (store) => store.put(record, keyId));
  };

  return {
    async read() {
      const stored = await load();
      seen = stored.cleared;

      return stored.entries;
    },

    update(merge) {
      return alone(lockName, async () => {
        const stored = await load();
        const cleared =
          stored.cleared !== seen &&
          !(stored.cleared !== null && expected.has(stored.cleared));
        seen = stored.cleared;

        const next = merge(stored.entries, cleared);
        if (next) await write(next, stored.cleared);
      });
    },

    expect(token) {
      expected.add(token);
    },

    clear(token) {
      expected.add(token);

      return alone(lockName, async () => {
        const record = await get();
        if (record?.v === FORMAT && record.cleared === token) return;

        const tombstone: StoredRecord = { v: FORMAT, cleared: token };
        await withStore("readwrite", (store) => store.put(tombstone, keyId));
      });
    },
  };
}
