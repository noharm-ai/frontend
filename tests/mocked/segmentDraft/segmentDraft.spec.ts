import type { Locator, Page } from "@playwright/test";

import { test, expect } from "../support/mockApi";
import { openSelect, openSelectById, pickOption } from "../support/antd";

/**
 * Public segment draft page (/configurar-segmentos#<token>). Someone at the
 * hospital opens a link generated in the admin, groups the departments into
 * segments and sends a draft (one per link) that the NoHarm team reviews - without a NoHarm
 * account, which the schema may not have yet.
 *
 * As in the getname validation spec, there is no `loginWithAuth(...)`
 * anywhere: that absence is part of what is being asserted.
 */

// the shape of a real link (<id>-<48 hex>), put together here so that no
// credential-looking literal sits in the repository
const LINK = `7-${"0123456789abcdef".repeat(3)}`;
const API_PATH = `/public/segment-draft`;
const LOAD_PATH = `${API_PATH}/load`;
const SAVE_PATH = `${API_PATH}/save`;

const DEPARTMENTS = [
  { idHospital: 1, idDepartment: 10, name: "UTI Adulto" },
  { idHospital: 1, idDepartment: 11, name: "UTI Pediátrica" },
  { idHospital: 1, idDepartment: 12, name: "Pediatria" },
  { idHospital: 1, idDepartment: 13, name: "Clínica Médica" },
  { idHospital: 1, idDepartment: 14, name: "Centro Cirúrgico" },
  { idHospital: 1, idDepartment: 15, name: "Administrativo" },
  { idHospital: 1, idDepartment: 16, name: "Clínica Cirúrgica" },
];

const SEGMENTS = [
  {
    id: 1,
    name: "Adulto",
    departments: [
      { idHospital: 1, idDepartment: 10 },
      { idHospital: 1, idDepartment: 13 },
    ],
  },
  {
    id: 2,
    name: "Pediatria",
    departments: [{ idHospital: 1, idDepartment: 12 }],
  },
];

// what the page offers: Adulto and Pediátrico, and the optional ones
const CATALOG = [
  { name: "Adulto", standard: true },
  { name: "Pediátrico", standard: true },
  { name: "Quimioterápico", standard: false },
  { name: "Ambulatorial", standard: false },
  { name: "Adulto Crítico", standard: false },
  { name: "Neonatologia", standard: false },
];

const OPTIONAL_WARNING =
  "Recomendamos, porém, que esses segmentos reúnam setores com um bom volume de pacientes e histórico de prescrições, para que a ferramenta tenha dados suficientes para gerar escores mais confiáveis.";

const link = (overrides: object = {}) => ({
  status: "success",
  data: {
    valid: true,
    schema: "hospital_exemplo",
    expiresAt: "2030-01-31T12:00:00+00:00",
    saves: 0,
    maxSaves: 1,
    hospitals: [{ id: 1, name: "Hospital Exemplo" }],
    departments: DEPARTMENTS,
    segments: SEGMENTS,
    draft: null,
    catalog: CATALOG,
    ...overrides,
  },
});

const saved = (id = 501, saves = 1) => ({
  status: "success",
  data: { id, savedAt: "2030-01-05T13:30:00+00:00", saves, maxSaves: 1 },
});

/**
 * The load answers the link until a send was tried, then `after` (a reply,
 * or "abort" for no answer at all): what the page finds when it asks the link
 * what became of a send. Counting loads would not do, since the dev server's
 * StrictMode may load twice on the way in.
 */
const loadAfterSend = (
  mockApi: { override: (key: string, handler: any) => void },
  after: object | "abort",
  save: (route: any) => Promise<void>,
) => {
  let sent = false;
  mockApi.override("POST /public/segment-draft/load", async (route: any) => {
    if (sent && after === "abort") return route.abort("failed");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(sent ? after : link()),
    });
  });
  mockApi.override("POST /public/segment-draft/save", async (route: any) => {
    sent = true;
    await save(route);
  });
};

/** A save that never answers (connection dropped, timeout). */
const noAnswer = (route: any) => route.abort("failed");

const deadLink = (reason: string) => ({
  status: "success",
  data: { valid: false, reason },
});

// anonymous: no stored session at all
test.use({ storageState: { cookies: [], origins: [] } });

