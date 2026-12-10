import type { Page } from "@playwright/test";

import { test, expect, type MockApi } from "../support/mockApi";
import { loginWithPermissions } from "../support/featureLogin";
import { openSelectById, pickOption } from "../support/antd";

/**
 * The pending triggers of the schema
 * (src/features/infectionControl/PendingTriggerSettings), a tab of the
 * infection control settings (Configuração, on the worklist header):
 *
 * - whether each fixed trigger (expiry, posology, culture) starts on in the
 *   first evaluation of a drug's course, or after its evaluation was closed
 *   (GET/PUT /infection-control/trigger-defaults,
 *   TriggerDefaults), each switch saved at once, with its previous version;
 * - the exam trigger rules a review turns on per drug and manages from the
 *   drug's pending triggers (GET/PUT /infection-control/exam-triggers, asked
 *   here without an admission, ExamTriggerSettings), each change saving the
 *   whole list at once.
 *
 * Anyone who sees the worklist reads them; only the infection control
 * (WRITE_INFECTION_CONTROL) changes them.
 */

const ENDPOINT = "GET /infection-control/exam-triggers";
const SAVE = "PUT /infection-control/exam-triggers";
const DEFAULTS = "GET /infection-control/trigger-defaults";
const SAVE_DEFAULTS = "PUT /infection-control/trigger-defaults";

// the hospital turned the posology trigger off, after NoHarm set them up
const SAVED_DEFAULTS = {
  expired: true,
  posologyChanged: false,
  cultureResult: true,
  updatedAt: "2026-11-10T09:15:00",
  updatedBy: "Maria Teste",
  previous: {
    expired: true,
    posologyChanged: true,
    cultureResult: true,
    updatedAt: "2026-11-02T14:00:00",
    updatedBy: "NoHarm",
  },
};

const BASE_PERMISSIONS = [
  "READ_BASIC_FEATURES",
  "WRITE_BASIC_FEATURES",
  "READ_PRESCRIPTION",
  "READ_SUPPORT",
];

const examRule = (overrides: Record<string, unknown>) => ({
  valueAbove: null,
  valueAtLeast: null,
  valueBelow: null,
  valueAtMost: null,
  variationAbove: null,
  variationAtLeast: null,
  variationBelow: null,
  variationAtMost: null,
  variationOptional: false,
  fromCourseDay: null,
  enabledByDefault: false,
  available: true,
  ...overrides,
});

// a vancocinemia rise on by default, a CRP rise the hospital has no results
// for, a fever from D4
const RULES = [
  examRule({
    id: "van",
    name: "Vancocinemia",
    examRef: "van",
    valueAbove: 20,
    variationAbove: 30,
    enabledByDefault: true,
  }),
  examRule({
    id: "pcr-rise",
    name: "PCR em elevação",
    examRef: "pcru",
    valueAbove: 50,
    variationAtLeast: 20,
    available: false,
  }),
  examRule({
    id: "temp",
    name: "Febre",
    examRef: "temp",
    valueAbove: 38,
    fromCourseDay: 4,
  }),
];
const EXAMS = [
  { examRef: "pcru", name: "PCR", available: false },
  { examRef: "temp", name: "Temperatura", available: true },
  { examRef: "van", name: "Vancocinemia", available: true },
  { examRef: "ckd21", name: "CKD21", available: true },
];

// a rule as sent: without the availability, which the backend works out
const sentRule = ({ available: _, ...fields }: ReturnType<typeof examRule>) =>
  fields;

// the rules the mocked backend keeps: a save replaces them
type RuleStore = { rules: any[] };

/** Answers with the rules kept, and returns the URLs asked */
const mockRules = (mockApi: MockApi, store: RuleStore = { rules: RULES }) => {
  const urls: string[] = [];
  mockApi.override(ENDPOINT, async (route) => {
    urls.push(route.request().url());
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        status: "success",
        data: { rules: store.rules, exams: EXAMS },
      }),
    });
  });
  return urls;
};

/**
 * Answers the save of the rules with the ones sent, giving the new ones an
 * id, keeps them in the store, and returns what was sent
 */
