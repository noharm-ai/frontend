import type { Locator, Page } from "@playwright/test";

import { test, expect, type MockApi } from "../support/mockApi";
import { loginWithAuth, loginWithPermissions } from "../support/featureLogin";
import { loadFixture } from "../support/defaultHandlers";
import { openSelectById, pickMenuItem, pickOption } from "../support/antd";

/**
 * Infection control interventions (src/features/infectionControl/
 * InterventionsModal), opened from the patient page header when the schema
 * has the follow-up.
 *
 * GET /infection-control/admission/:admissionNumber/interventions lists the
 * interventions infection control registered for the admission, by a review
 * or here, and what a new one can be registered on (the running
 * antimicrobials and the patient), each time the modal opens (never before).
 * Users with WRITE_INFECTION_CONTROL register one on a target, or change or
 * undo a pending one, with the screening's intervention form
 * (features/intervention/InterventionForm), which saves with PUT
 * /intervention and origin 1 and offers only the reasons flagged for infection
 * control; the list and the follow-up are loaded again after it. The outcome
 * is set with the screening's outcome form (GET /intervention/outcome-data,
 * POST /intervention/set-outcome), from the list or from the form's save
 * menu.
 */

const ADMISSION = 9310;
const PATIENT_ID = 4331;
const PAGE_URL = `/controle-infeccao/${ADMISSION}`;
const TIMELINE =
  "GET /infection-control/antimicrobial-timeline/:admissionNumber";
const FOLLOW_UP = "GET /infection-control/admission/:admissionNumber";
const LIST = "GET /infection-control/admission/:admissionNumber/interventions";
const SAVE = "PUT /intervention";

const BASE_PERMISSIONS = [
  "READ_BASIC_FEATURES",
  "WRITE_BASIC_FEATURES",
  "READ_PRESCRIPTION",
  "READ_SUPPORT",
  "READ_INFECTION_CONTROL",
];

const REASONS = [
  {
    id: 31,
    name: "Espectro inadequado",
    parentId: 30,
    parentName: "Antimicrobiano",
    relationType: 0,
    infectionControl: true,
  },
  {
    id: 33,
    name: "Trocar antimicrobiano",
    parentId: null,
    parentName: null,
    relationType: 2,
    substitution: true,
    infectionControl: true,
  },
  {
    id: 5,
    name: "Duplicidade medicamentosa",
    parentId: null,
    parentName: null,
    relationType: 1,
    infectionControl: false,
  },
];

/** A naive ISO date some hours away from now, as the backend sends it */
const hoursFromNow = (hours: number) =>
  new Date(Date.now() + hours * 60 * 60 * 1000).toISOString().slice(0, 19);

const MEROPENEM_START = hoursFromNow(-48);

const followUpData = {
  enabled: true,
  admissionNumber: ADMISSION,
  followed: true,
  status: 2,
  statusDate: hoursFromNow(-20),
  nextReviewDate: null,
  recalculatedAt: hoursFromNow(-20),
  idPrescription: "299",
  pendings: [],
  reviews: [],
  courses: [
    {
      idDrug: 11,
      start: MEROPENEM_START,
      ongoing: true,
      evaluation: null,
      history: [],
    },
  ],
};

const TIMELINE_DATA = {
  status: "success",
  data: {
    now: hoursFromNow(0),
    patient: {
      idPatient: `${PATIENT_ID}`,
      admissionNumber: ADMISSION,
      admissionDate: hoursFromNow(-240),
      dischargeDate: null,
      dischargeReason: null,
      birthdate: "1975-03-02T00:00:00",
      gender: "F",
      weight: 64,
      weightDate: hoursFromNow(-240),
      height: 162,
      idPrescription: "299",
      bed: "7B",
      record: null,
      department: "UTI Adulto",
      segment: "Segmento Adulto",
    },
    courses: [
      {
        idDrug: 11,
        drug: "MEROPENEM 1 g SOL INJ",
        substance: null,
        atbLevel: null,
        cpoe: false,
        status: "active",
        start: MEROPENEM_START,
        end: hoursFromNow(24),
        plannedEnd: null,
        plannedDays: null,
        days: 3,
        lastIdPrescription: "299",
        prescriptionCount: 2,
        gaps: [],
        regimens: [],
      },
    ],
    followUp: followUpData,
  },
};