const row = (page: Page, idDepartment: number) =>
  page.locator(`[data-department="1:${idDepartment}"]`);

const segmentItem = (page: Page, key: string) =>
  page.locator(`[data-segment="${key}"]`);

/** The drafts posted so far, oldest first. */
const posted = (mockApi: {
  requests: { method: string; path: string; postData?: string }[];
}) =>
  mockApi.requests
    .filter((r) => r.method === "POST" && r.path === SAVE_PATH)
    // the link token goes beside the draft: the draft itself is the rest
    .map((r) => {
      const { token, ...body } = JSON.parse(r.postData!);
      expect(token).toBe(LINK);
      return body;
    });

const assignments = (segments: Record<number, string | null>) =>
  DEPARTMENTS.map(({ idHospital, idDepartment }) => ({
    idHospital,
    idDepartment,
    segment: segments[idDepartment] ?? null,
  }));

const pickRowSegment = async (page: Page, scope: Locator, name: string) => {
  await openSelect(scope);
  await pickOption(page, name);
};

const saveButton = (page: Page) =>
  page.getByRole("button", { name: "Enviar para a NoHarm" });

/** Sends the draft: the button, then the confirmation (a link sends one). */
const send = async (page: Page) => {
  await saveButton(page).click();
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
};

/** The page after the send: done, nothing left to edit. */
const expectSent = async (page: Page, date = "05/01/2030") => {
  await expect(
    page.getByText("Rascunho enviado", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(`Recebemos o rascunho em ${date}`)).toBeVisible();
  await expect(page.getByText("Este link não funciona mais")).toBeVisible();
  await expect(saveButton(page)).toHaveCount(0);
  await expect(page.locator("[data-department]")).toHaveCount(0);
};

const continueButton = (page: Page) =>
  page.getByRole("button", { name: "Entendi, ir para os segmentos" });

/** Opens the link and goes past the explanation, to the segments. */
const openSegments = async (page: Page) => {
  await page.goto(`/configurar-segmentos#${LINK}`);
  await continueButton(page).click();
};

const addButton = (page: Page, name: string) =>
  page.getByRole("button", {
    name: `Adicionar o segmento ${name}`,
    exact: true,
  });

const optionalWarning = (page: Page) =>
  page.getByTestId("segment-draft-optional-warning");

test("an anonymous visitor starts from the current configuration", async ({
  page,
  mockApi,
}) => {
  mockApi.override("POST /public/segment-draft/load", { json: link() });

  await page.goto(`/configurar-segmentos#${LINK}`);

  // the auth gate must not bounce an anonymous visitor to login
  await expect(page).toHaveURL(new RegExp(`/configurar-segmentos#${LINK}$`));
  await expect(page.getByText("hospital_exemplo")).toBeVisible();
  await expect(page.getByText("Isto é um rascunho")).toHaveCount(0);
  // the first step is what a segment is; the segments come after it
  await expect(
    page.getByText("um segmento agrupa setores que atendem pacientes"),
  ).toBeVisible();
  // a department with adults and children goes to Pediátrico
  await expect(
    page.getByText(
      "coloque-o no segmento Pediátrico: é mais seguro para os alertas de dose",
    ),
  ).toBeVisible();
  await expect(page.locator("[data-segment]")).toHaveCount(0);
  await expect(page.locator("[data-department]")).toHaveCount(0);
  await expect(saveButton(page)).toHaveCount(0);

  await continueButton(page).click();
  await expect(
    page.getByText("um segmento agrupa setores que atendem pacientes"),
  ).toHaveCount(0);

  await expect(page.getByText("3 de 7 setores com segmento")).toBeVisible();
  await expect(segmentItem(page, "s1")).toContainText("Adulto");
  await expect(segmentItem(page, "s1").locator(".count")).toHaveText("2");
  await expect(segmentItem(page, "s2").locator(".count")).toHaveText("1");
  await expect(page.getByText("Ainda não enviado")).toBeVisible();

  await expect(row(page, 10)).toContainText("Adulto");
  await expect(row(page, 12)).toContainText("Pediatria");
  await expect(row(page, 15)).toContainText("Sem segmento");
  // each department shows its code (fksetor) and its hospital
  await expect(row(page, 10).locator(".department-code")).toHaveText("10");
  await expect(row(page, 10).locator(".hospital-name")).toHaveText(
    "Hospital Exemplo",
  );
  // a single hospital: nothing to filter by
  await expect(page.locator("#segment-draft-filter-hospital")).toHaveCount(0);

  // the search finds a department by its code too
  const search = page.getByRole("textbox", { name: "Buscar setor" });
  await search.fill("16");
  await expect(page.getByText("Mostrando 1 de 7 setores")).toBeVisible();
  await expect(row(page, 16)).toBeVisible();
  await search.fill("");

  // clicking a segment filters the table to its departments
  await segmentItem(page, "s1").locator(".filter").click();
  await expect(page.getByText("Mostrando 2 de 7 setores")).toBeVisible();
  await page.getByRole("button", { name: /Sem segmento/ }).click();
  await expect(page.getByText("Mostrando 4 de 7 setores")).toBeVisible();
  await expect(row(page, 15)).toBeVisible();
  await expect(row(page, 10)).toHaveCount(0);

  // the catalog segments not in the draft can be added; Pediatria is an
  // existing segment with a name of its own, which it keeps
  for (const name of [
    "Pediátrico",
    "Quimioterápico",
    "Ambulatorial",
    "Adulto Crítico",
    "Neonatologia",
  ]) {
    await expect(addButton(page, name)).toBeVisible();
  }
  await expect(addButton(page, "Adulto")).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: /segmento/i })).toHaveCount(0);
  await expect(optionalWarning(page)).toHaveCount(0);

  // nothing saved yet: the current configuration can be confirmed as is
  await expect(saveButton(page)).toBeEnabled();
});

