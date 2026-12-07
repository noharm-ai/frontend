import {
  getStorageItem,
  getStorageKeys,
  removeStorageItem,
  setStorageItem,
} from "./storage";
import { isVaultSupported, openVault } from "./patientCacheVault";
import type { CacheEntries, CacheKey, Vault } from "./patientCacheVault";
import { currentSession } from "./session";

/**
 * Cache of the patient names resolved by the hospital's getname, so a list of
 * patients is not one request per row at every page load.
 *
 * Reads and writes are synchronous, on a Map in memory. On disk the cache is
 * encrypted (see patientCacheVault): it is only read and written once the
 * session's key arrived (`unlock`), and until then, or when the key cannot be
 * had, the names live in memory only. Nothing is ever stored in plain text.
 *
 * Every tab has its own copy in memory and they share the one on disk: a tab
 * merges what the others stored before it writes, and a cache cleared in one
 * tab is cleared in all of them.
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
// After a write failed, how long until it is tried again by itself.
const PERSIST_RETRY_DELAY = 30000;
// After the key could not be had, how long until it is asked for again.
const UNLOCK_RETRY_DELAY = 60000;
// localStorage keys of the plain-text cache older versions wrote, per schema.
const LEGACY_PREFIX = "patientNamesCache_";
// localStorage mark of a cache cleared while it could not be opened, per
// session: it holds no name, only the token of the clear still to be made.
const DISCARD_PREFIX = "patientNamesDiscard_";
const CHANNEL_NAME = "noharm-patient-names";

// `token` names the clear, so every tab makes the same one (see the vault).
type Message = { type: "cleared"; session: string; token?: string };

const channel =
  typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel(CHANNEL_NAME)
    : null;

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

// Drops every plain-text cache an older version left, of this schema and of
// the others: the ones of other schemas cannot be moved (each has its own
// key) and must not stay.
function removeLegacyCache(): void {
  legacySwept = true;
  getStorageKeys(LEGACY_PREFIX).forEach(removeStorageItem);
}

let legacySwept = false;

/**
 * Drops the plain-text caches of an older version where no cache is ever
 * opened to take them over (a schema without getname). Cheap to call at
 * every render: the storage is gone through once per page load.
 */
export function sweepLegacyCache(): void {
  if (!legacySwept) removeLegacyCache();
}

