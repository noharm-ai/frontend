import { useLocation, useParams } from "react-router-dom";

/**
 * The token of a public page's link (getname validation, segment draft).
 *
 * Links carry it in the fragment (`/configurar-segmentos#<token>`): the
 * browser sends a fragment nowhere — not to the static host, not to the
 * browser telemetry, which record the path — and the page hands it to the API
 * in the X-Link-Token header. A `:token` path parameter is still read for links
 * handed out before (`/validar-getname/<token>`).
 */
export function useLinkToken(): string {
  const { token } = useParams();
  const { hash } = useLocation();

  if (token) return token;

  try {
    return decodeURIComponent(hash.replace(/^#/, "")).trim();
  } catch {
    // a malformed escape: no token, the page says the link is invalid
    return "";
  }
}