test("going back to the explanation keeps what was changed", async ({
  page,
  mockApi,
}) => {
  mockApi.override("POST /public/segment-draft/load", { json: link() });

  await openSegments(page);
  await pickRowSegment(page, row(page, 15), "Adulto");
  await expect(page.getByText("4 de 7 setores com segmento")).toBeVisible();

  // the steps go back, not forward: forward is the explanation's button
  await page.getByText("O que é um segmento", { exact: true }).click();
  await expect(continueButton(page)).toBeVisible();
  await expect(page.locator("[data-department]")).toHaveCount(0);
  await page.getByText("Organize os setores", { exact: true }).click();
  await expect(continueButton(page)).toBeVisible();

  await continueButton(page).click();
  await expect(page.getByText("4 de 7 setores com segmento")).toBeVisible();
  await expect(row(page, 15)).toContainText("Adulto");
  await expect(page.getByText("Alterações ainda não enviadas")).toBeVisible();
});

test("a hospital without segments starts with Adulto and Pediátrico", async ({
  page,
  mockApi,
}) => {
  mockApi.override("POST /public/segment-draft/load", {
    json: link({ segments: [] }),
  });
  mockApi.override("POST /public/segment-draft/save", { json: saved() });

  await openSegments(page);

  await expect(segmentItem(page, "n1")).toContainText("Adulto");
  await expect(segmentItem(page, "n2")).toContainText("Pediátrico");
  await expect(page.locator("[data-segment]")).toHaveCount(2);
  await expect(page.getByText("0 de 7 setores com segmento")).toBeVisible();
  await expect(addButton(page, "Adulto")).toHaveCount(0);
  await expect(addButton(page, "Pediátrico")).toHaveCount(0);
  await expect(addButton(page, "Neonatologia")).toBeVisible();
  await expect(optionalWarning(page)).toHaveCount(0);

  await pickRowSegment(page, row(page, 11), "Pediátrico");
  await send(page);
  await expectSent(page);

  const [body] = posted(mockApi);
  expect(body.segments).toEqual([
    { key: "n1", id: null, name: "Adulto" },
    { key: "n2", id: null, name: "Pediátrico" },
  ]);
  expect(body.assignments).toEqual(assignments({ 11: "n2" }));
});

