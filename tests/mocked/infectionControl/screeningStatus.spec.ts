import type { Page } from "@playwright/test";

import { test, expect, type MockApi } from "../support/mockApi";
import { loginWithAuth } from "../support/featureLogin";
import { loadFixture } from "../support/defaultHandlers";

/**
 * Infection control status on the screening (features/infectionControl/
 * ScreeningStatus). With INFECTION_CONTROL on, the screening header has a CCIH
 * button next to "Checar", with a dot inside in the color of where the
 * admission stands, as the prescription brings it (infectionControlStatus:
 * pending, revised, closed; an empty ring when not followed). Nothing else is
 * read on load: a click reads the details
 * (GET /infection-control/admission/:admission/summary) and opens the last
 * review, the next one and the reasons that keep it pending, with a button to
 * the infection control page for users with READ_INFECTION_CONTROL.
 */

const SUMMARY = "GET /infection-control/admission/:admissionNumber/summary";
// the admission of prescription 199 (fixtures/prescriptions/single-199.json)
const ADMISSION = 9999;
const BASE_PERMISSIONS = [
  "READ_BASIC_FEATURES",
  "WRITE_BASIC_FEATURES",
  "READ_PRESCRIPTION",
  "WRITE_PRESCRIPTION",
];

// the dot colors (antd orange-6 and green-6, and a grey for closed)
const ORANGE = "rgb(250, 140, 22)";
const GREEN = "rgb(82, 196, 26)";
const GREY = "rgb(140, 140, 140)";

const hoursFromNow = (hours: number) =>
  new Date(Date.now() + hours * 60 * 60 * 1000).toISOString().slice(0, 19);

const evaluation = {
  id: "501",
  idReview: "41",
  idDrug: 12,
  idPrescription: "298",
  courseStart: hoursFromNow(-72),
  conforming: false,
  interventionReasons: [{ id: 31, name: "Espectro inadequado" }],
  substituteDrug: null,
  interventions: [],
  notes: "Trocar após resultado da cultura",
  treatmentType: 1,
  infectionFoci: [3],
  posology: null,
  validFrom: hoursFromNow(-30),
  validUntil: hoursFromNow(4 * 24),
  triggers: [],
  examTriggers: [],
  status: 1,
  closedAt: null,
  closingType: null,
  createdAt: hoursFromNow(-30),
  createdBy: "Maria Teste",
};

const summary = (data: Record<string, unknown>) => ({
  json: {
    status: "success",
    data: {
      enabled: true,
      followed: true,
      status: 2,
      statusDate: hoursFromNow(-30),
      nextReviewDate: hoursFromNow(2 * 24),
      pendings: [],
      lastReview: {
        id: "41",
        notes: "Paciente estável, reavaliar em 48h",
        nextReviewDate: hoursFromNow(2 * 24),
        createdAt: hoursFromNow(-30),
        createdBy: "Maria Teste",
        evaluations: [evaluation],
      },
      drugNames: { 12: "VANCOMICINA 500 mg" },
      ...data,
    },
  },
});

test.use({ storageState: { cookies: [], origins: [] } });

test.beforeEach(async ({ page }) => {
  // window.open is stubbed: the infection control page has its own specs
  await page.addInitScript(() => {
    const opened: string[] = [];
    (window as unknown as { __opened: string[] }).__opened = opened;
    window.open = (url?: string | URL) => {
      opened.push(String(url));
      return null;
    };
  });
});

const opened = (page: Page) =>
  page.evaluate(() => (window as unknown as { __opened: string[] }).__opened);

const prescriptionFixture = loadFixture<any>("prescriptions/single-199.json");

// the prescription 199, with the status of its admission (undefined: the key
// is absent, as the backend sends it without the feature)
async function openScreening(
  page: Page,
  mockApi: MockApi,
  auth: { features: string[]; permissions: string[] },
  prescriptionStatus?: number | null,
) {
  if (prescriptionStatus !== undefined) {
    mockApi.override("GET /prescriptions/:id", {
      json: {
        ...prescriptionFixture,
        data: {
          ...prescriptionFixture.data,
          infectionControlStatus: prescriptionStatus,
        },
      },
    });
  }
  await loginWithAuth(page, mockApi, auth);

  await page.goto("/prescricao/199");
  await expect(
    page.getByRole("heading", { name: "Prescrição nº 199 Liberada em" }),
  ).toBeVisible({ timeout: 15000 });
}