const intervention = (overrides: Record<string, unknown>) => ({
  idIntervention: "701",
  id: "299001",
  idPrescription: "299",
  idDrug: "11",
  drugName: "MEROPENEM 1 g SOL INJ",
  idInterventionReason: [31],
  reasonDescription: "Antimicrobiano - Espectro inadequado",
  interactionsDescription: "",
  observation: null,
  date: hoursFromNow(-2),
  user: "Maria Teste",
  status: "s",
  infectionControl: true,
  idInfectionControlEvaluation: null,
  admissionNumber: ADMISSION,
  idSegment: 1,
  dose: 1,
  measureUnit: { value: "g", label: "g" },
  frequency: { value: "8", label: "8/8 h" },
  route: "IV",
  time: null,
  error: false,
  cost: false,
  interactions: null,
  interactionsList: [],
  transcription: null,
  ram: null,
  economyDays: null,
  expendedDose: null,
  ...overrides,
});

const PENDING = intervention({ observation: "Descalonar conforme cultura" });
const FROM_REVIEW = intervention({
  idIntervention: "702",
  status: "a",
  date: hoursFromNow(-30),
  idInfectionControlEvaluation: "501",
});
const PENDING_FROM_REVIEW = intervention({
  idIntervention: "704",
  idInfectionControlEvaluation: "502",
});
const ON_PATIENT = intervention({
  idIntervention: "703",
  id: "0",
  idDrug: null,
  drugName: "Intervenção no Paciente",
  reasonDescription: "Trocar antimicrobiano",
  interactionsDescription: "VANCOMICINA 500 mg SOL INJ",
});

const TARGETS = {
  drugs: [
    {
      idPrescriptionDrug: "299001",
      idPrescription: "299",
      idDrug: "11",
      drug: "MEROPENEM 1 g SOL INJ",
      dose: 1,
      measureUnit: { value: "g", label: "g" },
      frequency: { value: "8", label: "8/8 h" },
      route: "IV",
      interval: null,
      time: null,
      idSegment: 1,
    },
  ],
  patient: { idPrescription: "299", idSegment: 1 },
};
const NO_TARGETS = { drugs: [], patient: null };

const listOf = (items: unknown[], targets: unknown = TARGETS) => ({
  json: { status: "success", data: { interventions: items, targets } },
});

const saved = (item: unknown) => ({
  json: { status: "success", data: [item] },
});

const mockPage = (mockApi: MockApi, interventions: unknown[] = []) => {
  mockApi.override("GET /names/:idPatient", {
    json: { status: "success", idPatient: PATIENT_ID, name: "Fulano Beltrano" },
  });
  mockApi.override(TIMELINE, { json: TIMELINE_DATA });
  mockApi.override(FOLLOW_UP, {
    json: { status: "success", data: followUpData },
  });
  mockApi.override(LIST, listOf(interventions));
  mockApi.override("GET /intervention/reasons", {
    json: { status: "success", data: REASONS },
  });
};

const mockOutcomeData = (mockApi: MockApi) =>
  mockApi.override("GET /intervention/outcome-data", (route) => {
    const fixture = loadFixture<{
      data: { idIntervention: number; header: Record<string, unknown> };
    }>("interventions/outcome-data-null.json");
    fixture.data.idIntervention = Number(PENDING.idIntervention);
    fixture.data.header.infectionControl = true;
    fixture.data.header.locked = false;
    return route.fulfill({ status: 200, json: fixture });
  });

const area = (page: Page) => page.getByTestId("ic-interventions");