test("an optional segment comes with a recommendation", async ({
  page,
  mockApi,
}) => {
  mockApi.override("POST /public/segment-draft/load", { json: link() });

  await openSegments(page);
  await expect(optionalWarning(page)).toHaveCount(0);

  await addButton(page, "Neonatologia").click();
  await expect(segmentItem(page, "n1")).toContainText("Neonatologia");
  // added once: no longer offered
  await expect(addButton(page, "Neonatologia")).toHaveCount(0);
  await expect(optionalWarning(page)).toContainText(
    "Você incluiu o segmento Neonatologia",
  );
  await expect(optionalWarning(page)).toContainText(OPTIONAL_WARNING);

  await addButton(page, "Quimioterápico").click();
  await expect(optionalWarning(page)).toContainText(
    "Você incluiu os segmentos Quimioterápico, Neonatologia",
  );

  // a standard segment adds no warning of its own
  await addButton(page, "Pediátrico").click();
  await expect(optionalWarning(page)).toContainText(
    "Você incluiu os segmentos Quimioterápico, Neonatologia",
  );

  for (const name of ["Neonatologia", "Quimioterápico"]) {
    await page
      .getByRole("button", { name: `Remover o segmento ${name}` })
      .click();
    await expect(
      page.getByText("Nenhum setor está neste segmento."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Remover", exact: true }).click();
    await expect(addButton(page, name)).toBeVisible();
  }
  await expect(optionalWarning(page)).toHaveCount(0);
});

test("a pending draft is where the page starts", async ({ page, mockApi }) => {
  mockApi.override("POST /public/segment-draft/load", {
    json: link({
      saves: 3,
      draft: {
        id: 321,
        savedAt: "2030-01-04T18:00:00+00:00",
        segments: [
          { key: "s1", id: 1, name: "Adulto" },
          { key: "n1", id: null, name: "Neonatologia" },
        ],
        // 13 (Clínica Médica) is missing: created after the draft, it keeps
        // its current segment, which the draft still has
        assignments: [
          { idHospital: 1, idDepartment: 10, segment: "s1" },
          { idHospital: 1, idDepartment: 11, segment: null },
          { idHospital: 1, idDepartment: 12, segment: null },
          { idHospital: 1, idDepartment: 14, segment: "n1" },
          { idHospital: 1, idDepartment: 15, segment: null },
          { idHospital: 1, idDepartment: 16, segment: "n1" },
        ],
        note: "Pediatria ainda em discussão",
      },
    }),
  });
  mockApi.override("POST /public/segment-draft/save", { json: saved(322, 4) });

  await openSegments(page);

  await expect(
    page.getByText("Você está continuando o rascunho enviado em 04/01/2030"),
  ).toBeVisible();
  await expect(page.getByText("4 de 7 setores com segmento")).toBeVisible();
  await expect(segmentItem(page, "n1")).toContainText("Neonatologia");
  await expect(segmentItem(page, "n1").locator(".count")).toHaveText("2");
  // the removed segment Pediatria is not offered
  await expect(segmentItem(page, "s2")).toHaveCount(0);
  await expect(row(page, 13)).toContainText("Adulto");
  await expect(page.locator("#segment-draft-note")).toHaveValue(
    "Pediatria ainda em discussão",
  );
  await expect(page.locator(".save-status")).toHaveText(
    "Rascunho enviado em 04/01/2030, 15:00",
  );
  // nothing new to save
  await expect(saveButton(page)).toBeDisabled();

  await pickRowSegment(page, row(page, 15), "Neonatologia");
  await expect(page.getByText("Alterações ainda não enviadas")).toBeVisible();
  await send(page);
  await expectSent(page);

  const [body] = posted(mockApi);
  // the save carries the draft it started from
  expect(body.baseDraftId).toBe(321);
  expect(body.segments).toEqual([
    { key: "s1", id: 1, name: "Adulto" },
    { key: "n1", id: null, name: "Neonatologia" },
  ]);
  expect(body.assignments).toEqual(
    assignments({ 10: "s1", 13: "s1", 14: "n1", 15: "n1", 16: "n1" }),
  );
  expect(body.note).toBe("Pediatria ainda em discussão");
});

test("a new segment gets the filtered departments in bulk and the save sends the whole draft", async ({
  page,
  mockApi,
}) => {
  mockApi.override("POST /public/segment-draft/load", { json: link() });
  mockApi.override("POST /public/segment-draft/save", { json: saved(501, 1) });

  await openSegments(page);
  await expect(page.getByText("3 de 7 setores com segmento")).toBeVisible();

  await addButton(page, "Ambulatorial").click();
  await expect(segmentItem(page, "n1")).toContainText("Ambulatorial");
  await expect(segmentItem(page, "n1").locator(".count")).toHaveText("0");

  // the search ignores accents; the header checkbox takes what is shown
  await page.getByRole("textbox", { name: "Buscar setor" }).fill("cirurg");
  await expect(page.getByText("Mostrando 2 de 7 setores")).toBeVisible();
  await page.locator(".ant-table-thead input[type=checkbox]").check();
  await expect(page.getByText("2 selecionados")).toBeVisible();

  await openSelectById(page, "segment-draft-bulk-target");
  await pickOption(page, "Ambulatorial");
  await page.getByRole("button", { name: "Atribuir", exact: true }).click();

  await expect(page.getByText("2 selecionados")).toHaveCount(0);
  await expect(row(page, 14)).toContainText("Ambulatorial");
  await expect(row(page, 16)).toContainText("Ambulatorial");
  await expect(segmentItem(page, "n1").locator(".count")).toHaveText("2");
  await expect(page.getByText("5 de 7 setores com segmento")).toBeVisible();

  // one department by hand, through its own select
  await page.getByRole("textbox", { name: "Buscar setor" }).fill("");
  await pickRowSegment(page, row(page, 11), "Pediatria");

  await page
    .getByRole("textbox", { name: "Observações para a equipe NoHarm" })
    .fill("  Hemodiálise atende adultos e crianças  ");

  await expect(page.getByText("Alterações ainda não enviadas")).toBeVisible();
  await send(page);
  await expectSent(page);

  const [body] = posted(mockApi);
  expect(body).toEqual({
    baseDraftId: null,
    segments: [
      { key: "s1", id: 1, name: "Adulto" },
      { key: "s2", id: 2, name: "Pediatria" },
      { key: "n1", id: null, name: "Ambulatorial" },
    ],
    assignments: assignments({
      10: "s1",
      11: "s2",
      12: "s2",
      13: "s1",
      14: "n1",
      16: "n1",
    }),
    note: "Hemodiálise atende adultos e crianças",
  });

  // a link sends one draft: nothing else was posted
  expect(posted(mockApi)).toHaveLength(1);
});

test("sending asks first: the link sends one draft", async ({
  page,
  mockApi,
}) => {
  mockApi.override("POST /public/segment-draft/load", { json: link() });
  mockApi.override("POST /public/segment-draft/save", { json: saved() });

  await openSegments(page);
  await expect(page.getByText("Ainda não enviado")).toBeVisible();

  await saveButton(page).click();
  await expect(
    page.getByText("Enviar o rascunho para a equipe NoHarm?"),
  ).toBeVisible();
  const confirm = page.locator(".ant-popconfirm");
  await expect(confirm).toContainText("O link vale para um único envio");
  await expect(confirm).toContainText("4 setores estão sem segmento.");
  // going back to editing sends nothing
  await page.getByRole("button", { name: "Continuar editando" }).click();
  expect(posted(mockApi)).toHaveLength(0);
  await expect(row(page, 15)).toBeVisible();

  await send(page);
  await expectSent(page);
  expect(posted(mockApi)).toHaveLength(1);
});

test("removing a segment leaves its departments without one", async ({
  page,
  mockApi,
}) => {
  mockApi.override("POST /public/segment-draft/load", { json: link() });
  mockApi.override("POST /public/segment-draft/save", { json: saved() });

  await openSegments(page);

  await page.getByRole("button", { name: "Remover o segmento Adulto" }).click();
  await expect(page.getByText("2 setores ficarão sem segmento.")).toBeVisible();
  await page.getByRole("button", { name: "Remover", exact: true }).click();

  await expect(segmentItem(page, "s1")).toHaveCount(0);
  await expect(page.getByText("1 de 7 setores com segmento")).toBeVisible();
  await expect(row(page, 10)).toContainText("Sem segmento");

  // a bulk removal from the segment as well
  await page.getByRole("textbox", { name: "Buscar setor" }).fill("Pediatria");
  await page.locator(".ant-table-thead input[type=checkbox]").check();
  await page.getByRole("button", { name: "Remover do segmento" }).click();
  await expect(page.getByText("0 de 7 setores com segmento")).toBeVisible();

  await send(page);
  await expectSent(page);

  const [body] = posted(mockApi);
  expect(body.segments).toEqual([{ key: "s2", id: 2, name: "Pediatria" }]);
  expect(body.assignments).toEqual(assignments({}));
  expect(body.note).toBeNull();
});

test("adding back a removed segment brings that segment back, not a new one", async ({
  page,
  mockApi,
}) => {
  // a current segment named like the catalog, with the spaces and case a
  // name typed in the admin may have
  mockApi.override("POST /public/segment-draft/load", {
    json: link({
      segments: [{ ...SEGMENTS[0], name: " adulto " }, SEGMENTS[1]],
    }),
  });
  mockApi.override("POST /public/segment-draft/save", { json: saved() });

  await openSegments(page);

  await page.getByRole("button", { name: "Remover o segmento adulto" }).click();
  await page.getByRole("button", { name: "Remover", exact: true }).click();
  await expect(segmentItem(page, "s1")).toHaveCount(0);

  // the catalog offers it again: a removed segment is never deleted, so a
  // new "Adulto" would leave the hospital with two
  await addButton(page, "Adulto").click();
  await expect(segmentItem(page, "s1")).toContainText("adulto");
  await expect(addButton(page, "Adulto")).toHaveCount(0);
  await pickRowSegment(page, row(page, 10), "adulto");

  await send(page);
  await expectSent(page);

  const [body] = posted(mockApi);
  expect(body.segments).toEqual([
    { key: "s2", id: 2, name: "Pediatria" },
    // trimmed, as every name the page sends: the backend keeps the
    // segment's own name when only spaces differ
    { key: "s1", id: 1, name: "adulto" },
  ]);
  expect(body.assignments).toEqual(assignments({ 10: "s1", 12: "s2" }));
});

test("a newer draft saved by someone else asks for a reload", async ({
  page,
  mockApi,
}) => {
  mockApi.override("POST /public/segment-draft/load", { json: link() });
  mockApi.override("POST /public/segment-draft/save", {
    status: 409,
    json: {
      status: "error",
      message: "Há um rascunho mais recente",
      code: "errors.conflict",
    },
  });

  await openSegments(page);
  await pickRowSegment(page, row(page, 15), "Adulto");
  await send(page);

  await expect(page.getByText("Há um rascunho mais recente")).toBeVisible();
  await expect(
    page.getByText("serão perdidas", { exact: false }),
  ).toBeVisible();
  // saving again would be refused the same way
  await expect(saveButton(page)).toBeDisabled();
  await expect(page.getByText("Alterações ainda não enviadas")).toBeVisible();

  // the page's own reload does not stop at the leave warning
  const gets = () =>
    mockApi.requests.filter((r) => r.path === LOAD_PATH).length;
  const before = gets();
  await page.getByRole("button", { name: "Recarregar página" }).click();
  // a page reload: on the dev server that reloads every module
  await expect.poll(gets, { timeout: 20_000 }).toBeGreaterThan(before);
  // the explanation was read in this tab: the reload goes to the segments
  await expect(page.getByText("3 de 7 setores com segmento")).toBeVisible();
  await expect(continueButton(page)).toHaveCount(0);
});

test("a draft the backend refuses shows why", async ({ page, mockApi }) => {
  mockApi.override("POST /public/segment-draft/load", { json: link() });
  mockApi.override("POST /public/segment-draft/save", {
    status: 400,
    json: {
      status: "error",
      message: "Setor inexistente no rascunho",
      code: "errors.invalidParams",
    },
  });

  await openSegments(page);
  await pickRowSegment(page, row(page, 15), "Adulto");
  await send(page);

  await expect(page.getByText("O rascunho não foi aceito")).toBeVisible();
  await expect(page.getByText("Setor inexistente no rascunho")).toBeVisible();
  // the person can fix it and try again
  await expect(saveButton(page)).toBeEnabled();
});

test("a link that stops working on save says why and that the changes were not sent", async ({
  page,
  mockApi,
}) => {
  loadAfterSend(mockApi, deadLink("expired"), (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        status: "error",
        message: "Link inválido",
        code: "errors.unauthorized",
      }),
    }),
  );

  await openSegments(page);
  await pickRowSegment(page, row(page, 15), "Adulto");
  await send(page);

  await expect(page.getByText("Link de configuração inválido")).toBeVisible();
  // the reason comes from the link, not "copied by half"
  await expect(page.getByText("Este link expirou")).toBeVisible();
  await expect(page.getByText("Este link não é válido")).toHaveCount(0);
  await expect(
    page.getByText("As alterações desta página não foram enviadas"),
  ).toBeVisible();
  await expect(saveButton(page)).toHaveCount(0);
});

