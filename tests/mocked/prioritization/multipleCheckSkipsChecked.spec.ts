import { test, expect } from "../support/mockApi";
import { loadFixture } from "../support/defaultHandlers";
import { STATUS, STATUS_PATH } from "../support/multipleCheck";

/**
 * Bulk check with a selection that mixes pending and already checked rows.
 * The API refuses a check of a prescription that is already checked, so the
 * run must post only the pending ones and tell the user how many were skipped.
 */
const PENDING = [1000, 1001, 1002];
const CHECKED = [1003, 1004];

const openMixedSelection = async (
  page: import("@playwright/test").Page,
  mockApi: import("../support/mockApi").MockApi,
  ids: { id: number; status: string }[],
) => {
  const fixture = loadFixture<{ data: Record<string, unknown>[] }>(
    "prescriptions/list.json",
  );
  const [base] = fixture.data;
  fixture.data = ids.map(({ id, status }) => ({
    ...base,
    idPrescription: id,
    admissionNumber: 9000 + id,
    idPatient: 900 + id,
    namePatient: `Paciente Teste ${id}`,
    status,
  }));
  mockApi.override("POST /prescriptions", { json: fixture });

  await page.goto("/priorizacao/pacientes");
  await expect(
    page.getByRole("button", { name: /Pacientes pendentes/ }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Ativar seleção múltipla" }).click();
  // "all" view: select-all picks the checked rows too
  await page.locator("thead").getByRole("button", { name: "border" }).click();
  await page.getByRole("button", { name: "ellipsis" }).click();
  await page.getByRole("menuitem", { name: "Checar paciente" }).click();
};

test("bulk check posts only the pending rows and shows the skipped count", async ({
  page,
  mockApi,
}) => {
  const posted: number[] = [];
  mockApi.override(STATUS, (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}");
    posted.push(Number(body.idPrescription));
    return route.fulfill({
      json: { status: "success", data: [body.idPrescription] },
    });
  });

  await openMixedSelection(page, mockApi, [
    ...PENDING.map((id) => ({ id, status: "0" })),
    ...CHECKED.map((id) => ({ id, status: "s" })),
  ]);

  await expect(
    page.getByText(
      `${CHECKED.length} prescrição(ões) selecionada(s) que já estavam checadas`,
    ),
  ).toBeVisible();

  await page.getByRole("button", { name: "Checar selecionados" }).click();
  await expect(page.getByText("Checagem finalizada com sucesso")).toBeVisible();

  expect(posted.sort()).toEqual(PENDING);
  expect(mockApi.requests.filter((r) => r.path === STATUS_PATH)).toHaveLength(
    PENDING.length,
  );
});

test("bulk check does not start when every selected row is already checked", async ({
  page,
  mockApi,
}) => {
  await openMixedSelection(
    page,
    mockApi,
    CHECKED.map((id) => ({ id, status: "s" })),
  );

  await expect(
    page.getByText(/Todas as prescrições selecionadas já estão checadas/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Checar selecionados" }),
  ).toHaveCount(0);
  expect(mockApi.requests.filter((r) => r.path === STATUS_PATH)).toHaveLength(
    0,
  );
});