function newToken(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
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

function sameData(a: PatientData, b: PatientData): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

// What is stored, brought up to date by the names of a tab: the ones it
// resolved (`resolved`) replace the stored ones, the ones it only read do
// not, since another tab may have resolved them again. Ordered by this tab's
// use, with what only the other tabs know as the least recently used.
function mergeStored(
  stored: CacheEntries,
  mine: CacheEntries,
  resolved: Set<string>,
): Map<string, PatientData> {
  const merged = new Map(stored);

  mine.forEach(([key, data]) => {
    const theirs = merged.get(key);
    const kept =
      !theirs || resolved.has(key) || sameData(theirs, data) ? data : theirs;

    merged.delete(key);
    merged.set(key, kept);
  });
  trim(merged);

  return merged;
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;
let persistAt = 0;
// Writes run one after the other, so an older snapshot never lands on a newer.
let writing: Promise<void> = Promise.resolve();

// Writes are batched: many names usually arrive at once (one request per
// patient), and encrypting the whole cache for each one is expensive.
function schedulePersist(delay = PERSIST_DELAY): void {
  if (!vault) return;

  const at = Date.now() + delay;
  if (persistTimer) {
    // a write is due sooner, or as soon: it takes these names with it
    if (persistAt <= at) return;
    clearTimeout(persistTimer);
  }
  persistAt = at;
  persistTimer = setTimeout(flush, delay);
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
  const resolved = fresh;
  const taken = clears;
  fresh = new Set();

  writing = writing
    .then(() =>
      target.update((stored, cleared) => {
        // cleared meanwhile, here or in another tab: these names are gone
        if (taken !== clears) return null;
        if (cleared) {
          // by a tab whose word did not get here yet: the names this tab
          // holds are from before, and are not written back
          if (target === vault) forgetNames();
          return null;
        }

        const merged = mergeStored(validEntries(stored), entries, resolved);
        if (target === vault) adopt(merged);

        return Array.from(merged.entries());
      }),
    )
    .catch(() => {
      // not written: these are still to be stored, by a later write
      if (target === vault && taken === clears) {
        resolved.forEach((key) => fresh.add(key));
        schedulePersist(PERSIST_RETRY_DELAY);
      }
    });
}

// Takes into memory what the other tabs stored. The names resolved here
// while the write was on its way stay as they are.
function adopt(merged: Map<string, PatientData>): void {
  const next = mergeStored(
    Array.from(merged.entries()),
    Array.from(mem.entries()),
    fresh,
  );
  const changed =
    next.size !== mem.size ||
    Array.from(next).some(([key, data]) => mem.get(key) !== data);

  mem = next;
  if (changed) notify();
}

// Removes what is stored, after the writes already on their way.
function dropStored(token: string): void {
  if (!vault) return;

  const target = vault;
  target.expect(token);
  writing = writing.then(() => target.clear(token)).catch(() => {});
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
// Names resolved in this tab since its last write.
let fresh = new Set<string>();
// Bumped when the cache is cleared, here or in another tab: a write taken
// before that is not made.
let clears = 0;
// The stored cache of this session, once its key arrived.
let vault: Vault | null = null;
// The attempt to open the stored cache on its way, or the one that opened
// it; never rejects.
let unlocking: Promise<void> | null = null;
// An attempt of this session failed: the next ones are not waited for.
let unlockFailed = false;
let unlockFailedAt = 0;
// The session the names in memory belong to, from the first one put there.
let owner: string | null = null;
// Bumped whenever the session changes, so the answer of an unlock started in
// the previous one is dropped.
let generation = 0;
// Token of the clear made, in this page load, before the stored cache was
// read: it is still to be made there.
let discardStored: string | null = null;

// Forgets everything in memory. What is stored stays, for the next unlock.
function reset(): void {
  if (persistTimer) flush();
  generation++;
  mem = new Map();
  loadingIds = new Set();
  fresh = new Set();
  vault = null;
  unlocking = null;
  unlockFailed = false;
  unlockFailedAt = 0;
  owner = null;
  discardStored = null;
}

function discardMark(): string | null {
  const session = currentSession();
  return session ? DISCARD_PREFIX + session : null;
}

// The clear made while the cache could not be opened, if any, in this page
// load (in memory) or in an earlier one (the mark left in storage): a reload
// or a logout in between must not bring the cleared names back.
function takeDiscard(): string | null {
  const mark = discardMark();
  const marked = mark ? getStorageItem(mark) : null;
  if (mark) removeStorageItem(mark);

  const token = discardStored ?? marked;
  discardStored = null;

  return token;
}

// Forgets the names this tab has in memory.
function forgetNames(): void {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  mem = new Map();
  fresh = new Set();
  clears++;
  notify();
}

// Forgets the names, in memory and on disk, by the clear `token` names.
function dropNames(token: string): void {
  forgetNames();

  if (vault) {
    dropStored(token);
  } else {
    // not open yet: what is stored is dropped as soon as it is
    discardStored = token;
  }
}

if (channel) {
  channel.onmessage = ({ data }: MessageEvent<Message>) => {
    // cleared in another tab of this session: the names this tab holds would
    // otherwise be written back by its next write
    if (data?.type === "cleared" && data.session === currentSession()) {
      ensureSchemaLoaded();
      dropNames(data.token ?? newToken());
    }
  };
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
  const token = takeDiscard();
  const discard = token !== null;
  const legacy = discard ? [] : readLegacy(getSchema());
  const older = discard ? [] : [...legacy, ...validEntries(stored)];
  const newer = Array.from(mem.entries());
  const changed = legacy.length > 0 || newer.length > 0;

  mem = new Map();
  [...older, ...newer].forEach(([key, data]) => {
    mem.delete(key);
    mem.set(key, data);
  });
  trim(mem);

  // the cache was cleared while it could not be opened
  if (token !== null) dropStored(token);

  if (changed) flush();
  removeLegacyCache();
  notify();
}

/**
 * Opens the stored cache of the logged-in user, fetching its key with
 * `loadKey`. Safe to call at will: the key is asked for once per page load,
 * and every caller shares that request. Never rejects: when the key or the
 * storage cannot be had the names stay in memory only, and the key is asked
 * for again after a while. That later attempt is not waited for: it would
 * hold the names back each time, for as long as a backend that does not
 * answer takes.
 *
 * Await it before checking the cache to decide what to request, otherwise the
 * names stored by a previous page load are requested again.
 */
export function unlock(loadKey: KeyLoader): Promise<void> {
  ensureSchemaLoaded();
  owner ??= currentSession();

  if (!isVaultSupported()) {
    // nothing can be stored encrypted in this browser (e.g. a page served
    // without https), and what was left in plain text must not stay either
    sweepLegacyCache();
    return Promise.resolve();
  }

  if (!unlocking && Date.now() - unlockFailedAt >= UNLOCK_RETRY_DELAY) {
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
        unlockFailed = true;
        unlockFailedAt = Date.now();
      }
    })();
  }

  return unlocking && !unlockFailed ? unlocking : Promise.resolve();
}

/**
 * The session the names this tab holds belong to, or null while it holds
 * none and opened no cache.
 */
export function session(): string | null {
  ensureSchemaLoaded();
  return owner;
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
  owner ??= currentSession();
  loadingIds.delete(key);
  fresh.add(key);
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

/**
 * Forgets every name of this session's cache: in memory, on disk and in the
 * other tabs. When the stored cache is not open (its key did not arrive) it
 * is dropped by whichever page load opens it next.
 */
export function clearCache(): void {
  ensureSchemaLoaded();
  removeStorageItem(LEGACY_PREFIX + getSchema());

  const token = newToken();
  const mark = discardMark();
  if (!vault && mark) setStorageItem(mark, token);
  dropNames(token);

  const session = currentSession();
  if (session) {
    channel?.postMessage({ type: "cleared", session, token } satisfies Message);
  }
}

export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