test("a send whose answer is lost but spent the link shows it was sent", async ({
  page,
  mockApi,
}) => {
  loadAfterSend(mockApi, deadLink("exhausted"), noAnswer);

  await openSegments(page);
  await pickRowSegment(page, row(page, 15), "Adulto");
  await send(page);

  await expect(
    page.getByText("Rascunho enviado", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Recebemos o rascunho.", { exact: false })).toBeVisible();
  await expect(page.getByText("Este link já foi usado")).toHaveCount(0);
  await expect(
    page.getByText("As alterações desta página não foram enviadas"),
  ).toHaveCount(0);
  await expect(saveButton(page)).toHaveCount(0);
});

test("a send whose answer is lost on a link still valid can be sent again", async ({
  page,
  mockApi,
}) => {
  let attempts = 0;
  loadAfterSend(mockApi, link(), async (route) => {
    attempts += 1;
    if (attempts === 1) return route.abort("failed");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(saved()),
    });
  });

  await openSegments(page);
  await pickRowSegment(page, row(page, 15), "Adulto");
  await send(page);

  await expect(
    page.getByText("Não foi possível enviar o rascunho"),
  ).toBeVisible();
  await expect(saveButton(page)).toBeEnabled();

  await send(page);
  await expectSent(page);
  expect(posted(mockApi)).toHaveLength(2);
});