const WITH_FEATURE = {
  features: ["INFECTION_CONTROL"],
  permissions: [...BASE_PERMISSIONS, "READ_INFECTION_CONTROL"],
};

const summaryRequests = (mockApi: MockApi) =>
  mockApi.requests.filter(
    (r) => r.path === `/infection-control/admission/${ADMISSION}/summary`,
  );

const ccihButton = (page: Page) => page.getByTestId("infection-control-status");

// the button reads CCIH; the status is in its dot, its label and data-status
async function expectStatus(
  page: Page,
  status: string,
  label: string,
  dotColor: string | null,
) {
  const button = ccihButton(page);
  await expect(button).toHaveText("CCIH");
  await expect(button).toHaveAttribute("data-status", status);
  await expect(button).toHaveAttribute("aria-label", `CCIH: ${label}`);
  // inside the button: filled with the status color, an empty ring when the
  // patient is not followed
  const dot = button.getByTestId("infection-control-status-dot");
  await expect(dot).toBeVisible();
  await expect(dot).toHaveCSS(
    "background-color",
    dotColor ?? "rgba(0, 0, 0, 0)",
  );
}

test("shows the status the prescription brings and reads the details on click", async ({
  page,
  mockApi,
}) => {
  mockApi.override(SUMMARY, summary({}));

  await openScreening(page, mockApi, WITH_FEATURE, 2);

  // in the header, right after "Checar"
  const actions = page.locator('[data-kb="prescription.actions"]');
  await expect(actions.getByRole("button", { name: "Checar" })).toBeVisible();
  await expectStatus(page, "2", "Revisado", GREEN);
  // nothing else is read on load
  expect(summaryRequests(mockApi)).toHaveLength(0);

  await ccihButton(page).click();

  const modal = page.getByTestId("infection-control-summary");
  await expect(modal).toBeVisible();
  expect(summaryRequests(mockApi)).toHaveLength(1);
  await expect(modal).toContainText("Paciente estável, reavaliar em 48h");
  await expect(modal).toContainText("Maria Teste");
  await expect(modal).toContainText("VANCOMICINA 500 mg");
  await expect(modal).toContainText("Não conforme");
  await expect(modal).toContainText("Motivos: Espectro inadequado");
  await expect(modal).toContainText("Trocar após resultado da cultura");
  await expect(
    page.getByTestId("infection-control-summary-pendings"),
  ).toContainText("Nenhuma pendência");

  await page.getByTestId("infection-control-summary-open-page").click();
  await expect
    .poll(() => opened(page))
    .toEqual([`/controle-infeccao/${ADMISSION}`]);
});

test("reads the details again on every open", async ({ page, mockApi }) => {
  mockApi.override(SUMMARY, summary({}));

  await openScreening(page, mockApi, WITH_FEATURE, 2);

  await ccihButton(page).click();
  await expect(page.getByTestId("infection-control-summary")).toBeVisible();
  await page.getByRole("button", { name: "Fechar" }).last().click();
  await expect(page.getByTestId("infection-control-summary")).toHaveCount(0);

  await ccihButton(page).click();
  await expect(page.getByTestId("infection-control-summary")).toBeVisible();
  expect(summaryRequests(mockApi)).toHaveLength(2);
});

test("the dot follows the details, fresher than the prescription", async ({
  page,
  mockApi,
}) => {
  // reviewed since the prescription was loaded
  mockApi.override(SUMMARY, summary({ status: 2 }));

  await openScreening(page, mockApi, WITH_FEATURE, 1);
  await expectStatus(page, "1", "Pendente", ORANGE);

  await ccihButton(page).click();
  await expect(page.getByTestId("infection-control-summary")).toBeVisible();
  await expectStatus(page, "2", "Revisado", GREEN);
});

