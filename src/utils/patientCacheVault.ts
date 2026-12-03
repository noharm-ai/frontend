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
  write(entries: CacheEntries): Promise<void>;
  clear(): Promise<void>;
}

type StoredRecord = {
  v: number;
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
};

const DB_NAME = "noharm-patient-names";
const STORE = "caches";
const FORMAT = 1;
const KEY_BYTES = 32;
const IV_BYTES = 12;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("patient cache db is blocked"));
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
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error ?? request.error);
      tx.onabort = () => reject(tx.error ?? request.error);
    });
  } finally {
    db.close();
  }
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
  if (typeof indexedDB === "undefined" || !globalThis.crypto?.subtle) {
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

  return {
    async read() {
      const record = await withStore<StoredRecord | undefined>(
        "readonly",
        (store) => store.get(keyId),
      );

      if (!record || record.v !== FORMAT) {
        return null;
      }

      try {
        const plain = await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: record.iv, additionalData },
          key,
          record.data,
        );
        const entries = JSON.parse(new TextDecoder().decode(plain));
        return Array.isArray(entries) ? entries : null;
      } catch {
        // another key (the backend secret changed) or a corrupted record:
        // start over, the next write replaces it
        return null;
      }
    },

    async write(entries) {
      const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
      const data = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv, additionalData },
        key,
        new TextEncoder().encode(JSON.stringify(entries)),
      );
      const record: StoredRecord = { v: FORMAT, iv, data };

      await withStore("readwrite", (store) => store.put(record, keyId));
    },

    async clear() {
      await withStore("readwrite", (store) => store.delete(keyId));
    },
  };
}
