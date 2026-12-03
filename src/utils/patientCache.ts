import { getStorageItem, getStorageKeys, removeStorageItem } from "./storage";
import { openVault } from "./patientCacheVault";
import type { CacheEntries, CacheKey, Vault } from "./patientCacheVault";

/**
 * Cache of the patient names resolved by the hospital's getname, so a list of
 * patients is not one request per row at every page load.
 *
 * Reads and writes are synchronous, on a Map in memory. On disk the cache is
 * encrypted (see patientCacheVault): it is only read and written once the
 * session's key arrived (`unlock`), and until then, or when the key cannot be
 * had, the names live in memory only. Nothing is ever stored in plain text.
 */

export type PatientData = {
  idPatient: number | string;
  name: string;
  cache: boolean;
  [k: string]: unknown;
};

export type Cache = Record<string, PatientData>;

type Listener = () => void;

/** Fetches the key of the logged-in user's cache. */
export type KeyLoader = () => Promise<CacheKey>;

// Upper bound of cached patients per schema. Least recently used entries are
// evicted first, keeping memory usage and the stored payload bounded.
const MAX_ENTRIES = 5000;
const PERSIST_DELAY = 500;
// After the key could not be had, how long until it is asked for again.
const UNLOCK_RETRY_DELAY = 60000;
// localStorage keys of the plain-text cache older versions wrote, per schema.
const LEGACY_PREFIX = "patientNamesCache_";

const listeners = new Set<Listener>();

function getSchema(): string {
  return getStorageItem("schema") ?? "default";
}

// Entries are kept as an array of [id, data] ordered from least to most
// recently used. A plain object would not keep that order, since numeric-like
// keys are always iterated in ascending order.
function validEntries(parsed: unknown): CacheEntries {
  if (Array.isArray(parsed)) {
    return parsed.filter(
      (entry): entry is [string, PatientData] =>
        Array.isArray(entry) && isValidEntry(entry[0], entry[1]),
    );
  }

  if (parsed && typeof parsed === "object") {
    // oldest format: plain object without usage order
    return Object.entries(parsed as Cache).filter(([key, data]) =>
      isValidEntry(key, data),
    );
  }

  return [];
}

