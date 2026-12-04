import { test, expect } from "../support/mockApi";
import { openBulkCheck, statusCalls, STATUS } from "../support/multipleCheck";

/**
 * Bulk check under the API's per-user rate limit (HTTP 429).
 *
 * The bulk check posts /prescriptions/status once per selected row, so a long
 * list can reach the limit of requests per minute. The api client
 * (src/services/rateLimit.ts) then waits the time the API asks for and resends
 * the same request: the run goes on by itself and no row is skipped. Only when
 * the API keeps refusing after the waits does the run stop, telling the user
 * how many rows were left unchecked.
 */
const ROWS = 8;
const OK_BEFORE_LIMIT = 2;

const rateLimited = {
  status: 429,
  // the header is only readable cross-origin when the API exposes it
  headers: {
    "access-control-expose-headers": "Retry-After",
    "retry-after": "1",
  },
  json: {
    status: "error",
    message: "Muitas requisições em pouco tempo.",
    code: "errors.tooManyRequests",
    retryAfter: 1,
  },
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

  await expect(page.getByText("Checagem finalizada com sucesso")).toBeVisible();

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