const mockSave = (mockApi: MockApi, store: RuleStore) => {
  const sent: any[] = [];
  mockApi.override(SAVE, async (route) => {
    const body = JSON.parse(route.request().postData()!);
    sent.push(body);
    store.rules = body.rules.map((item: any, index: number) => ({
      available: item.examRef !== "pcru",
      ...item,
      id: item.id ?? `new${index}`,
    }));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        status: "success",
        data: { rules: store.rules, exams: EXAMS },
      }),
    });
  });
  return sent;
};

/** Opens the settings from the worklist header, on the pending triggers tab */
const openPendingTriggers = async (page: Page) => {
  await page.goto("/controle-infeccao");
  await page
    .getByRole("button", { name: "Configuração" })
    .click({ timeout: 15000 });
  const settings = page.getByTestId("infection-control-settings");
  await settings.getByRole("tab", { name: "Gatilhos de pendência" }).click();
  const tab = settings.getByTestId("pending-trigger-settings");
  await expect(tab).toBeVisible();
  return tab;
};

/** The exam trigger rules of the tab */
const openExamTriggers = async (page: Page) => {
  const tab = (await openPendingTriggers(page)).getByTestId(
    "exam-trigger-settings",
  );
  await expect(tab).toBeVisible();
  return tab;
};

/** The switch of a fixed trigger */
const triggerSwitch = (tab: import("@playwright/test").Locator, name: string) =>
  tab.getByTestId("trigger-defaults").getByRole("switch", { name });

