import api from "services/api";
import { tokenDecode } from "utils/index";
import * as patientCache from "utils/patientCache";
import type { CacheKey } from "utils/patientCacheVault";
import { getStorageItem } from "utils/storage";

/**
 * The key of the encrypted patient names cache (utils/patientCache), as this
 * tab holds it: in memory only, never in any storage.
 *
 * It arrives with the login. A tab opened later (every prescription opens in
 * one) asks the tabs that are already open for it, over a BroadcastChannel,
 * so it reaches them without touching the disk and without a request. Only a
 * session with no tab holding the key (the browser was reopened, the only tab
 * was reloaded) asks the backend.
 */

type Held = {
  /** user and schema the key belongs to */
  session: string;
  key: CacheKey;
};

type Message =
  | { type: "key-request"; id: string; session: string }
  | { type: "key-response"; id: string; session: string; key: CacheKey }
  | { type: "lock" };

const CHANNEL_NAME = "noharm-patient-cache";
// How long the open tabs have to answer before the backend is asked. A tab
// that has the key answers within a few milliseconds.
const SIBLINGS_TIMEOUT = 150;

let held: Held | null = null;
const waiting = new Map<string, (key: CacheKey) => void>();

const channel =
  typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel(CHANNEL_NAME)
    : null;

// The user and schema of the token in use. Every tab shares the tokens, so a
// login or a schema switch made in one tab changes the session of them all.
function currentSession(): string | null {
  const ac1 = getStorageItem("ac1");
  const ac2 = getStorageItem("ac2");
  if (!ac1 || !ac2) return null;

  try {
    const { sub, schema } = tokenDecode(ac1 + ac2);
    return sub != null && schema ? `${sub}:${schema}` : null;
  } catch {
    return null;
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
      held = null;
      patientCache.lock();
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
  const { data } = await api.getPatientNamesCacheKey();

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
 * Keeps the key that came with a login (`namesCacheKey`), for the session the
 * tokens in storage now are for. Call it after they were stored.
 */
export function rememberCacheKey(key: unknown): void {
  const session = currentSession();
  held = session && isCacheKey(key) ? { session, key } : null;
}

/**
 * Drops the key and the names from memory, in this tab and in the others:
 * call it when the session ends or changes (logout, login, schema switch,
 * expired session). The encrypted cache stays on disk.
 */
export function lockPatientCache(): void {
  held = null;
  patientCache.lock();
  channel?.postMessage({ type: "lock" } satisfies Message);
}