const headerButton = (page: Page) =>
  // its name carries the icon's before the label
  page.getByRole("button", { name: /Intervenções$/ });

/** Opens the interventions from the page header, waiting out its zoom */
const openInterventions = async (page: Page) => {
  await headerButton(page).click({ timeout: 15000 });
  await expect(area(page)).toBeVisible();
  await expect(page.locator(".ant-modal").last()).not.toHaveClass(/ant-zoom/);
};

const requestsTo = (mockApi: MockApi, method: string, path: RegExp) =>
  mockApi.requests.filter((r) => r.method === method && path.test(r.path));

const saves = (mockApi: MockApi) =>
  requestsTo(mockApi, "PUT", /\/intervention$/).map((request) =>
    JSON.parse(request.postData ?? "{}"),
  );

/** The intervention form's modal, footer included */
const formModal = (page: Page) =>
  page.locator(".ant-modal", { has: page.getByTestId("intervention-form") });

const waitForm = async (page: Page) => {
  const form = formModal(page);
  await expect(form).toBeVisible();
  await expect(form).not.toHaveClass(/ant-zoom/);
  return form;
};

/** Registers on a target, picked in the register button's menu */
const openRegister = async (page: Page, target: string) => {
  await pickMenuItem(
    page,
    area(page).getByTestId("intervention-register"),
    target,
  );
  return waitForm(page);
};

const reasonSelect = (page: Page, form: Locator) =>
  form.locator(".ant-select").filter({ has: page.locator("#reason") });

const pickReason = async (page: Page, form: Locator, reason: string) => {
  await openSelectById(page, "reason");
  await pickOption(page, reason);
  // the multiple select stays open: a click on it closes it (Escape would
  // close the form)
  await page.locator("#reason").click();
  await expect(reasonSelect(page, form)).toContainText(reason);
};

const observation = (form: Locator) => form.locator("textarea").first();

const saveButton = (form: Locator) =>
  form.getByRole("button", { name: "Salvar", exact: true });