test("a send with no answer on a link that cannot be checked says so", async ({
  page,
  mockApi,
}) => {
  loadAfterSend(mockApi, "abort", noAnswer);

  await openSegments(page);
  await pickRowSegment(page, row(page, 15), "Adulto");
  await send(page);

  await expect(
    page.getByText("Não sabemos se o rascunho chegou"),
  ).toBeVisible();
  await expect(
    page.locator('[data-save-error="uncertain"]'),
  ).toContainText("recarregue a página antes de enviar de novo");
});

test("a bulk target removed meanwhile assigns nothing", async ({
  page,
  mockApi,
}) => {
  mockApi.override("POST /public/segment-draft/load", { json: link() });

  await openSegments(page);
  await addButton(page, "Pediátrico").click();
  await expect(segmentItem(page, "n1")).toContainText("Pediátrico");

  await row(page, 15).locator("input[type=checkbox]").check();
  await openSelectById(page, "segment-draft-bulk-target");
  await pickOption(page, "Pediátrico");

  await page.getByRole("button", { name: "Remover o segmento Pediátrico" }).click();
  await page.getByRole("button", { name: "Remover", exact: true }).click();
  // the next segment added never takes the removed one's key
  await addButton(page, "Neonatologia").click();
  await expect(segmentItem(page, "n2")).toContainText("Neonatologia");
  await expect(segmentItem(page, "n1")).toHaveCount(0);

  await expect(
    page.getByRole("button", { name: "Atribuir", exact: true }),
  ).toBeDisabled();
  await expect(row(page, 15)).toContainText("Sem segmento");
  await expect(segmentItem(page, "n2").locator(".count")).toHaveText("0");
});