// The plain-text cache an older version left in localStorage for a schema.
function readLegacy(schema: string): CacheEntries {
  const raw = getStorageItem(LEGACY_PREFIX + schema);
  try {
    return raw ? validEntries(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

// Drops every plain-text cache, of this schema and of the others: the ones of
// other schemas cannot be moved (each has its own key) and must not stay.
function removeLegacy(): void {
  getStorageKeys(LEGACY_PREFIX).forEach(removeStorageItem);
}

// Discards malformed entries, e.g. leftovers written by an older app version
// reading the current format, so they are fetched again.
function isValidEntry(key: unknown, data: unknown): data is PatientData {
  return (
    typeof key === "string" &&
    data !== null &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    String((data as PatientData).idPatient) === key
  );
}

// Evicts the least recently used entries in place.
function trim(cache: Map<string, PatientData>): void {
  if (cache.size <= MAX_ENTRIES) return;

  const excess = cache.size - MAX_ENTRIES;
  const keys = cache.keys();
  for (let i = 0; i < excess; i++) {
    cache.delete(keys.next().value as string);
  }
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;
// Writes run one after the other, so an older snapshot never lands on a newer.
let writing: Promise<void> = Promise.resolve();

// Writes are batched: many names usually arrive at once (one request per
// patient), and encrypting the whole cache for each one is expensive.
function schedulePersist(): void {
  if (persistTimer || !vault) return;
  persistTimer = setTimeout(flush, PERSIST_DELAY);
}

// Takes the snapshot now and writes it in the background. The write may not
// finish when the page is going away: what is lost is fetched again.
function flush(): void {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  if (!vault) return;

  const target = vault;
  const entries = Array.from(mem.entries());
  writing = writing.then(() => target.write(entries)).catch(() => {});
}

// Removes what is stored, after the writes already on their way.
function dropStored(): void {
  if (!vault) return;

  const target = vault;
  writing = writing.then(() => target.clear()).catch(() => {});
}

if (typeof window !== "undefined") {
  const flushPending = () => {
    if (persistTimer) flush();
  };
  window.addEventListener("pagehide", flushPending);
  // fires earlier than pagehide, while the page can still finish the write
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushPending();
  });
}

function notify(): void {
  listeners.forEach((fn) => fn());
}

let currentSchema: string | null = null;
let mem = new Map<string, PatientData>();
let loadingIds = new Set<string>();
// The stored cache of this session, once its key arrived.
let vault: Vault | null = null;
// Set from the moment the key is asked for; never rejects.
let unlocking: Promise<void> | null = null;
let unlockFailedAt = 0;
// Bumped whenever the session changes, so the answer of an unlock started in
// the previous one is dropped.
let generation = 0;
// The cache was cleared before the stored one could be read.
let discardStored = false;

// Forgets everything in memory. What is stored stays, for the next unlock.
function reset(): void {
  if (persistTimer) flush();
  generation++;
  mem = new Map();
  loadingIds = new Set();
  vault = null;
  unlocking = null;
  unlockFailedAt = 0;
  discardStored = false;
}

// The schema is shared by every tab: a switch made in another one is noticed
// here, on the next access.
function ensureSchemaLoaded(): void {
  const schema = getSchema();
  if (schema !== currentSchema) {
    if (currentSchema !== null) reset();
    currentSchema = schema;
  }
}

// Merges the stored cache under what was resolved while the key was on its
// way, and moves an older version's plain-text cache into the encrypted one.
function hydrate(stored: CacheEntries | null): void {
  const legacy = discardStored ? [] : readLegacy(getSchema());
  const older = discardStored ? [] : [...legacy, ...validEntries(stored)];
  const newer = Array.from(mem.entries());
  const changed = legacy.length > 0 || newer.length > 0;

  mem = new Map();
  [...older, ...newer].forEach(([key, data]) => {
    mem.delete(key);
    mem.set(key, data);
  });
  trim(mem);

  // the cache was cleared while it was being opened
  if (discardStored) dropStored();
  discardStored = false;

  if (changed) flush();
  removeLegacy();
  notify();
}

/**
 * Opens the stored cache of the logged-in user, fetching its key with
 * `loadKey`. Safe to call at will: the key is asked for once per page load,
 * and every caller shares that request. Never rejects: when the key or the
 * storage cannot be had the names stay in memory only, and the key is asked
 * for again after a while.
 *
 * Await it before checking the cache to decide what to request, otherwise the
 * names stored by a previous page load are requested again.
 */
export function unlock(loadKey: KeyLoader): Promise<void> {
  ensureSchemaLoaded();

  if (unlocking) return unlocking;
  if (Date.now() - unlockFailedAt < UNLOCK_RETRY_DELAY) {
    return Promise.resolve();
  }

  const started = generation;
  unlocking = (async () => {
    try {
      const opened = await openVault(await loadKey());
      const stored = await opened.read();
      if (started !== generation) return;

      vault = opened;
      hydrate(stored);
    } catch {
      if (started !== generation) return;

      unlocking = null;
      unlockFailedAt = Date.now();
    }
  })();

  return unlocking;
}

/** Whether the stored cache of this session has been read into memory. */
export function isOpen(): boolean {
  ensureSchemaLoaded();
  return vault !== null;
}

/**
 * Forgets the names and the key held in memory: call it when the session ends
 * or changes (logout, login, schema switch). The stored cache is kept, and is
 * read again by the next `unlock` of the same user.
 */
export function lock(): void {
  reset();
  notify();
}

function put(data: PatientData): void {
  const key = String(data.idPatient);
  loadingIds.delete(key);
  mem.delete(key);
  mem.set(key, data);
}

export function markLoading(ids: (number | string)[]): void {
  ensureSchemaLoaded();
  ids.forEach((id) => loadingIds.add(String(id)));
  notify();
}

export function isPatientLoading(id: number | string): boolean {
  ensureSchemaLoaded();
  return loadingIds.has(String(id));
}

export function getPatient(id: number | string): PatientData | undefined {
  ensureSchemaLoaded();
  const key = String(id);
  const data = mem.get(key);
  if (data) {
    // mark as recently used (in memory only, persisted on the next write)
    mem.delete(key);
    mem.set(key, data);
  }
  return data;
}

// Reads a cached patient without marking it as recently used, for bulk lookups
// that should not reorder the LRU (e.g. resolving a whole report).
export function peekPatient(id: number | string): PatientData | undefined {
  ensureSchemaLoaded();
  return mem.get(String(id));
}

export function setPatient(data: PatientData): void {
  ensureSchemaLoaded();
  put(data);
  trim(mem);
  schedulePersist();
  notify();
}

export function setPatients(list: Cache): void {
  ensureSchemaLoaded();
  const keys = Object.keys(list);

  if (keys.length === 0) {
    notify();
    return;
  }

  keys.forEach((key) => put(list[key]));
  trim(mem);
  schedulePersist();
  notify();
}

export function clearLoading(ids: (number | string)[]): void {
  ensureSchemaLoaded();
  ids.forEach((id) => loadingIds.delete(String(id)));
  notify();
}

export function clearCache(): void {
  ensureSchemaLoaded();
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  mem = new Map();
  removeStorageItem(LEGACY_PREFIX + getSchema());

  if (vault) {
    dropStored();
  } else {
    // not open yet: the stored cache is dropped as soon as it is
    discardStored = true;
  }

  notify();
}

export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
