import { test, expect } from "../support/mockApi";
import { openBulkCheck, statusCalls, STATUS } from "../support/multipleCheck";

/**
 * Bulk check ("Checar paciente" on the multiple selection menu,
 * src/features/prescription/MultipleCheck).
 *
 * Regression: the loop kept posting /prescriptions/status for every selected
 * row after the session ended (RUM showed 100+ doomed requests in seconds).
 * It must stop at the first 401 / lost session, report only the prescriptions
 * that really succeeded and tell the user how many were left unchecked.
 */
const ROWS = 8;
const OK_BEFORE_EXPIRY = 2;

test("stops the bulk check when the session expires", async ({
  page,
  mockApi,
}) => {
  let calls = 0;
  mockApi.override(STATUS, (route) => {
    calls += 1;
    if (calls <= OK_BEFORE_EXPIRY) {
      return route.fulfill({
        json: { status: "success", data: [1000 + calls] },
      });
    }
    return route.fulfill({
      status: 401,
      json: { status: "error", message: "Token has expired" },
    });
  });
  mockApi.override("POST /refresh-token", {
    status: 401,
    json: { status: "error", message: "Token has expired" },
  });

  await openBulkCheck(page, mockApi, ROWS);

  await expect(
    page.getByText("Sessão expirada. 6 prescrição(ões) não foram checadas."),
  ).toBeVisible();

  // gave up at the first 401, nothing was sent after that
  await page.waitForTimeout(500);
  expect(calls).toBe(OK_BEFORE_EXPIRY + 1);
  expect(statusCalls(mockApi)).toBe(OK_BEFORE_EXPIRY + 1);
});

test("a network error stops the run without claiming the session expired", async ({
  page,
  mockApi,
}) => {
  let calls = 0;
  mockApi.override(STATUS, (route) => {
    calls += 1;
    if (calls <= OK_BEFORE_EXPIRY) {
      return route.fulfill({
        json: { status: "success", data: [1000 + calls] },
      });
    }
    return route.abort("failed");
  });

  await openBulkCheck(page, mockApi, ROWS);

  await expect(
    page.getByText("Falha de conexão. 6 prescrição(ões) não foram checadas."),
  ).toBeVisible();
  await expect(page.getByText("Sessão expirada")).toHaveCount(0);

  await page.waitForTimeout(500);
  expect(calls).toBe(OK_BEFORE_EXPIRY + 1);
});