test.describe("with WRITE_INFECTION_CONTROL", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(async ({ page, mockApi }) => {
    await loginWithPermissions(page, mockApi, [
      ...BASE_PERMISSIONS,
      "READ_INFECTION_CONTROL",
      "WRITE_INFECTION_CONTROL",
    ]);
  });

  test("lists the rules and adds, changes and deletes them", async ({
    page,
    mockApi,
  }) => {
    const store: RuleStore = { rules: RULES };
    const asked = mockRules(mockApi, store);
    const saved = mockSave(mockApi, store);

    const tab = await openExamTriggers(page);
    const rows = tab.getByTestId("exam-trigger-setting");
    const row = (name: string) => rows.filter({ hasText: name });
    const form = page.getByTestId("exam-trigger-form");

    // asked without an admission: no current result to show
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.at(-1)).not.toContain("admissionNumber");

    await expect(tab).toContainText("3 regras");
    await expect(rows).toHaveCount(3);
    await expect(row("Vancocinemia")).toContainText(
      "Vancocinemia > 20 e variação > +30%",
    );
    await expect(
      row("Vancocinemia").getByTestId("exam-trigger-default"),
    ).toHaveText("Ligada por padrão");
    await expect(row("Febre")).toContainText("Temperatura > 38 a partir do D4");
    await expect(row("Febre").getByTestId("exam-trigger-default")).toHaveCount(
      0,
    );
    // a rule on an exam the hospital has no results of never fires
    await expect(row("PCR em elevação")).toContainText(
      "PCR não configurado neste hospital: o gatilho não dispara",
    );

    // a new rule, with the form of the review
    await tab.getByTestId("exam-trigger-setting-add").click();
    await expect(form).toBeVisible();
    await form.getByLabel("Nome").fill("TFG em queda");
    await openSelectById(page, "exam-trigger-exam");
    await pickOption(page, "CKD21");
    await form.getByRole("spinbutton", { name: "Valor" }).fill("60");
    await form.getByText("Ligado por padrão").click();
    // no patient here: no current result
    await expect(form.getByTestId("exam-trigger-form-current")).toHaveCount(0);
    await form.getByRole("button", { name: "Salvar" }).click();

    await expect(page.getByText("Gatilhos de exame salvos")).toBeVisible();
    await expect(form).toHaveCount(0);
    expect(saved[0]).toEqual({
      rules: [
        ...RULES.map(sentRule),
        {
          name: "TFG em queda",
          examRef: "ckd21",
          valueAbove: 60,
          valueAtLeast: null,
          valueBelow: null,
          valueAtMost: null,
          variationAbove: null,
          variationAtLeast: null,
          variationBelow: null,
          variationAtMost: null,
          variationOptional: false,
          fromCourseDay: null,
          enabledByDefault: true,
        },
      ],
    });
    await expect(rows).toHaveCount(4);
    await expect(tab).toContainText("4 regras");
    await expect(
      row("TFG em queda").getByTestId("exam-trigger-default"),
    ).toBeVisible();

    // a change keeps the id
    await row("Febre").getByRole("button", { name: "Editar regra" }).click();
    await expect(form.getByLabel("Nome")).toHaveValue("Febre");
    await form.getByRole("spinbutton", { name: "Valor" }).fill("37,8");
    await form.getByRole("button", { name: "Salvar" }).click();
    await expect(form).toHaveCount(0);
    expect(saved[1].rules[2]).toEqual({
      ...sentRule(RULES[2]),
      valueAbove: 37.8,
    });
    await expect(row("Febre")).toContainText(
      "Temperatura > 37,8 a partir do D4",
    );

    // Escape closes the form, not the settings
    await row("Febre").getByRole("button", { name: "Editar regra" }).click();
    await expect(form).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(form).toHaveCount(0);
    await expect(tab).toBeVisible();

    // a deletion sends the list without it
    await row("PCR em elevação")
      .getByRole("button", { name: "Excluir" })
      .click();
    await page
      .locator(".ant-popconfirm")
      .getByRole("button", { name: "Excluir" })
      .click();
    await expect.poll(() => saved.length).toBe(3);
    expect(saved[2].rules.map((rule: any) => rule.id)).toEqual([
      "van",
      "temp",
      "new3",
    ]);
    await expect(rows).toHaveCount(3);
  });

  test("a switch keeps a default changed meanwhile elsewhere", async ({
    page,
    mockApi,
  }) => {
    let stored = { ...SAVED_DEFAULTS, previous: null };
    mockApi.override(DEFAULTS, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ status: "success", data: stored }),
      });
    });
    const sent: any[] = [];
    mockApi.override(SAVE_DEFAULTS, async (route) => {
      const body = JSON.parse(route.request().postData()!);
      sent.push(body);
      stored = { ...stored, ...body };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ status: "success", data: stored }),
      });
    });

    const tab = await openPendingTriggers(page);
    const culture = triggerSwitch(tab, "Quando sair um resultado de cultura");
    const posology = triggerSwitch(
      tab,
      "Quando a posologia mudar (dose, frequência ou via)",
    );
    await expect(posology).not.toBeChecked();

    // someone turns posology back on in another tab
    stored = { ...stored, posologyChanged: true };

    await culture.click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({
      expired: true,
      posologyChanged: true,
      cultureResult: false,
    });
    await expect(posology).toBeChecked();
    await expect(culture).not.toBeChecked();
  });

  test("turns the fixed triggers on and off by default", async ({
    page,
    mockApi,
  }) => {
    // a hospital that never chose: all on
    let stored: Record<string, unknown> = {
      expired: true,
      posologyChanged: true,
      cultureResult: true,
      updatedAt: null,
      updatedBy: null,
      previous: null,
    };
    mockApi.override(DEFAULTS, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ status: "success", data: stored }),
      });
    });
    const sent: any[] = [];
    mockApi.override(SAVE_DEFAULTS, async (route) => {
      const body = JSON.parse(route.request().postData()!);
      sent.push(body);
      stored = { ...SAVED_DEFAULTS, ...body };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ status: "success", data: stored }),
      });
    });

    const tab = await openPendingTriggers(page);
    const expiry = triggerSwitch(tab, "Quando a avaliação vencer");
    const posology = triggerSwitch(
      tab,
      "Quando a posologia mudar (dose, frequência ou via)",
    );
    const culture = triggerSwitch(tab, "Quando sair um resultado de cultura");
    await expect(expiry).toBeChecked();
    await expect(posology).toBeChecked();
    await expect(culture).toBeChecked();
    await expect(tab.getByTestId("setting-updated")).toHaveCount(0);

    // each switch saves the three at once
    await posology.click();
    await expect(page.getByText("Padrão dos gatilhos salvo")).toBeVisible();
    expect(sent).toEqual([
      { expired: true, posologyChanged: false, cultureResult: true },
    ]);
    await expect(posology).not.toBeChecked();
    await expect(tab.getByTestId("setting-updated")).toContainText(
      "Alterada em 10/11/2026 09:15 por Maria Teste",
    );

    await culture.click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1]).toEqual({
      expired: true,
      posologyChanged: false,
      cultureResult: false,
    });
    await expect(culture).not.toBeChecked();
  });

  test("keeps a rule added meanwhile elsewhere, and doesn't bring back one deleted", async ({
    page,
    mockApi,
  }) => {
    const store: RuleStore = { rules: RULES };
    mockRules(mockApi, store);
    const saved = mockSave(mockApi, store);

    const tab = await openExamTriggers(page);
    const rows = tab.getByTestId("exam-trigger-setting");
    const form = page.getByTestId("exam-trigger-form");
    await expect(rows).toHaveCount(3);

    // a review in another tab adds a rule, and deletes the fever
    store.rules = [
      ...RULES.filter((rule) => rule.id !== "temp"),
      examRule({ id: "other", name: "Leucócitos", examRef: "h_conleuc" }),
    ];

    // a deletion here keeps the rule added there
    await rows
      .filter({ hasText: "PCR em elevação" })
      .getByRole("button", { name: "Excluir" })
      .click();
    await page
      .locator(".ant-popconfirm")
      .getByRole("button", { name: "Excluir" })
      .click();
    await expect.poll(() => saved.length).toBe(1);
    expect(saved[0].rules.map((rule: any) => rule.id)).toEqual([
      "van",
      "other",
    ]);
    await expect(rows).toHaveCount(2);

    // the fever, deleted there while edited here, is not saved back
    store.rules = store.rules.filter((rule) => rule.id !== "van");
    await rows
      .filter({ hasText: "Vancocinemia" })
      .getByRole("button", { name: "Editar regra" })
      .click();
    await form.getByRole("spinbutton", { name: "Valor" }).fill("25");
    await form.getByRole("button", { name: "Salvar" }).click();
    await expect(
      page.getByText(
        "Esta regra foi excluída por outra pessoa enquanto você editava",
      ),
    ).toBeVisible();
    expect(saved).toHaveLength(1);
    await expect(form).toBeVisible();
  });

  test("a hospital without rules", async ({ page }) => {
    // the default handler: no rules
    const tab = await openExamTriggers(page);

    await expect(tab).toContainText("Nenhuma regra cadastrada");
    await expect(tab.getByTestId("exam-trigger-setting-add")).toBeEnabled();
  });

  test("a failed load can be retried", async ({ page, mockApi }) => {
    mockApi.override(ENDPOINT, { status: 500, json: { status: "error" } });

    const tab = await openExamTriggers(page);
    await expect(tab).toContainText(
      "Não foi possível carregar os gatilhos de exame",
    );

    mockRules(mockApi);
    await tab.getByRole("button", { name: "Tentar novamente" }).click();
    await expect(tab.getByTestId("exam-trigger-setting")).toHaveCount(3);
  });
});