test("the details stay with the opening that read them", async ({
  page,
  mockApi,
}) => {
  // reviewed since the prescription was loaded
  mockApi.override(SUMMARY, summary({ status: 2 }));

  await openScreening(page, mockApi, WITH_FEATURE, 1);
  await ccihButton(page).click();
  await expect(page.getByTestId("infection-control-summary")).toBeVisible();
  await expectStatus(page, "2", "Revisado", GREEN);
  await page.getByRole("button", { name: "Fechar" }).last().click();

  // leaving and opening the screening again: it starts from what its
  // prescription brings, not from an earlier click (nor, after a schema
  // switch, from another hospital's admission with the same number)
  await page.goto("/priorizacao/pacientes");
  await page.goto("/prescricao/199");
  await expect(
    page.getByRole("heading", { name: "Prescrição nº 199 Liberada em" }),
  ).toBeVisible({ timeout: 15000 });
  await expectStatus(page, "1", "Pendente", ORANGE);
  expect(summaryRequests(mockApi)).toHaveLength(1);
});

test("the dot doesn't step back while the details are read again", async ({
  page,
  mockApi,
}) => {
  // the first read answers at once; the second waits until released
  let reads = 0;
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  mockApi.override(SUMMARY, async (route) => {
    reads++;
    if (reads > 1) {
      await held;
    }
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify(summary({ status: 2 }).json),
    });
  });

  await openScreening(page, mockApi, WITH_FEATURE, 1);
  await ccihButton(page).click();
  await expect(page.getByTestId("infection-control-summary")).toBeVisible();
  await expectStatus(page, "2", "Revisado", GREEN);
  await page.getByRole("button", { name: "Fechar" }).last().click();

  // reading again: the window waits, the dot keeps what it last read
  await ccihButton(page).click();
  await expect(
    page.getByTestId("infection-control-summary-pending"),
  ).toBeVisible();
  await expectStatus(page, "2", "Revisado", GREEN);

  release();
  await expect(page.getByTestId("infection-control-summary")).toBeVisible();
  await expectStatus(page, "2", "Revisado", GREEN);
});

test("says when the infection control was turned off", async ({
  page,
  mockApi,
}) => {
  // the feature was turned off after the screening was opened
  mockApi.override(SUMMARY, {
    json: { status: "success", data: { enabled: false } },
  });

  await openScreening(page, mockApi, WITH_FEATURE, 2);
  await ccihButton(page).click();

  await expect(
    page.getByTestId("infection-control-summary-disabled"),
  ).toHaveText("O controle de infecção não está ativo neste hospital.");
  await expect(page.getByTestId("infection-control-summary")).toHaveCount(0);
  // the button keeps the status the prescription brought
  await expectStatus(page, "2", "Revisado", GREEN);
});

test("lists the reasons that keep the patient pending", async ({
  page,
  mockApi,
}) => {
  mockApi.override(
    SUMMARY,
    summary({
      status: 1,
      lastReview: null,
      nextReviewDate: null,
      pendings: [
        {
          id: "9",
          type: 1,
          origin: 1,
          idDrug: null,
          idPrescription: null,
          details: null,
          createdAt: hoursFromNow(-5),
        },
        {
          id: "10",
          type: 2,
          origin: 2,
          idDrug: 12,
          idPrescription: "298",
          details: null,
          createdAt: hoursFromNow(-4),
        },
      ],
    }),
  );

  await openScreening(page, mockApi, WITH_FEATURE, 1);

  await expectStatus(page, "1", "Pendente", ORANGE);
  await ccihButton(page).click();

  const modal = page.getByTestId("infection-control-summary");
  await expect(modal).toContainText("Nunca revisado");
  await expect(modal).toContainText("Não agendada");
  const pendings = page.getByTestId("infection-control-summary-pendings");
  await expect(pendings).toContainText("Paciente ainda não revisado");
  await expect(pendings).toContainText("VANCOMICINA 500 mg sem avaliação");
});

