import { CanceledError, isCancel } from "axios";
import type {
  AxiosError,
  AxiosInstance,
  AxiosResponse,
  GenericAbortSignal,
  InternalAxiosRequestConfig,
} from "axios";

import { getStorageItem } from "utils/storage";

declare module "axios" {
  interface AxiosRequestConfig {
    /**
     * Wait and resend when the API answers 429 (per-user rate limit) instead
     * of failing. Only for a request that a run sends once per item of a
     * list: the caller asks for it, an interactive call must fail at once.
     */
    waitOnRateLimit?: boolean;
    /** How many times this request was already resent after a 429. */
    rateLimitAttempts?: number;
    /**
     * Ends the wait (the request then fails as cancelled and is not resent).
     * Unlike `signal`, it never aborts a request that was already sent.
     */
    rateLimitSignal?: GenericAbortSignal;
    /** Called when a wait starts, with how many seconds it takes. */
    onRateLimitWait?: (seconds: number) => void;
  }
}

export const RATE_LIMIT_STATUS = 429;

/**
 * The API counts requests per user in one-minute windows, so one wait is
 * normally enough for the budget to be full again. The second attempt covers
 * a clock difference between the two sides.
 */
const MAX_ATTEMPTS = 2;
const WINDOW_SECONDS = 60;
const MAX_WAIT_SECONDS = 65;
const FIRST_FALLBACK_WAIT_SECONDS = 5;

interface RateLimitBody {
  retryAfter?: unknown;
}

/**
 * The wait the API asks for, in seconds: a number (the API's `retryAfter` and
 * Retry-After) or an HTTP date (Retry-After of a proxy). NaN when unreadable.
 */
const parseRetryAfter = (raw: unknown): number => {
  if (raw === null || raw === undefined || raw === "") {
    return NaN;
  }

  const seconds = Number(raw);
  if (Number.isFinite(seconds)) {
    return seconds;
  }

  const date = typeof raw === "string" ? Date.parse(raw) : NaN;

  return Math.ceil((date - Date.now()) / 1000);
};

/**
 * Seconds to wait before resending, as told by the API: `retryAfter` in the
 * body, or the Retry-After header. When neither is readable the first resend
 * comes after a short wait and the next one a whole window later, so the two
 * attempts together outlast the limit. Never trusts a wait longer than one
 * window.
 */
export const getRetryAfterSeconds = (
  response?: AxiosResponse,
  attempts = 0,
): number => {
  const body = response?.data as RateLimitBody | undefined;
  const seconds = parseRetryAfter(
    body?.retryAfter ?? response?.headers?.["retry-after"],
  );

  if (!Number.isFinite(seconds) || seconds <= 0) {
    return attempts === 0 ? FIRST_FALLBACK_WAIT_SECONDS : WINDOW_SECONDS;
  }

  return Math.min(seconds, MAX_WAIT_SECONDS);
};

/** True when the request failed because it was cancelled (wait included). */
export const isRequestCancelled = (error: unknown): boolean => isCancel(error);

/**
 * Who a token belongs to: user and schema. A renewed token keeps both, a new
 * login or a schema switch changes them. Null when there is no readable token.
 */
const getSession = (token: string | null): string | null => {
  try {
    const payload = (token ?? "").split(".")[1];
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const claims = JSON.parse(window.atob(padded));

    return `${claims.sub}:${claims.schema}`;
  } catch {
    return null;
  }
};

const getStoredToken = (): string | null => {
  const ac1 = getStorageItem("ac1");
  const ac2 = getStorageItem("ac2");

  return ac1 && ac2 ? ac1 + ac2 : null;
};

/**
 * The session (user and schema) of the token stored now; null without one.
 * Shared by every tab: compare it with the one a screen loaded with to tell
 * a login or a schema switch made in another tab.
 */
export const getStoredSession = (): string | null =>
  getSession(getStoredToken());

const getSentToken = (config: InternalAxiosRequestConfig): string | null => {
  const header = config.headers.Authorization;

  return typeof header === "string" ? header.replace(/^Bearer /, "") : null;
};

/** Waits `seconds`; rejects as soon as one of the request's signals aborts. */
const sleep = (
  seconds: number,
  config: InternalAxiosRequestConfig,
): Promise<void> =>
  new Promise((resolve, reject) => {
    const signals = [config.signal, config.rateLimitSignal].filter(
      (signal): signal is GenericAbortSignal => Boolean(signal),
    );
    const stopListening = () =>
      signals.forEach((signal) =>
        signal.removeEventListener?.("abort", cancel),
      );
    const timer = setTimeout(() => {
      stopListening();
      resolve();
    }, seconds * 1000);

    function cancel() {
      clearTimeout(timer);
      stopListening();
      reject(new CanceledError(undefined, undefined, config));
    }

    if (signals.some((signal) => signal.aborted)) {
      cancel();
      return;
    }

    signals.forEach((signal) => signal.addEventListener?.("abort", cancel));
  });

/**
 * Resend, after the wait the API asks for, the requests marked with
 * `waitOnRateLimit` that were answered with 429. Every other request (and a
 * marked one that is still refused after MAX_ATTEMPTS) fails as usual, so the
 * caller shows the error.
 *
 * The request is resent only for the session that sent it: when the wait is
 * cancelled, or the user logged out, logged in as someone else or switched
 * schema meanwhile, it fails as cancelled instead.
 */
export const installRateLimitRetry = (instance: AxiosInstance): void => {
  instance.interceptors.response.use(undefined, async (error: AxiosError) => {
    const { config, response } = error;
    const attempts = config?.rateLimitAttempts ?? 0;

    if (
      !config?.waitOnRateLimit ||
      response?.status !== RATE_LIMIT_STATUS ||
      attempts >= MAX_ATTEMPTS
    ) {
      return Promise.reject(error);
    }

    const seconds = getRetryAfterSeconds(response, attempts);
    const sentToken = getSentToken(config);

    config.onRateLimitWait?.(seconds);
    await sleep(seconds, config);

    // never inject a token onto intentionally unauthenticated calls
    if (sentToken) {
      const storedToken = getStoredToken();
      const session = getSession(sentToken);

      if (!session || getSession(storedToken) !== session) {
        return Promise.reject(new CanceledError(undefined, undefined, config));
      }

      // the access token may have been renewed during the wait
      config.headers.Authorization = `Bearer ${storedToken}`;
    }

    return instance.request({ ...config, rateLimitAttempts: attempts + 1 });
  });
};