test.describe("with WRITE_INFECTION_CONTROL", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(async ({ page, mockApi }) => {
    await loginWithPermissions(page, mockApi, [
      ...BASE_PERMISSIONS,
      "WRITE_INFECTION_CONTROL",
    ]);
  });

  test("lists the interventions infection control registered", async ({
    page,
    mockApi,
  }) => {
    mockPage(mockApi, [PENDING, FROM_REVIEW, ON_PATIENT]);

    await page.goto(PAGE_URL);
    await openInterventions(page);

    const items = area(page).getByTestId("ic-intervention");
    await expect(items).toHaveCount(3, { timeout: 15000 });

    await expect(items.nth(0)).toContainText("MEROPENEM 1 g SOL INJ");
    await expect(items.nth(0)).toContainText("Descalonar conforme cultura");
    await expect(items.nth(0)).toContainText("Maria Teste");
    await expect(items.nth(0).getByTestId("intervention-status")).toHaveText(
      "Pendente",
    );
    await expect(items.nth(0)).not.toContainText("Revisão");

    // registered by a review
    await expect(items.nth(1)).toContainText("Revisão");
    await expect(items.nth(1).getByTestId("intervention-status")).toHaveText(
      "Aceita",
    );

    // on the patient, with a substitute
    await expect(items.nth(2)).toContainText("Paciente");
    await expect(items.nth(2)).toContainText(
      "Substituir por VANCOMICINA 500 mg SOL INJ",
    );
  });

  test("loads the interventions only when opened, and on each opening", async ({
    page,
    mockApi,
  }) => {
    mockPage(mockApi, [PENDING]);
    const lists = () => requestsTo(mockApi, "GET", /\/interventions$/).length;

    await page.goto(PAGE_URL);
    await expect(headerButton(page)).toBeVisible({ timeout: 15000 });
    expect(lists()).toBe(0);

    await openInterventions(page);
    await expect(area(page).getByTestId("ic-intervention")).toHaveCount(1);
    expect(lists()).toBe(1);

    await page.keyboard.press("Escape");
    await expect(area(page)).toBeHidden();
    await openInterventions(page);
    await expect(area(page).getByTestId("ic-intervention")).toHaveCount(1);
    expect(lists()).toBe(2);
  });

  test("has the knowledge base icon in its title", async ({
    page,
    mockApi,
  }) => {
    mockPage(mockApi);

    await page.goto(PAGE_URL);
    await openInterventions(page);

    await expect(
      area(page).locator('[data-kb="infectionControl.interventions.articles"]'),
    ).toBeVisible();
  });

  test("tells when there is none", async ({ page, mockApi }) => {
    mockPage(mockApi);

    await page.goto(PAGE_URL);
    await openInterventions(page);

    await expect(area(page)).toContainText(
      "Nenhuma intervenção registrada pelo controle de infecção",
      { timeout: 15000 },
    );
  });

  test("registers an intervention on a running antimicrobial", async ({
    page,
    mockApi,
  }) => {
    mockPage(mockApi);
    mockApi.override(SAVE, saved(PENDING));

    await page.goto(PAGE_URL);
    await openInterventions(page);
    await expect(area(page)).toContainText("Nenhuma intervenção", {
      timeout: 15000,
    });
    const lists = requestsTo(mockApi, "GET", /\/interventions$/).length;
    const followUps = requestsTo(mockApi, "GET", /\/admission\/\d+$/).length;

    const form = await openRegister(page, "MEROPENEM 1 g SOL INJ");
    // the drug and its posology
    const target = form.getByTestId("intervention-form-target");
    await expect(target).toContainText("MEROPENEM 1 g SOL INJ");
    await expect(target).toContainText("1 g");
    await expect(target).toContainText("8/8 h");
    await expect(target).toContainText("IV");

    // only the reasons flagged for infection control
    await openSelectById(page, "reason");
    await expect(
      page.locator(".ant-select-item-option", {
        hasText: "Duplicidade medicamentosa",
      }),
    ).toHaveCount(0);
    await pickOption(page, "Antimicrobiano - Espectro inadequado");
    await page.locator("#reason").click();
    await expect(reasonSelect(page, form)).toContainText("Espectro inadequado");

    await observation(form).fill("Descalonar conforme cultura");
    mockApi.override(LIST, listOf([PENDING]));
    await saveButton(form).click();

    await expect(form).toBeHidden();
    const [request] = saves(mockApi);
    expect(request).toMatchObject({
      origin: 1,
      status: "s",
      admissionNumber: ADMISSION,
      idPrescriptionDrug: "299001",
      idPrescription: "299",
      idInterventionReason: [31],
      observation: "Descalonar conforme cultura",
      aggIdPrescription: null,
    });
    expect(request.idIntervention).toBeUndefined();

    // the list and the follow-up are loaded again
    await expect(area(page).getByTestId("ic-intervention")).toHaveCount(1);
    expect(requestsTo(mockApi, "GET", /\/interventions$/).length).toBe(
      lists + 1,
    );
    await expect
      .poll(() => requestsTo(mockApi, "GET", /\/admission\/\d+$/).length)
      .toBe(followUps + 1);

    // opened again, the form starts empty
    const again = await openRegister(page, "MEROPENEM 1 g SOL INJ");
    await expect(observation(again)).toHaveValue("");
    await expect(reasonSelect(page, again)).not.toContainText(
      "Espectro inadequado",
    );
  });

  test("registers an intervention on the patient", async ({
    page,
    mockApi,
  }) => {
    mockPage(mockApi);
    mockApi.override(SAVE, saved(ON_PATIENT));

    await page.goto(PAGE_URL);
    await openInterventions(page);
    const form = await openRegister(page, "Paciente");
    await expect(form.getByTestId("intervention-form-target")).toContainText(
      "Fulano Beltrano",
    );

    await pickReason(page, form, "Antimicrobiano - Espectro inadequado");
    await saveButton(form).click();

    await expect(form).toBeHidden();
    const [request] = saves(mockApi);
    expect(request).toMatchObject({
      origin: 1,
      idPrescriptionDrug: "0",
      idPrescription: "299",
      aggIdPrescription: "299",
      idInterventionReason: [31],
    });
  });

  test("can't register without a prescription", async ({ page, mockApi }) => {
    mockPage(mockApi);
    mockApi.override(LIST, listOf([], NO_TARGETS));

    await page.goto(PAGE_URL);
    await openInterventions(page);

    await expect(area(page).getByTestId("intervention-register")).toBeDisabled({
      timeout: 15000,
    });
  });

  test("asks for the reasons and the drugs a reason requires", async ({
    page,
    mockApi,
  }) => {
    mockPage(mockApi);

    await page.goto(PAGE_URL);
    await openInterventions(page);
    const form = await openRegister(page, "MEROPENEM 1 g SOL INJ");

    await saveButton(form).click();
    await expect(form).toContainText("Campo obrigatório");

    await pickReason(page, form, "Trocar antimicrobiano");
    await expect(form).toContainText("Substituir por");
    await saveButton(form).click();
    await expect(form).toContainText("Campo obrigatório");

    expect(saves(mockApi)).toHaveLength(0);
  });

  test("changes a pending intervention", async ({ page, mockApi }) => {
    mockPage(mockApi, [PENDING, FROM_REVIEW]);
    mockApi.override(
      SAVE,
      saved({ ...PENDING, observation: "Descalonar no D7" }),
    );

    await page.goto(PAGE_URL);
    await openInterventions(page);
    const items = area(page).getByTestId("ic-intervention");
    await expect(items).toHaveCount(2);
    // only a pending one changes
    await expect(items.nth(1).getByTestId("intervention-edit")).toHaveCount(0);

    await items.nth(0).getByTestId("intervention-edit").click();
    const form = await waitForm(page);
    await expect(form.getByTestId("intervention-form-target")).toContainText(
      "MEROPENEM 1 g SOL INJ",
    );
    await expect(reasonSelect(page, form)).toContainText("Espectro inadequado");
    await expect(observation(form)).toHaveValue("Descalonar conforme cultura");

    await observation(form).fill("Descalonar no D7");
    mockApi.override(
      LIST,
      listOf([{ ...PENDING, observation: "Descalonar no D7" }, FROM_REVIEW]),
    );
    await saveButton(form).click();

    await expect(form).toBeHidden();
    const [request] = saves(mockApi);
    expect(request).toMatchObject({
      origin: 1,
      idIntervention: "701",
      idPrescriptionDrug: "299001",
      idInterventionReason: [31],
      observation: "Descalonar no D7",
      status: "s",
    });
    // the list loaded again
    await expect(items.nth(0)).toContainText("Descalonar no D7");
  });

  test("saves a pending intervention and goes on to its outcome", async ({
    page,
    mockApi,
  }) => {
    mockPage(mockApi, [PENDING]);
    mockApi.override(SAVE, saved(PENDING));
    mockOutcomeData(mockApi);

    await page.goto(PAGE_URL);
    await openInterventions(page);
    await area(page).getByTestId("intervention-edit").click();
    const form = await waitForm(page);

    await pickMenuItem(
      page,
      form.locator("#btn-interv-save-action button").last(),
      "Salvar e marcar como Aceita",
    );

    await expect(form).toBeHidden();
    const [request] = saves(mockApi);
    expect(request).toMatchObject({ idIntervention: "701", status: "s" });
    await expect(
      page.locator(".ant-modal", { hasText: "Aceitar Intervenção" }),
    ).toBeVisible();
  });

  test("undoes a pending intervention, but not one a review recorded", async ({
    page,
    mockApi,
  }) => {
    mockPage(mockApi, [PENDING, PENDING_FROM_REVIEW]);
    mockApi.override(SAVE, saved({ ...PENDING, status: "0" }));

    await page.goto(PAGE_URL);
    await openInterventions(page);
    const items = area(page).getByTestId("ic-intervention");
    await expect(items).toHaveCount(2, { timeout: 15000 });

    await items.nth(1).getByTestId("intervention-edit").click();
    let form = await waitForm(page);
    await expect(form.getByTestId("intervention-form-undo")).toHaveCount(0);
    await form.getByRole("button", { name: "Cancelar" }).click();
    await expect(form).toBeHidden();

    await items.nth(0).getByTestId("intervention-edit").click();
    form = await waitForm(page);
    mockApi.override(LIST, listOf([PENDING_FROM_REVIEW]));
    await form.getByTestId("intervention-form-undo").click();

    await expect(form).toBeHidden();
    const [request] = saves(mockApi);
    expect(request).toEqual({ idIntervention: "701", status: "0", origin: 1 });
    await expect(items).toHaveCount(1);
  });

  test("sets the outcome and loads the list and the follow-up again", async ({
    page,
    mockApi,
  }) => {
    mockPage(mockApi, [PENDING]);
    mockOutcomeData(mockApi);
    mockApi.override("POST /intervention/set-outcome", {
      json: { status: "success", data: true },
    });

    await page.goto(PAGE_URL);
    await openInterventions(page);
    const item = area(page).getByTestId("ic-intervention");
    await expect(item).toHaveCount(1, { timeout: 15000 });
    const lists = requestsTo(mockApi, "GET", /\/interventions$/).length;
    const followUps = requestsTo(mockApi, "GET", /\/admission\/\d+$/).length;

    mockApi.override(LIST, listOf([{ ...PENDING, status: "a" }]));
    await pickMenuItem(
      page,
      item.getByTestId("intervention-outcome"),
      "Aceita",
    );

    const modal = page.locator(".ant-modal", {
      hasText: "Aceitar Intervenção",
    });
    await modal.getByRole("button", { name: "Aceitar Intervenção" }).click();

    await expect(item.getByTestId("intervention-status")).toHaveText("Aceita");
    expect(
      requestsTo(mockApi, "POST", /\/intervention\/set-outcome$/),
    ).toHaveLength(1);
    expect(requestsTo(mockApi, "GET", /\/interventions$/).length).toBe(
      lists + 1,
    );
    await expect
      .poll(() => requestsTo(mockApi, "GET", /\/admission\/\d+$/).length)
      .toBe(followUps + 1);
  });
});