test("segments whose names clash are named in the message", async ({
  page,
  mockApi,
}) => {
  mockApi.override("POST /public/segment-draft/load", {
    json: link({
      segments: [
        ...SEGMENTS,
        { id: 3, name: "adulto", departments: [] },
      ],
    }),
  });

  await openSegments(page);
  await send(page);

  await expect(
    page.getByText("Confira o(s) segmento(s) Adulto, adulto"),
  ).toBeVisible();
  expect(posted(mockApi)).toHaveLength(0);
});

test("another link pasted in the same tab opens as a page of its own", async ({
  page,
  mockApi,
}) => {
  const OTHER = `8-${"fedcba9876543210".repeat(3)}`;
  mockApi.override("POST /public/segment-draft/load", { json: link() });

  await openSegments(page);
  await expect(page.getByText("3 de 7 setores com segmento")).toBeVisible();

  await page.evaluate((other) => {
    window.location.hash = other;
  }, OTHER);

  const loadsOf = (token: string) =>
    mockApi.requests.filter(
      (r) => r.path === LOAD_PATH && r.linkToken === token,
    ).length;
  // the page reloads itself: on the dev server that reloads every module
  await expect
    .poll(() => loadsOf(OTHER), { timeout: 20_000 })
    .toBeGreaterThan(0);
  await expect(page.getByText("3 de 7 setores com segmento")).toBeVisible();
});

