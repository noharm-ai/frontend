import api from "services/api";
import * as patientCache from "utils/patientCache";
import type { CacheKey } from "utils/patientCacheVault";
import { currentSession } from "utils/session";

/**
 * The key of the encrypted patient names cache (utils/patientCache), as this
 * tab holds it: in memory only, never in any storage.
 *
 * It arrives with the login. A tab opened later (every prescription opens in
 * one) asks the tabs that are already open for it, over a BroadcastChannel,
 * so it reaches them without touching the disk and without a request. Only a
 * session with no tab holding the key (the browser was reopened, the only tab
 * was reloaded) asks the backend.
 *
 * The tabs also tell each other when the session ends (`lock`: names and key
 * leave every tab's memory) and when one starts (`session`: the tabs of
 * another session drop theirs, and all of them open the cache again).
 *
 * A session that shows no patient name (a training recording) comes with no
 * key (`namesCacheKey: null`): it locks every tab, so the names of the same
 * user's other sessions are not on screen in it.
 */

type Held = {
  /** user and schema the key belongs to */
  session: string;
  key: CacheKey;
};

type Message =
  | { type: "key-request"; id: string; session: string }
  | { type: "key-response"; id: string; session: string; key: CacheKey }
  | { type: "lock" }
  | { type: "session"; session: string };

const CHANNEL_NAME = "noharm-patient-cache";
// How long the open tabs have to answer before the backend is asked. A tab
// that has the key answers within a few milliseconds.
const SIBLINGS_TIMEOUT = 150;
// A tab told of a login waits for the new tokens to show in its storage.
const SESSION_WAIT = 50;
const SESSION_TRIES = 20;

let held: Held | null = null;
// Opens the cache of the session, as the app does it (services/hospital).
let reopen: (() => void) | null = null;
const waiting = new Map<string, (key: CacheKey) => void>();

const channel =
  typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel(CHANNEL_NAME)
    : null;

// The session the names, or the key, this tab holds belong to. The names
// count as much as the key: a tab may hold names and never have had a key (a
// browser that cannot store the cache keeps them in memory only).
function mine(): string | null {
  return patientCache.session() ?? held?.session ?? null;
}

// Forgets, in this tab, the key and the names of the session it was in.
function forget(): void {
  held = null;
  patientCache.lock();
}

// Opens the cache once the tokens of `session` are the ones in storage: the
// message telling of a login may arrive before the storage shows them.
function reopenFor(session: string, tries = SESSION_TRIES): void {
  if (currentSession() === session) {
    reopen?.();
  } else if (tries > 0) {
    setTimeout(() => reopenFor(session, tries - 1), SESSION_WAIT);
  }
}

function isCacheKey(value: unknown): value is CacheKey {
  const candidate = value as CacheKey | null;
  return (
    !!candidate &&
    typeof candidate.key === "string" &&
    typeof candidate.keyId === "string"
  );
}

if (channel) {
  channel.onmessage = ({ data }: MessageEvent<Message>) => {
    if (data?.type === "lock") {
      forget();
      return;
    }

    if (data?.type === "session") {
      // the same user and schema logged in again: the names stay. Another
      // one: they are not this session's any more
      // (a tab that cannot tell whose its names are drops them as well)
      if (mine() !== data.session) forget();
      reopenFor(data.session);
      return;
    }

    if (data?.type === "key-request") {
      // only for the session the key belongs to, and only while it is still
      // this tab's: a patient id means another patient in another schema
      if (
        held &&
        held.session === data.session &&
        held.session === currentSession()
      ) {
        channel.postMessage({
          type: "key-response",
          id: data.id,
          session: held.session,
          key: held.key,
        } satisfies Message);
      }
      return;
    }

    if (data?.type === "key-response") {
      const answer = waiting.get(data.id);
      if (answer && data.session === currentSession() && isCacheKey(data.key)) {
        answer(data.key);
      }
    }
  };
}

function askSiblings(session: string): Promise<CacheKey | null> {
  if (!channel) return Promise.resolve(null);

  const id = `${Date.now()}-${Math.random()}`;

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      waiting.delete(id);
      resolve(null);
    }, SIBLINGS_TIMEOUT);

    waiting.set(id, (key) => {
      clearTimeout(timer);
      waiting.delete(id);
      resolve(key);
    });

    channel.postMessage({ type: "key-request", id, session } satisfies Message);
  });
}

async function askBackend(): Promise<CacheKey> {
  const { data } = await api.names.getCacheKey();

  if (!isCacheKey(data?.data)) {
    throw new Error("invalid patient cache key");
  }
  return data.data;
}

/**
 * The key of the session's cache: the one this tab holds, or else another
 * tab's, or else the backend's. Rejects when there is no session or the key
 * cannot be had.
 */
export async function loadCacheKey(): Promise<CacheKey> {
  const session = currentSession();
  if (!session) {
    throw new Error("not logged in");
  }

  if (held?.session === session) {
    return held.key;
  }

  const key = (await askSiblings(session)) ?? (await askBackend());

  // a login or a schema switch may have happened while the key was on its way
  if (currentSession() !== session) {
    throw new Error("session changed");
  }

  held = { session, key };
  return key;
}

/**
 * Starts the session of a login, with the key that came with it
 * (`namesCacheKey`). Call it once the tokens are in storage. The names in
 * memory are dropped unless they are this session's (the same user logging in
 * again), and the other tabs are told, so they follow.
 *
 * A key of `null` is the backend saying this session shows no patient name:
 * names and key leave every tab. No key at all (an older backend) is not
 * that: the key is then asked for.
 */
export function startSession(key: unknown): void {
  if (key === null) {
    lockPatientCache();
    return;
  }

  const session = currentSession();

  // another user or schema, or names this tab cannot tell whose they are:
  // the names in memory are not this session's
  if (!session || mine() !== session) forget();

  if (session && isCacheKey(key)) {
    held = { session, key };
  } else if (held?.session !== session) {
    held = null;
  }

  if (session) {
    channel?.postMessage({ type: "session", session } satisfies Message);
  }
}

/**
 * Sets what opens the cache in a tab that is told another one logged in.
 */
export function onSessionStarted(handler: () => void): void {
  reopen = handler;
}

/**
 * Drops the key and the names from memory, in this tab and in the others:
 * call it when the session ends or changes (logout, login, schema switch,
 * expired session). The encrypted cache stays on disk.
 */
export function lockPatientCache(): void {
  forget();
  channel?.postMessage({ type: "lock" } satisfies Message);
}