test.describe("with WRITE_INFECTION_CONTROL, after a change", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(async ({ page, mockApi }) => {
    await loginWithPermissions(page, mockApi, [
      ...BASE_PERMISSIONS,
      "WRITE_INFECTION_CONTROL",
    ]);
  });

  test("keeps the interventions open when the follow-up fails to load again", async ({
    page,
    mockApi,
  }) => {
    mockPage(mockApi, [PENDING]);
    mockApi.override(SAVE, saved(PENDING));

    await page.goto(PAGE_URL);
    await openInterventions(page);
    await area(page).getByTestId("intervention-edit").click();
    const form = await waitForm(page);
    const followUps = requestsTo(mockApi, "GET", /\/admission\/\d+$/).length;

    mockApi.override(FOLLOW_UP, {
      status: 500,
      json: { status: "error", message: "Erro" },
    });
    await saveButton(form).click();

    await expect(form).toBeHidden();
    await expect
      .poll(() => requestsTo(mockApi, "GET", /\/admission\/\d+$/).length)
      .toBe(followUps + 1);
    // the change was saved: the list stays, and the page shows no load error
    await expect(area(page).getByTestId("ic-intervention")).toHaveCount(1);
    await expect(headerButton(page)).toBeVisible();
    await expect(page.getByTestId("follow-up-error")).toHaveCount(0);
  });

  test("leaves the outcome form behind when the page changes", async ({
    page,
    mockApi,
  }) => {
    mockPage(mockApi, [PENDING]);
    mockOutcomeData(mockApi);
    mockApi.override("POST /intervention/search", {
      json: { status: "success", data: [] },
    });

    await page.goto(PAGE_URL);
    await openInterventions(page);
    await pickMenuItem(
      page,
      area(page).getByTestId("intervention-outcome"),
      "Aceita",
    );
    const outcome = page.locator(".ant-modal", {
      hasText: "Aceitar Intervenção",
    });
    await expect(outcome).toBeVisible();

    // back to the interventions page, within the app (as the browser's Back
    // does): it has an outcome form of its own
    await page.evaluate(() => {
      window.history.pushState({}, "", "/intervencoes");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });

    await expect(page).toHaveURL(/\/intervencoes$/);
    await expect(area(page)).toHaveCount(0);
    await expect(outcome).toHaveCount(0);
  });
});