test.describe("with READ_INFECTION_CONTROL only", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(async ({ page, mockApi }) => {
    await loginWithPermissions(page, mockApi, [
      ...BASE_PERMISSIONS,
      "READ_INFECTION_CONTROL",
    ]);
  });

  test("reads the triggers but cannot change them", async ({
    page,
    mockApi,
  }) => {
    mockRules(mockApi);
    mockApi.override(DEFAULTS, {
      json: { status: "success", data: SAVED_DEFAULTS },
    });

    const tab = await openExamTriggers(page);

    await expect(tab.getByTestId("exam-trigger-setting")).toHaveCount(3);
    await expect(page.getByTestId("pending-trigger-settings")).toContainText(
      "Somente o controle de infecção pode alterar estes gatilhos.",
    );
    await expect(tab.getByTestId("exam-trigger-setting-add")).toHaveCount(0);
    await expect(tab.getByRole("button", { name: "Editar regra" })).toHaveCount(
      0,
    );
    await expect(tab.getByRole("button", { name: "Excluir" })).toHaveCount(0);

    // the fixed triggers as chosen, read only, with the version replaced
    const settings = page.getByTestId("pending-trigger-settings");
    const posology = triggerSwitch(
      settings,
      "Quando a posologia mudar (dose, frequência ou via)",
    );
    await expect(posology).not.toBeChecked();
    await expect(posology).toBeDisabled();
    await expect(
      triggerSwitch(settings, "Quando a avaliação vencer"),
    ).toBeChecked();
    await settings.getByRole("button", { name: "Ver versão anterior" }).click();
    await expect(settings.getByTestId("setting-previous")).toContainText(
      "Alterada em 02/11/2026 14:00 por NoHarm",
    );
    await expect(settings.getByTestId("setting-previous")).toContainText(
      "Quando a posologia mudar (dose, frequência ou via): Ligado",
    );
  });
});