test("leads with the status, an overdue next review and the count of pendings", async ({
  page,
  mockApi,
}) => {
  mockApi.override(
    SUMMARY,
    summary({
      status: 1,
      nextReviewDate: hoursFromNow(-48),
      pendings: [
        {
          id: "10",
          type: 2,
          origin: 2,
          idDrug: 12,
          idPrescription: "298",
          details: null,
          createdAt: hoursFromNow(-4),
        },
      ],
    }),
  );

  await openScreening(page, mockApi, WITH_FEATURE, 1);
  await ccihButton(page).click();

  await expect(page.getByTestId("infection-control-summary-status")).toHaveText(
    "Pendente",
  );
  await expect(
    page.getByTestId("infection-control-summary-next-review"),
  ).toContainText("vencida");
  await expect(
    page.getByTestId("infection-control-summary-pendings"),
  ).toContainText("Pendências1");
  await expect(
    page.getByTestId("infection-control-summary-review"),
  ).toContainText("Não conforme");
});

test("a closed follow-up has a grey dot", async ({ page, mockApi }) => {
  await openScreening(page, mockApi, WITH_FEATURE, 3);

  await expectStatus(page, "3", "Encerrado", GREY);
});

test("the tooltip says the status in words", async ({ page, mockApi }) => {
  await openScreening(page, mockApi, WITH_FEATURE, 1);

  await ccihButton(page).hover();
  await expect(page.getByRole("tooltip")).toHaveText(
    "Controle de Infecção: Pendente",
  );
});

test("tells a patient the infection control doesn't follow", async ({
  page,
  mockApi,
}) => {
  mockApi.override(
    SUMMARY,
    summary({
      followed: false,
      status: null,
      statusDate: null,
      nextReviewDate: null,
      lastReview: null,
      drugNames: {},
    }),
  );

  await openScreening(page, mockApi, WITH_FEATURE, null);

  await expectStatus(page, "not-followed", "Não acompanhado", null);
  await ccihButton(page).click();

  await expect(page.getByTestId("infection-control-summary")).toContainText(
    "Este atendimento ainda não está no acompanhamento do controle de infecção.",
  );
});

test("shows the last review without the way to the page to a user who can't open it", async ({
  page,
  mockApi,
}) => {
  mockApi.override(SUMMARY, summary({}));

  await openScreening(
    page,
    mockApi,
    { features: ["INFECTION_CONTROL"], permissions: BASE_PERMISSIONS },
    2,
  );

  await ccihButton(page).click();
  await expect(page.getByTestId("infection-control-summary")).toContainText(
    "Paciente estável, reavaliar em 48h",
  );
  await expect(
    page.getByTestId("infection-control-summary-open-page"),
  ).toHaveCount(0);
});

test("is not shown without the infection control feature", async ({
  page,
  mockApi,
}) => {
  await openScreening(page, mockApi, {
    features: [],
    permissions: [...BASE_PERMISSIONS, "READ_INFECTION_CONTROL"],
  });

  await expect(ccihButton(page)).toHaveCount(0);
  expect(summaryRequests(mockApi)).toHaveLength(0);
});

test("is not shown while the prescription doesn't bring the status", async ({
  page,
  mockApi,
}) => {
  // a backend that doesn't send it yet
  await openScreening(page, mockApi, WITH_FEATURE);

  await expect(
    page.locator('[data-kb="prescription.actions"]').getByRole("button", {
      name: "Checar",
    }),
  ).toBeVisible();
  await expect(ccihButton(page)).toHaveCount(0);
});

test("a failure to load the details says so, and tries again", async ({
  page,
  mockApi,
}) => {
  mockApi.override(SUMMARY, {
    status: 500,
    json: { status: "error", message: "erro" },
  });

  await openScreening(page, mockApi, WITH_FEATURE, 2);
  await ccihButton(page).click();

  await expect(page.getByTestId("infection-control-summary-error")).toHaveText(
    "Não foi possível carregar os detalhes do controle de infecção.",
  );
  // the dot keeps the prescription's status
  await expectStatus(page, "2", "Revisado", GREEN);

  mockApi.override(SUMMARY, summary({}));
  await page.getByTestId("infection-control-summary-retry").click();
  await expect(page.getByTestId("infection-control-summary")).toContainText(
    "Paciente estável, reavaliar em 48h",
  );
});