test.describe("with the transcription feature", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(async ({ page, mockApi }) => {
    await loginWithAuth(page, mockApi, {
      permissions: [...BASE_PERMISSIONS, "WRITE_INFECTION_CONTROL"],
      features: ["TRANSCRIPTION"],
    });
  });

  test("loads the drug summary once for the transcription", async ({
    page,
    mockApi,
  }) => {
    mockPage(mockApi);
    mockApi.override("GET /drugs/summary/:idSegment/:idDrug", {
      json: {
        status: "success",
        data: {
          drug: { id: 11, name: "MEROPENEM 1 g SOL INJ" },
          units: [{ id: "g", description: "g" }],
          frequencies: [{ id: "8", description: "8/8 h" }],
          extraFields: [],
          removeFields: [],
        },
      },
    });
    const summaries = () =>
      requestsTo(mockApi, "GET", /\/drugs\/summary\//).length;

    await page.goto(PAGE_URL);
    await openInterventions(page);
    const form = await openRegister(page, "MEROPENEM 1 g SOL INJ");

    // prescription error, cost reduction, then transcription
    await form.getByRole("switch").nth(2).click();

    await expect(form).toContainText("8/8 h");
    // the mount asks for it (twice in development: StrictMode runs the
    // effect again); nothing asks for it after that
    const loaded = summaries();
    expect(loaded).toBeGreaterThanOrEqual(1);
    expect(loaded).toBeLessThanOrEqual(2);
    await page.waitForTimeout(1500);
    expect(summaries()).toBe(loaded);
  });
});