test("leaving with unsaved changes asks first", async ({ page, mockApi }) => {
  mockApi.override("POST /public/segment-draft/load", { json: link() });

  await openSegments(page);
  await pickRowSegment(page, row(page, 15), "Adulto");

  const dialog = page.waitForEvent("dialog");
  void page.close({ runBeforeUnload: true });
  const prompt = await dialog;
  expect(prompt.type()).toBe("beforeunload");
  await prompt.accept();
});

test("several hospitals add a hospital filter", async ({ page, mockApi }) => {
  mockApi.override("POST /public/segment-draft/load", {
    json: link({
      hospitals: [
        { id: 1, name: "Hospital Exemplo" },
        { id: 2, name: "Hospital Exemplo Norte" },
      ],
      departments: [
        ...DEPARTMENTS,
        { idHospital: 2, idDepartment: 10, name: "UTI Adulto" },
      ],
    }),
  });

  await openSegments(page);
  await expect(page.getByText("3 de 8 setores com segmento")).toBeVisible();
  await expect(page.locator('[data-department="2:10"]')).toContainText(
    "Hospital Exemplo Norte",
  );

  await openSelectById(page, "segment-draft-filter-hospital");
  await pickOption(page, "Hospital Exemplo Norte");
  await expect(page.getByText("Mostrando 1 de 8 setores")).toBeVisible();
});

for (const [reason, message] of [
  [null, "Este link não é válido"],
  ["expired", "Este link expirou"],
  ["exhausted", "Este link já foi usado"],
  ["revoked", "Este link foi substituído por um mais novo ou cancelado"],
  // a reason the page has no message for
  ["superseded", "Este link não é válido"],
] as const) {
  test(`a link that opens nothing says why (${reason ?? "unknown"})`, async ({
    page,
    mockApi,
  }) => {
    mockApi.override("POST /public/segment-draft/load", {
      json: { status: "success", data: { valid: false, reason } },
    });

    await page.goto(`/configurar-segmentos#${LINK}`);

    await expect(page.getByText("Link de configuração inválido")).toBeVisible();
    await expect(page.getByText(message)).toBeVisible();
    await expect(saveButton(page)).toHaveCount(0);
  });
}

test("a link that cannot be loaded says so", async ({ page, mockApi }) => {
  mockApi.override("POST /public/segment-draft/load", {
    status: 500,
    json: { status: "error", message: "Ocorreu um erro inesperado" },
  });

  await page.goto(`/configurar-segmentos#${LINK}`);

  await expect(
    page.getByText("Não foi possível carregar o link"),
  ).toBeVisible();
});

test("the token goes in the body, never in a path", async ({
  page,
  mockApi,
}) => {
  mockApi.override("POST /public/segment-draft/load", { json: link() });
  mockApi.override("POST /public/segment-draft/save", { json: saved(601, 1) });

  await openSegments(page);
  await pickRowSegment(page, row(page, 15), "Adulto");
  await send(page);
  await expectSent(page);

  // (the dev server's StrictMode may load twice: check every call, not a count)
  const calls = mockApi.requests.filter((r) => r.path.startsWith(API_PATH));
  expect(new Set(calls.map((r) => `${r.method} ${r.path}`))).toEqual(
    new Set([`POST ${LOAD_PATH}`, `POST ${SAVE_PATH}`]),
  );
  expect(calls.every((r) => r.linkToken === LINK)).toBe(true);
  expect(mockApi.requests.some((r) => r.path.includes(LINK))).toBe(false);
});

test("an address without a token is an invalid link", async ({
  page,
  mockApi,
}) => {
  await page.goto(`/configurar-segmentos`);

  await expect(page.getByText("Link de configuração inválido")).toBeVisible();
  expect(mockApi.requests.filter((r) => r.path.startsWith(API_PATH))).toEqual(
    [],
  );
});
