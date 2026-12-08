import type { Page } from "@playwright/test";

import { test, expect, type MockApi } from "../support/mockApi";
import { loginWithAuth } from "../support/featureLogin";

/**
 * Infection control status on the screening (features/infectionControl/
 * ScreeningStatus). With INFECTION_CONTROL on, the patient card shows where
 * the admission stands (GET /infection-control/admission/:admission/summary:
 * pending, revised, closed or not followed); a click opens the last review,
 * the next one and the reasons that keep it pending, with a button to the
 * infection control page for users with READ_INFECTION_CONTROL.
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
      admissionNumber: ADMISSION,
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

async function openScreening(
  page: Page,
  mockApi: MockApi,
  auth: { features: string[]; permissions: string[] },
) {
  await loginWithAuth(page, mockApi, auth);

  await page.goto("/prescricao/199");
  await expect(
    page.getByRole("heading", { name: "Prescrição nº 199 Liberada em" }),
  ).toBeVisible({ timeout: 15000 });
}

const statusChip = (page: Page) => page.getByTestId("infection-control-status");

test("shows the status and opens the last review", async ({
  page,
  mockApi,
}) => {
  mockApi.override(SUMMARY, summary({}));

  await openScreening(page, mockApi, {
    features: ["INFECTION_CONTROL"],
    permissions: [...BASE_PERMISSIONS, "READ_INFECTION_CONTROL"],
  });

  await expect(statusChip(page)).toHaveText("Revisado");
  expect(
    mockApi.requests.filter(
      (r) => r.path === `/infection-control/admission/${ADMISSION}/summary`,
    ),
  ).toHaveLength(1);

  await statusChip(page).click();

  const modal = page.getByTestId("infection-control-summary");
  await expect(modal).toBeVisible();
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

  await openScreening(page, mockApi, {
    features: ["INFECTION_CONTROL"],
    permissions: [...BASE_PERMISSIONS, "READ_INFECTION_CONTROL"],
  });

  await expect(statusChip(page)).toHaveText("Pendente");
  await statusChip(page).click();

  const modal = page.getByTestId("infection-control-summary");
  await expect(modal).toContainText("Nunca revisado");
  await expect(modal).toContainText("Não agendada");
  const pendings = page.getByTestId("infection-control-summary-pendings");
  await expect(pendings).toContainText("Paciente ainda não revisado");
  await expect(pendings).toContainText("VANCOMICINA 500 mg sem avaliação");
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

  await openScreening(page, mockApi, {
    features: ["INFECTION_CONTROL"],
    permissions: [...BASE_PERMISSIONS, "READ_INFECTION_CONTROL"],
  });

  await expect(statusChip(page)).toHaveText("Não acompanhado");
  await statusChip(page).click();

  await expect(page.getByTestId("infection-control-summary")).toContainText(
    "Este atendimento ainda não está no acompanhamento do controle de infecção.",
  );
});

test("shows the last review without the way to the page to a user who can't open it", async ({
  page,
  mockApi,
}) => {
  mockApi.override(SUMMARY, summary({}));

  await openScreening(page, mockApi, {
    features: ["INFECTION_CONTROL"],
    permissions: BASE_PERMISSIONS,
  });

  await statusChip(page).click();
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

  await expect(statusChip(page)).toHaveCount(0);
  expect(
    mockApi.requests.filter((r) => r.path.endsWith("/summary")),
  ).toHaveLength(0);
});

test("a failure to load doesn't stop the screening, and a click tries again", async ({
  page,
  mockApi,
}) => {
  mockApi.override(SUMMARY, {
    status: 500,
    json: { status: "error", message: "erro" },
  });

  await openScreening(page, mockApi, {
    features: ["INFECTION_CONTROL"],
    permissions: [...BASE_PERMISSIONS, "READ_INFECTION_CONTROL"],
  });

  await expect(statusChip(page)).toHaveText("Controle de infecção");

  mockApi.override(SUMMARY, summary({}));
  await statusChip(page).click();
  await expect(statusChip(page)).toHaveText("Revisado");
});