test.describe("with READ_INFECTION_CONTROL only", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(async ({ page, mockApi }) => {
    await loginWithPermissions(page, mockApi, BASE_PERMISSIONS);
  });

  test("lists the interventions without registering or setting outcomes", async ({
    page,
    mockApi,
  }) => {
    mockPage(mockApi, [PENDING]);

    await page.goto(PAGE_URL);
    await openInterventions(page);

    await expect(area(page).getByTestId("ic-intervention")).toHaveCount(1, {
      timeout: 15000,
    });
    await expect(area(page).getByTestId("intervention-register")).toHaveCount(
      0,
    );
    await expect(area(page).getByTestId("intervention-outcome")).toHaveCount(0);
    await expect(area(page).getByTestId("intervention-edit")).toHaveCount(0);
  });
});

test("has no interventions button without the follow-up", async ({
  page,
  mockApi,
}) => {
  mockPage(mockApi);
  mockApi.override(TIMELINE, {
    json: {
      ...TIMELINE_DATA,
      data: {
        ...TIMELINE_DATA.data,
        followUp: { enabled: false, admissionNumber: ADMISSION },
      },
    },
  });

  await page.goto(PAGE_URL);

  await expect(page.getByText("MEROPENEM 1 g SOL INJ").first()).toBeVisible({
    timeout: 15000,
  });
  await expect(headerButton(page)).toHaveCount(0);
  expect(requestsTo(mockApi, "GET", /\/interventions$/)).toHaveLength(0);
});
