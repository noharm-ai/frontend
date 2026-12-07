import { getStorageItem } from "./storage";

/**
 * The session the access token in storage is for, as "<user id>:<schema>", or
 * null without one. Every tab shares the tokens, so a login or a schema
 * switch made in one tab changes the session of them all.
 */
export function currentSession(): string | null {
  const ac1 = getStorageItem("ac1");
  const ac2 = getStorageItem("ac2");
  if (!ac1 || !ac2) return null;

  try {
    const payload = (ac1 + ac2)
      .split(".")[1]
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    const padded = payload + "=".repeat((4 - (payload.length % 4)) % 4);
    const { sub, schema } = JSON.parse(atob(padded));

    return sub != null && schema ? `${sub}:${schema}` : null;
  } catch {
    return null;
  }
}
