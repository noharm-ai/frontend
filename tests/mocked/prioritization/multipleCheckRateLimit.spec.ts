import { test, expect } from "../support/mockApi";
import type { MockApi } from "../support/mockApi";
import { openBulkCheck, statusCalls, STATUS } from "../support/multipleCheck";

/**
 * Bulk check under the API's per-user rate limit (HTTP 429).
 *
 * The bulk check posts /prescriptions/status once per selected row, so a long
 * list can reach the limit of requests per minute. The api client
 * (src/services/rateLimit.ts) then waits the time the API asks for and resends
 * the same request: the run goes on by itself and no row is skipped, and the
 * modal tells the user it is waiting. Only when the API keeps refusing after
 * the waits does the run stop, telling the user how many rows were left
 * unchecked. A wait ends when the modal is closed, and nothing is resent for
 * a session that is gone.
 */
const ROWS = 8;
const OK_BEFORE_LIMIT = 2;

const refusal = (retryAfter: number) => ({
  status: 429,
  // the header is only readable cross-origin when the API exposes it
  headers: {
    "access-control-expose-headers": "Retry-After",
    "retry-after": String(retryAfter),
  },
  json: {
    status: "error",
    message: "Muitas requisições em pouco tempo.",
    code: "errors.tooManyRequests",
    retryAfter,
  },
});
const rateLimited = refusal(1);

const WAITING = /Limite de requisições atingido\. A operação continua sozinha/;

/** The first requests are accepted, every other one is answered `response`. */
const refuseAfterLimit = (
  mockApi: MockApi,
  response: ReturnType<typeof refusal>,
) => {
  const counter = { calls: 0 };
  mockApi.override(STATUS, (route) => {
    counter.calls += 1;
    if (counter.calls <= OK_BEFORE_LIMIT) {
      return route.fulfill({
        json: { status: "success", data: [1000 + counter.calls] },
      });
    }
    return route.fulfill(response);
  });
  return counter;
};

test("waits and resumes the bulk check when the API limits the requests", async ({
  page,
  mockApi,
}) => {
  let calls = 0;
  const checked: number[] = [];
  mockApi.override(STATUS, (route) => {
    calls += 1;
    // the third request is refused once, then accepted when resent
    if (calls === OK_BEFORE_LIMIT + 1) {
      return route.fulfill(rateLimited);
    }
    const { idPrescription } = route.request().postDataJSON();
    checked.push(idPrescription);
    return route.fulfill({
      json: { status: "success", data: [idPrescription] },
    });
  });

  await openBulkCheck(page, mockApi, ROWS);

  // the modal says why the progress stopped, then goes on
  await expect(page.getByText(WAITING)).toBeVisible();
  await expect(page.getByText("Checagem finalizada com sucesso")).toBeVisible();
  await expect(page.getByText(WAITING)).toHaveCount(0);

  // every row was checked exactly once, in order: the refused one was resent
  expect(checked).toEqual(Array.from({ length: ROWS }, (_, i) => 1000 + i));
  expect(statusCalls(mockApi)).toBe(ROWS + 1);
});

test("stops the bulk check when the API keeps refusing after the waits", async ({
  page,
  mockApi,
}) => {
  let calls = 0;
  mockApi.override(STATUS, (route) => {
    calls += 1;
    if (calls <= OK_BEFORE_LIMIT) {
      return route.fulfill({
        json: { status: "success", data: [1000 + calls] },
      });
    }
    return route.fulfill(rateLimited);
  });

  await openBulkCheck(page, mockApi, ROWS);

  await expect(
    page.getByText(
      "Limite de requisições atingido. 6 prescrição(ões) não foram checadas. Aguarde um minuto e tente novamente.",
    ),
  ).toBeVisible();

  // the refused request was sent three times (two waits), then nothing else
  await page.waitForTimeout(1500);
  expect(calls).toBe(OK_BEFORE_LIMIT + 3);
});

test("closing the modal ends the wait and nothing is resent", async ({
  page,
  mockApi,
}) => {
  const counter = refuseAfterLimit(mockApi, refusal(60));

  await openBulkCheck(page, mockApi, ROWS);

  await expect(page.getByText(WAITING)).toBeVisible();
  await page.getByRole("button", { name: "Cancelar" }).click();

  // the result comes now, not a minute later
  await expect(
    page.getByText(
      "Checagem interrompida: 2 prescrição(ões) checadas, 6 não checadas.",
    ),
  ).toBeVisible();

  await page.waitForTimeout(500);
  expect(counter.calls).toBe(OK_BEFORE_LIMIT + 1);
});

test("does not resend after the wait for another session", async ({
  page,
  mockApi,
}) => {
  const counter = refuseAfterLimit(mockApi, refusal(2));

  await openBulkCheck(page, mockApi, ROWS);
  await expect(page.getByText(WAITING)).toBeVisible();

  // during the wait another user logs in on this browser (other tab)
  await page.evaluate(() => {
    const b64 = (value: object) =>
      btoa(JSON.stringify(value))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
    const token = [
      b64({ alg: "HS256", typ: "JWT" }),
      b64({
        sub: "999",
        schema: "outro_schema",
        type: "access",
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
      "e2e-fake-signature",
    ].join(".");

    localStorage.setItem("ac1", token.substring(0, 10));
    localStorage.setItem("ac2", token.substring(10));
  });

  await expect(
    page.getByText("Sessão expirada. 6 prescrição(ões) não foram checadas."),
  ).toBeVisible();

  // the refused check was not sent again under the new session
  await page.waitForTimeout(500);
  expect(counter.calls).toBe(OK_BEFORE_LIMIT + 1);
});
