import { test, expect } from "../support/mockApi";
import { loadFixture } from "../support/defaultHandlers";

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
const STATUS = "POST /prescriptions/status";
const STATUS_PATH = "/prescriptions/status";

test("stops the bulk check when the session expires", async ({
  page,
  mockApi,
}) => {
  const fixture = loadFixture<{ data: Record<string, unknown>[] }>(
    "prescriptions/list.json",
  );
  const [base] = fixture.data;
  fixture.data = Array.from({ length: ROWS }, (_, i) => ({
    ...base,
    idPrescription: 1000 + i,
    admissionNumber: 9000 + i,
    idPatient: 900 + i,
    namePatient: `Paciente Teste ${i}`,
  }));
  mockApi.override("POST /prescriptions", { json: fixture });

  let statusCalls = 0;
  mockApi.override(STATUS, (route) => {
    statusCalls += 1;
    if (statusCalls <= OK_BEFORE_EXPIRY) {
      return route.fulfill({
        json: { status: "success", data: [1000 + statusCalls] },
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

  await page.goto("/priorizacao/pacientes");
  await expect(
    page.getByRole("button", { name: `Pacientes pendentes ${ROWS}` }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Ativar seleção múltipla" }).click();
  await page.locator("thead").getByRole("button", { name: "border" }).click();
  await page.getByRole("button", { name: "ellipsis" }).click();
  await page.getByRole("menuitem", { name: "Checar paciente" }).click();
  await page.getByRole("button", { name: "Checar selecionados" }).click();

  await expect(
    page.getByText("Sessão expirada. 6 prescrição(ões) não foram checadas."),
  ).toBeVisible();

  // gave up at the first 401, nothing was sent after that
  await page.waitForTimeout(500);
  expect(statusCalls).toBe(OK_BEFORE_EXPIRY + 1);
  expect(mockApi.requests.filter((r) => r.path === STATUS_PATH)).toHaveLength(
    OK_BEFORE_EXPIRY + 1,
  );
});
