/**
 * Builds a syntactically valid JWT that is never verified by anyone:
 * the backend is fully mocked and the frontend only base64-decodes the
 * payload (see src/store/middlewares/autoRefreshToken.js) to read `exp`.
 *
 * `exp` defaults to one year from now so the autoRefreshToken middleware
 * never triggers a /refresh-token call mid-test.
 *
 * `sub` and `schema` are the user and the schema of the session, as the
 * backend's tokens carry them: the app reads them to tell whose session a
 * tab is in (src/services/patientCacheKey.ts). Pass `claims` for another one.
 */
export function fakeJwt(
  expInSeconds: number = Date.now() / 1000 + 60 * 60 * 24 * 365,
  claims: Record<string, unknown> = {},
): string {
  const b64 = (obj: object) =>
    Buffer.from(JSON.stringify(obj)).toString("base64url");

  const header = b64({ alg: "HS256", typ: "JWT" });
  const payload = b64({
    fresh: false,
    iat: Math.floor(Date.now() / 1000),
    type: "access",
    exp: Math.floor(expInSeconds),
    sub: "1",
    schema: "demo",
    ...claims,
  });

  return `${header}.${payload}.e2e-fake-signature`;
}
