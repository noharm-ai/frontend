import type { AxiosError, AxiosInstance, AxiosResponse } from "axios";

import { getStorageItem } from "utils/storage";

declare module "axios" {
  interface AxiosRequestConfig {
    /**
     * Wait and resend when the API answers 429 (per-user rate limit) instead
     * of failing. Meant for actions that send one request per item of a list.
     */
    waitOnRateLimit?: boolean;
    /** How many times this request was already resent after a 429. */
    rateLimitAttempts?: number;
  }
}

export const RATE_LIMIT_STATUS = 429;

/**
 * The API counts requests per user in one-minute windows, so one wait is
 * normally enough for the budget to be full again. The second attempt covers
 * a clock difference between the two sides.
 */
const MAX_ATTEMPTS = 2;
const MAX_WAIT_SECONDS = 65;
const DEFAULT_WAIT_SECONDS = 5;

interface RateLimitBody {
  retryAfter?: unknown;
}

/**
 * Seconds to wait before resending, as told by the API: `retryAfter` in the
 * body, or the Retry-After header. Falls back to a short wait when neither is
 * readable, and never trusts a wait longer than one window.
 */
export const getRetryAfterSeconds = (response?: AxiosResponse): number => {
  const body = response?.data as RateLimitBody | undefined;
  const raw = body?.retryAfter ?? response?.headers?.["retry-after"];
  const seconds = Number(raw);

  if (!Number.isFinite(seconds) || seconds <= 0) {
    return DEFAULT_WAIT_SECONDS;
  }

  return Math.min(seconds, MAX_WAIT_SECONDS);
};

const sleep = (seconds: number) =>
  new Promise((resolve) => setTimeout(resolve, seconds * 1000));

/**
 * Resend, after the wait the API asks for, the requests marked with
 * `waitOnRateLimit` that were answered with 429. Every other request (and a
 * marked one that is still refused after MAX_ATTEMPTS) fails as usual, so the
 * caller shows the error.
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

    await sleep(getRetryAfterSeconds(response));

    // the access token may have been renewed during the wait
    const ac1 = getStorageItem("ac1");
    const ac2 = getStorageItem("ac2");
    if (ac1 && ac2 && config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${ac1 + ac2}`;
    }

    return instance.request({ ...config, rateLimitAttempts: attempts + 1 });
  });
};
