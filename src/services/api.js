import axios from "axios";

import { store } from "store/index";
import { getStorageItem } from "utils/storage";
import { ensureFreshToken } from "store/refreshTokenManager";
import { installRateLimitRetry } from "services/rateLimit";

/**
 * AXIOS instance.
 * Intantiated axios to auto request from API Url.
 */
const requestConfig = {
  baseURL: import.meta.env.VITE_APP_API_URL,
};

export const instance = axios.create(requestConfig);
export const mockInstance = axios.create({ baseURL: "/" });
export const axiosBasic = axios.create();

const api = {};

/**
 * Endpoints.
 * All endpoints that can be accessible in API.
 */
const endpoints = {
  segments: "/segments",
  patient: "/patient",
  refreshToken: "/refresh-token",
  authentication: "/authenticate",
  oauth: "/auth-provider",
  prescriptions: "/prescriptions",
  prescriptionsStatusList: "/prescriptions/status-list",
  drugs: "/drugs",
  outliers: "/outliers",
  intervention: {
    base: "/intervention",
    reasons: "/intervention/reasons",
  },
  exams: "/exams",
  reports: "/reports",
  substance: "/substance",
  memory: "/memory",
  helpText: "/help-text",
  user: "/user",
  users: "/users",
  clinicalNotes: "/notes",
  editUser: "/editUser",
  editPrescription: "/editPrescription",
  summary: "/summary",
};

/**
 * Request config.
 * Set Authorization for API requests.
 */
export const setHeaders = () => {
  const token = getStorageItem("ac1") + getStorageItem("ac2");
  const apiKey = store.getState().user.account.apiKey;

  return token
    ? {
        headers: {
          Authorization: `Bearer ${token}`,
          "x-api-key": apiKey,
        },
      }
    : {
        headers: {
          "x-api-key": apiKey,
        },
      };
};

/**
 * Proactive token refresh for every request through `instance`.
 *
 * The `autoRefreshToken` Redux middleware only guards thunk dispatches; direct
 * `api.*()` calls from components bypass it. This interceptor runs the same
 * proactive refresh (sharing the single in-flight promise in Redux, so no
 * duplicate refreshes) so a stale access token is refreshed before the request
 * leaves. Auth endpoints are skipped to avoid recursion.
 */
const AUTH_ENDPOINTS = [
  endpoints.refreshToken,
  endpoints.authentication,
  endpoints.oauth,
];

instance.interceptors.request.use(async (config) => {
  const url = config.url || "";

  if (AUTH_ENDPOINTS.some((endpoint) => url.startsWith(endpoint))) {
    return config;
  }

  const refreshed = await ensureFreshToken();

  if (refreshed) {
    const ac1 = getStorageItem("ac1");
    const ac2 = getStorageItem("ac2");

    // setHeaders() already built the Authorization header synchronously with
    // the OLD token, so refreshing storage alone is not enough — overwrite the
    // header here, but only when a token header was actually attached (never
    // inject one onto intentionally unauthenticated calls).
    if (ac1 && ac2 && config.headers && config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${ac1 + ac2}`;
    }
  }

  return config;
});

/**
 * Rate limit (HTTP 429): the API limits the requests per user per minute.
 * Requests whose caller asks for `waitOnRateLimit` wait and are resent; the
 * others fail with the API's message.
 */
installRateLimitRetry(instance);

/**
 * Authentication.
 * Loggin and refresh token...
 */

const authenticate = (params) =>
  instance.post(endpoints.authentication, params, {
    withCredentials: true,
    headers: {
      "x-api-key": import.meta.env.VITE_APP_API_KEY,
    },
  });

const authenticateOAuth = (params) =>
  instance.post(endpoints.oauth, params, {
    withCredentials: true,
    headers: {
      "x-api-key": import.meta.env.VITE_APP_API_KEY,
    },
  });

const refreshToken = () => {
  const apiKey = store.getState().user.account.apiKey;

  return instance.post(
    endpoints.refreshToken,
    {},
    {
      withCredentials: true,
      headers: {
        "x-api-key": apiKey,
      },
    },
  );
};

const getAuthProvider = (schema) =>
  instance.get(`${endpoints.oauth}/${schema}`, {
    headers: {
      "x-api-key": import.meta.env.VITE_APP_API_KEY,
    },
  });

const forgotPassword = (email) => {
  return instance.get(`${endpoints.user}/forget?email=${email}`, {
    headers: {
      "x-api-key": import.meta.env.VITE_APP_API_KEY,
    },
  });
};

const getGetnameToken = () =>
  instance.get(`names/auth-token`, { ...setHeaders() });

api.names = {};

/**
 * Key of the encrypted patient names cache (utils/patientCache). The names
 * wait for it, so it has the timeout of a name lookup.
 */
api.names.getCacheKey = () =>
  instance.get(`names/cache-key`, { ...setHeaders(), timeout: 8000 });

/**
 * Segments.
 *
 */
const getSegments = (bearerToken, params = {}) =>
  instance.get(endpoints.segments, { params, ...setHeaders(bearerToken) });

/**
 * Exams.
 *
 */
api.exams = {};
api.exams.createExam = (params = {}) => {
  return instance.post(`/exams/create-multiple`, params, {
    ...setHeaders(),
  });
};

api.exams.deleteExam = (params = {}) => {
  return instance.post(`/exams/delete`, params, {
    ...setHeaders(),
  });
};

api.exams.getExamTypes = (params = {}) =>
  instance.get(`/exams/types/list`, {
    params,
    ...setHeaders(),
  });

const getExams = (bearerToken, admissionNumber, params = {}) =>
  instance.get(`${endpoints.exams}/${admissionNumber}`, {
    params,
    ...setHeaders(bearerToken),
  });

/**
 * Prescriptions.
 *
 */
// the filters go in the body: a long list of them made the URL too long for
// the server (414 Request-URI Too Large)
const getPrescriptions = (bearerToken, params = {}) =>
  instance.post(endpoints.prescriptions, params, setHeaders(bearerToken));

const getPrescriptionsStatusList = (bearerToken, idPrescriptionList) =>
  instance.post(
    endpoints.prescriptionsStatusList,
    { idPrescriptionList },
    setHeaders(bearerToken),
  );

const getPrescriptionById = (bearerToken, idPrescription, params = {}) =>
  instance.get(`${endpoints.prescriptions}/${idPrescription}`, {
    params,
    ...setHeaders(bearerToken),
  });

// the cultures are not part of the prescription payload: the culture card
// loads them when its tab is opened (features/culture/CultureSlice)
const getPrescriptionCultures = (bearerToken, idPrescription) =>
  instance.get(`${endpoints.prescriptions}/${idPrescription}/cultures`, {
    ...setHeaders(bearerToken),
  });

const getPrescriptionDrugPeriod = (
  bearerToken,
  idPrescriptionDrug,
  params = {},
) =>
  instance.get(`${endpoints.prescriptions}/drug/${idPrescriptionDrug}/period`, {
    params,
    ...setHeaders(bearerToken),
  });

const putPrescriptionById = (bearerToken, idPrescription, params = {}) =>
  instance.put(
    `${endpoints.prescriptions}/${idPrescription}`,
    params,
    setHeaders(bearerToken),
  );

const updatePrescriptionDrugNote = (
  bearerToken,
  idPrescriptionDrug,
  params = {},
) =>
  instance.put(
    `${endpoints.prescriptions}/drug/${idPrescriptionDrug}`,
    params,
    setHeaders(bearerToken),
  );

const updatePrescriptionDrugForm = (bearerToken, params = {}) =>
  instance.put(
    `${endpoints.prescriptions}/drug/form`,
    params,
    setHeaders(bearerToken),
  );

const shouldUpdatePrescription = (bearerToken, idPrescription, params = {}) => {
  return instance.get(`${endpoints.prescriptions}/${idPrescription}/update`, {
    params,
    ...setHeaders(bearerToken),
  });
};

const searchPrescriptions = (bearerToken, term) =>
  instance.get(`${endpoints.prescriptions}/search`, {
    params: {
      term,
    },
    ...setHeaders(bearerToken),
  });

/**
 *
 * Edit Prescription
 */

const savePrescriptionDrug = (bearerToken, idPrescriptionDrug, params = {}) => {
  if (idPrescriptionDrug) {
    return instance.put(
      `${endpoints.editPrescription}/drug/${idPrescriptionDrug}`,
      params,
      setHeaders(bearerToken),
    );
  }

  return instance.post(
    `${endpoints.editPrescription}/drug`,
    params,
    setHeaders(bearerToken),
  );
};

const suspendPrescriptionDrug = (bearerToken, idPrescriptionDrug, suspend) => {
  return instance.put(
    `${endpoints.editPrescription}/drug/${idPrescriptionDrug}/suspend/${
      suspend ? 1 : 0
    }`,
    {},
    setHeaders(bearerToken),
  );
};

const getPrescriptionMissingDrugs = (bearerToken, idPrescription) => {
  return instance.get(
    `${endpoints.editPrescription}/${idPrescription}/missing-drugs`,
    {
      ...setHeaders(bearerToken),
    },
  );
};

const copyPrescriptionMissingDrugs = (bearerToken, idPrescription, idDrugs) => {
  return instance.post(
    `${endpoints.editPrescription}/${idPrescription}/missing-drugs/copy`,
    { idDrugs },
    setHeaders(bearerToken),
  );
};

/**
 * Patients.
 *
 */

const updatePatient = (bearerToken, admissionNumber, params = {}) =>
  instance.post(
    `${endpoints.patient}/${admissionNumber}`,
    params,
    setHeaders(bearerToken),
  );

const getPatientList = (bearerToken, params = {}) =>
  instance.get(endpoints.patient, { params, ...setHeaders(bearerToken) });

api.patient = {};
api.patient.getPatientList = (params) => {
  return instance.post("/patient/list", params, setHeaders());
};

/**
 * Drugs.
 *
 */
const getDrugs = (bearerToken, params = {}) =>
  instance.get(endpoints.drugs, { params, ...setHeaders(bearerToken) });

const getDrugsBySegment = (bearerToken, idSegment, params = {}) =>
  instance.get(
    idSegment ? `${endpoints.drugs}/${idSegment}` : endpoints.drugs,
    {
      params,
      ...setHeaders(bearerToken),
    },
  );

const getDrugFrequencies = (bearerToken, { ...params }) =>
  instance.get(`${endpoints.drugs}/frequencies`, {
    params,
    ...setHeaders(bearerToken),
  });

const getDrugSummary = (bearerToken, idDrug, idSegment) =>
  instance.get(`${endpoints.drugs}/summary/${idSegment || 1}/${idDrug}`, {
    ...setHeaders(bearerToken),
  });

const getDrugResources = (bearerToken, idDrug, idSegment, idHospital) =>
  instance.get(`${endpoints.drugs}/resources/${idDrug}/${idSegment ?? 1}`, {
    ...setHeaders(bearerToken),
  });

/**
 * Substances
 *
 */

const getSubstances = (bearerToken, params = {}) =>
  instance.get(endpoints.substance, {
    params,
    ...setHeaders(bearerToken),
  });

const getSubstanceClasses = (bearerToken, params = {}) =>
  instance.get(`${endpoints.substance}/class`, {
    params,
    ...setHeaders(bearerToken),
  });

/**
 * Intervention.
 *
 */
const getInterventions = (bearerToken, params) =>
  instance.get(endpoints.intervention.base, {
    params,
    ...setHeaders(bearerToken),
  });

const searchInterventions = (bearerToken, params) =>
  instance.post(
    `${endpoints.intervention.base}/search`,
    params,
    setHeaders(bearerToken),
  );

const getInterventionReasons = (
  bearerToken,
  { idSegment, idDrug, ...params },
) =>
  instance.get(endpoints.intervention.reasons, {
    params,
    ...setHeaders(bearerToken),
  });

const updateIntervention = (bearerToken, params) =>
  instance.put(
    `${endpoints.intervention.base}`,
    params,
    setHeaders(bearerToken),
  );

/**
 * Memory
 */

const getMemory = (bearerToken, type) =>
  instance.get(`${endpoints.memory}/${type}`, {
    ...setHeaders(bearerToken),
  });

const putMemory = (bearerToken, { id, ...params }) => {
  if (id) {
    return instance.put(
      `${endpoints.memory}/${id}`,
      params,
      setHeaders(bearerToken),
    );
  }

  return instance.put(`${endpoints.memory}`, params, setHeaders(bearerToken));
};

const putMemoryUnique = (bearerToken, { type, ...params }) => {
  return instance.put(
    `${endpoints.memory}/unique/${type}`,
    params,
    setHeaders(bearerToken),
  );
};

/**
 * Custom Forms.
 *
 */
api.customForms = {};
api.customForms.putCustomForm = ({ id, ...params }) => {
  if (id) {
    return instance.put(
      `${endpoints.memory}/custom-forms/${id}`,
      params,
      setHeaders(),
    );
  }

  return instance.put(`${endpoints.memory}/custom-forms`, params, setHeaders());
};

api.memoryRecords = {};

api.memoryRecords.getEditableMemories = () =>
  instance.get(endpoints.memory, {
    ...setHeaders(),
  });

api.memoryRecords.getMemoryRecord = (id) =>
  instance.get(`${endpoints.memory}/id/${id}`, {
    ...setHeaders(),
  });

api.memoryRecords.putRecord = ({ id, ...params }) => {
  if (id) {
    return instance.put(`${endpoints.memory}/${id}`, params, setHeaders());
  }

  return instance.put(`${endpoints.memory}`, params, setHeaders());
};

api.helpText = {};

api.helpText.getHelpText = (key) =>
  instance.get(`${endpoints.helpText}/${key}`, {
    ...setHeaders(),
  });

api.helpText.updateHelpText = (key, content) =>
  instance.put(`${endpoints.helpText}/${key}`, { content }, setHeaders());

/**
 * User.
 *
 */

const updatePassword = (bearerToken, { ...params }) => {
  return instance.put(`${endpoints.user}`, params, setHeaders(bearerToken));
};

const completeOnboarding = () => {
  return instance.post(
    `${endpoints.user}/complete-onboarding`,
    {},
    setHeaders(),
  );
};

const resetPassword = (token, password) => {
  return instance.post(
    `${endpoints.user}/reset`,
    { reset_token: token, newpassword: password },
    {
      headers: {
        "x-api-key": import.meta.env.VITE_APP_API_KEY,
      },
    },
  );
};

const searchUsers = (bearerToken, term) =>
  instance.get(`${endpoints.users}/search`, {
    params: {
      term,
    },
    ...setHeaders(bearerToken),
  });

/**
 * ClinicalNotes.
 *
 */
const getClinicalNotes = (bearerToken, admissionNumber, params) =>
  instance.get(`${endpoints.clinicalNotes}/${admissionNumber}/v2`, {
    params,
    ...setHeaders(bearerToken),
  });

const createClinicalNote = (bearerToken, params = {}) =>
  instance.post(`${endpoints.clinicalNotes}`, params, setHeaders(bearerToken));

const updateClinicalNote = (bearerToken, id, params) => {
  return instance.post(`${endpoints.clinicalNotes}/${id}`, params, {
    ...setHeaders(bearerToken),
  });
};

/**
 * Score Wizard
 */

const scorePrepareGeneration = (params) =>
  instance.post(
    `/outliers/generate/prepare/${params.idSegment}/${params.idDrug}`,
    {},
    {
      ...setHeaders(),
    },
  );

const scoreGenerateSingle = (params) =>
  instance.post(
    `/outliers/generate/single/${params.idSegment}/${params.idDrug}`,
    {},
    {
      ...setHeaders(),
    },
  );

const scoreAddHistory = (params) =>
  instance.post(
    `/outliers/generate/add-history/${params.idSegment}/${params.idDrug}`,
    {},
    {
      ...setHeaders(),
    },
  );

const scoreRemoveOutlier = (params) =>
  instance.post(
    `/outliers/generate/remove-outlier/${params.idSegment}/${params.idDrug}`,
    {},
    {
      ...setHeaders(),
    },
  );

const scoreConfigDrugV2 = (params) =>
  instance.post(
    `/outliers/generate/config/${params.idSegment}/${params.idDrug}/v2`,
    params,
    {
      ...setHeaders(),
    },
  );

/**
 * Prescription single
 */
api.prescription = {};
api.prescription.startEvaluation = (params) =>
  instance.post(`/prescriptions/start-evaluation`, params, {
    ...setHeaders(),
  });

// `config`: the multiple check sends it once per prescription and asks to
// wait on the rate limit (waitOnRateLimit, see services/rateLimit.ts)
api.prescription.setStatus = (params, config = {}) =>
  instance.post(`/prescriptions/status`, params, {
    ...setHeaders(),
    ...config,
  });

api.prescription.review = (params) =>
  instance.post(`/prescriptions/review`, params, {
    ...setHeaders(),
  });

api.prescription.getPepLink = (params) =>
  instance.get(`/prescriptions/pep-link`, {
    params,
    ...setHeaders(),
  });

api.prescription.traceInteraction = (params) =>
  instance.get(`/prescriptions/interaction-trace`, {
    params,
    ...setHeaders(),
  });

api.prescription.getAllergyRecords = (idPrescription) =>
  instance.get(`/prescriptions/${idPrescription}/allergy-records`, {
    ...setHeaders(),
  });

api.prescription.updateAllergySubstance = (params) =>
  instance.put(`/allergy-records/substance`, params, setHeaders());

// maintainers, test schema only (the backend refuses any other)
api.prescription.createTestCase = (params) =>
  instance.post(`/prescriptions/test-case`, params, setHeaders());

/**
 * Schema params (read only: edited in admin)
 */
api.schemaParams = {};
// the schema comes from the token
api.schemaParams.get = () => instance.get(`/schema-params`, setHeaders());

/**
 * Conciliation
 */
api.conciliation = {};
api.conciliation.createConciliation = (params) =>
  instance.post(`/conciliation/create`, params, {
    ...setHeaders(),
  });

api.conciliation.copy = (params) =>
  instance.post(`/conciliation/copy`, params, {
    ...setHeaders(),
  });

api.conciliation.getAvailableConciliations = (params) =>
  instance.get(`/conciliation/list-available`, {
    params,
    ...setHeaders(),
  });

/**
 * substance namespace
 */
api.substance = {};
api.substance.findSubstances = (term) =>
  instance.get(`${endpoints.substance}/find`, {
    params: {
      term,
    },
    ...setHeaders(),
  });

api.substance.resolveSubstances = (ids) =>
  instance.get(`${endpoints.substance}/resolve`, {
    params: {
      ids: (ids ?? []).join(","),
    },
    ...setHeaders(),
  });

api.substance.findSubstanceClasses = (term) =>
  instance.get(`${endpoints.substance}/class/find`, {
    params: {
      term,
    },
    ...setHeaders(),
  });

api.substance.resolveSubstanceClasses = (ids) =>
  instance.get(`${endpoints.substance}/class/resolve`, {
    params: {
      ids: (ids ?? []).join(","),
    },
    ...setHeaders(),
  });

api.substance.getHandling = (params) =>
  instance.get(`${endpoints.substance}/handling`, {
    params,
    ...setHeaders(),
  });

/**
 * drugs namespace
 */
api.drugs = {};
api.drugs.findDrugs = (term) =>
  instance.get(`/drugs/find`, {
    params: {
      term,
    },
    ...setHeaders(),
  });

api.drugs.resolveDrugs = (ids) =>
  instance.get(`/drugs/resolve`, {
    params: {
      ids: (ids ?? []).join(","),
    },
    ...setHeaders(),
  });

api.drugs.getDrugAttributes = (idSegment, idDrug) =>
  instance.get(`/drugs/attributes/${idSegment}/${idDrug}`, {
    ...setHeaders(),
  });

api.drugs.saveDrugAttributes = (params) =>
  instance.post(`/drugs/attributes`, params, {
    ...setHeaders(),
  });

api.drugs.updateSubstance = (params = {}) => {
  return instance.post(`/drugs/substance`, params, {
    ...setHeaders(),
  });
};

api.drugs.getDrugUnitConversion = (idDrug) =>
  instance.get(`/drugs/unit-conversion/${idDrug}`, {
    ...setHeaders(),
  });

api.drugs.saveUnitConversion = (idDrug, params) =>
  instance.post(`/drugs/unit-conversion/${idDrug}`, params, {
    ...setHeaders(),
  });

api.drugs.processDrugScores = (idDrug) =>
  instance.post(
    `/drugs/process-scores/${idDrug}`,
    {},
    {
      ...setHeaders(),
    },
  );

api.drugs.getDrugDashboard = (idSegment, idDrug, dose, frequency) =>
  instance.get(`/drugs/dashboard/${idSegment}/${idDrug}`, {
    params: { dose, frequency },
    ...setHeaders(),
  });

api.drugs.updateOutlier = (idOutlier, params) =>
  instance.put(`${endpoints.outliers}/${idOutlier}`, params, {
    ...setHeaders(),
  });

/**
 * support namespace
 */
api.support = {};
api.support.getTickets = () =>
  instance.get(`/support/list-tickets/v2`, {
    ...setHeaders(),
  });

api.support.listRequesters = () =>
  instance.get(`/support/list-requesters`, {
    ...setHeaders(),
  });

api.support.getPendingActionTickets = () =>
  instance.get(`/support/list-pending`, {
    ...setHeaders(),
  });

api.support.createTicket = (params) => {
  const formData = new FormData();

  if (params.fileList && params.fileList.length) {
    params.fileList.forEach((f) => {
      formData.append("fileList[]", f);
    });
  }

  Object.keys(params).forEach((k) => {
    if (k !== "fileList") {
      formData.append(k, params[k]);
    }
  });

  const config = setHeaders();
  config.headers["content-type"] = "multipart/form-data";

  return instance.post(`/support/create-ticket`, formData, config);
};

api.support.addAttachment = (params) => {
  const formData = new FormData();
  formData.append("id_ticket", params.id_ticket);

  Object.keys(params).forEach((key) => {
    if (key !== "id_ticket") {
      if (params[key]) {
        params[key].forEach((f) => {
          formData.append(`${key}[]`, f);
        });
      }
    }
  });

  const config = setHeaders();
  config.headers["content-type"] = "multipart/form-data";

  return instance.post(`/support/attachment`, formData, config);
};

api.support.createClosedTicket = (params) =>
  instance.post(`/support/create-closed-ticket`, params, {
    ...setHeaders(),
  });

api.support.fetchN0Response = (params) =>
  instance.post(`/support/ask-n0`, params, {
    ...setHeaders(),
  });

api.support.fetchN0Form = (params) =>
  instance.post(`/support/ask-n0-form`, params, {
    ...setHeaders(),
  });

api.support.fetchKnowledgeBaseArticles = (params) =>
  instance.post(`/support/knowledge-base-articles`, params, {
    ...setHeaders(),
  });

/**
 * knowledge base namespace
 */
api.knowledgeBase = {};
api.knowledgeBase.getArticles = () =>
  instance.get(`/knowledge-base/articles`, { ...setHeaders() });
api.knowledgeBase.getArticle = (idArticle) =>
  instance.get(`/knowledge-base/articles/${idArticle}`, { ...setHeaders() });
api.knowledgeBase.search = (params) =>
  instance.post(`/knowledge-base/search`, params, { ...setHeaders() });
api.knowledgeBase.getElements = (params) =>
  instance.get(`/knowledge-base/elements`, { params, ...setHeaders() });
api.knowledgeBase.saveElement = (params) =>
  instance.put(`/knowledge-base/elements`, params, { ...setHeaders() });

/**
 * news namespace
 */
api.news = {};
api.news.getList = (params = {}) =>
  instance.get(`/news`, { params, ...setHeaders() });

/**
 * infection control namespace
 */
api.infectionControl = {};
api.infectionControl.getAntimicrobialTimeline = (admissionNumber) =>
  instance.get(`/infection-control/antimicrobial-timeline/${admissionNumber}`, {
    ...setHeaders(),
  });
api.infectionControl.getAdmission = (admissionNumber) =>
  instance.get(`/infection-control/admission/${admissionNumber}`, {
    ...setHeaders(),
  });
// status and last review of the admission, for the screening
api.infectionControl.getAdmissionSummary = (admissionNumber) =>
  instance.get(`/infection-control/admission/${admissionNumber}/summary`, {
    ...setHeaders(),
  });
api.infectionControl.getRecentCultures = (admissionNumber) =>
  instance.get(`/infection-control/admission/${admissionNumber}/cultures`, {
    ...setHeaders(),
  });
api.infectionControl.followAdmission = (admissionNumber) =>
  instance.post(
    `/infection-control/admission/${admissionNumber}/follow`,
    {},
    setHeaders(),
  );
// the interventions infection control registered for the admission, and
// what a new one can be registered on (its running antimicrobials, the patient)
api.infectionControl.getInterventions = (admissionNumber) =>
  instance.get(
    `/infection-control/admission/${admissionNumber}/interventions`,
    setHeaders(),
  );
api.infectionControl.saveReview = (params = {}) =>
  instance.post(`/infection-control/review`, params, setHeaders());
api.infectionControl.listAdmissions = (params = {}) =>
  instance.post(`/infection-control/admissions`, params, setHeaders());
// the status of the admissions the worklist shows (lightweight refresh)
api.infectionControl.listAdmissionsStatus = (admissionNumbers) =>
  instance.post(
    `/infection-control/admissions/status`,
    { admissionNumbers },
    setHeaders(),
  );
// one batch per call, resumed after the `next` of the previous one
api.infectionControl.backfill = (params = {}) =>
  instance.post(`/infection-control/backfill`, params, setHeaders());
api.infectionControl.backfillSummary = (params = {}) =>
  instance.post(`/infection-control/backfill-summary`, params, setHeaders());
api.infectionControl.getInterventionReasons = () =>
  instance.get(endpoints.intervention.reasons, setHeaders());
// the active clinical note types, for the note of a review
api.infectionControl.getClinicalNoteTypes = () =>
  instance.get("/infection-control/clinical-note-types", setHeaders());
// the schema's exam trigger rules a review can turn on per drug; with an
// admission, its patient's current result of each exam (the settings ask
// without one)
api.infectionControl.getExamTriggers = (admissionNumber) =>
  instance.get("/infection-control/exam-triggers", {
    ...setHeaders(),
    params: { admissionNumber },
  });
// replaces the whole list of rules: a rule left out is deleted
api.infectionControl.saveExamTriggers = (rules) =>
  instance.put("/infection-control/exam-triggers", { rules }, setHeaders());

// the antimicrobials whose courses need no review: substances, and drugs
// without a substance
api.infectionControl.getReviewExceptions = () =>
  instance.get("/infection-control/review-exceptions", setHeaders());
// what the list can hold, by name
api.infectionControl.searchReviewExceptionOptions = (term) =>
  instance.get("/infection-control/review-exceptions/options", {
    params: { q: term },
    ...setHeaders(),
  });
// replaces the whole list: a substance or drug left out is reviewed again
api.infectionControl.saveReviewExceptions = (params) =>
  instance.put("/infection-control/review-exceptions", params, setHeaders());
// the exams the antimicrobial timeline opens with
api.infectionControl.getTimelineExams = () =>
  instance.get("/infection-control/timeline-exams", setHeaders());
api.infectionControl.saveTimelineExams = (params) =>
  instance.put("/infection-control/timeline-exams", params, setHeaders());
// whether each fixed trigger (expiry, posology, culture) starts on in a drug's
// first evaluation
api.infectionControl.getTriggerDefaults = () =>
  instance.get("/infection-control/trigger-defaults", setHeaders());
api.infectionControl.saveTriggerDefaults = (params) =>
  instance.put("/infection-control/trigger-defaults", params, setHeaders());

// the antimicrobials, by name
api.infectionControl.searchAntimicrobials = (term) =>
  instance.get("/infection-control/antimicrobials", {
    params: { q: term },
    ...setHeaders(),
  });

/**
 * training namespace
 */
api.training = {};
api.training.getList = (params = {}) =>
  instance.get(`/training/list`, { params, ...setHeaders() });
api.training.getOverview = (params = {}) =>
  instance.get(`/training/overview`, { params, ...setHeaders() });
api.training.getItems = (idTraining) =>
  instance.get(`/training/${idTraining}/items`, { ...setHeaders() });
api.training.finishItem = (idTrainingItem, params = {}) =>
  instance.post(`/training/item/${idTrainingItem}/finish`, params, {
    ...setHeaders(),
  });
api.training.getCertificate = (idTraining) =>
  instance.get(`/training/${idTraining}/certificate`, { ...setHeaders() });
// public endpoint: setHeaders() reads the api key from Redux and the bearer
// from storage, both empty for an anonymous visitor, so the key comes from the
// env var here - same as forgotPassword / resetPassword
api.training.validateCertificate = (code) =>
  instance.get(`/public/certificate/${code}`, {
    headers: {
      "x-api-key": import.meta.env.VITE_APP_API_KEY,
    },
  });

/**
 * Getname validation namespace (public page /validar-getname#<token>; links
 * handed out before still open /validar-getname/<token>). Public endpoints, as
 * validateCertificate above: the api key comes from the env var and the link
 * token, posted in the body, is the credential.
 */
api.getnameValidation = {};
// The link token goes in the JSON body of a POST: never in the path or the
// query string, which access logs and the browser telemetry record, and not in
// a custom header, which the API gateway does not let through.
const publicHeaders = () => ({
  headers: {
    "x-api-key": import.meta.env.VITE_APP_API_KEY,
  },
});
api.getnameValidation.getPlan = (token) =>
  instance.post(`/public/getname-validation/plan`, { token }, publicHeaders());
api.getnameValidation.getAuthToken = (token) =>
  instance.post(
    `/public/getname-validation/auth-token`,
    { token },
    publicHeaders(),
  );
api.getnameValidation.saveResult = (token, params) =>
  instance.post(
    `/public/getname-validation/result`,
    { ...params, token },
    publicHeaders(),
  );

/**
 * Segment draft namespace (public page /configurar-segmentos#<token>).
 * Public endpoints, as getnameValidation above: the link token (posted in the
 * body) is the credential. Saving stores a draft that the NoHarm team reviews
 * in the admin; nothing in the schema's segments changes here.
 */
api.segmentDraft = {};
api.segmentDraft.get = (token) =>
  instance.post(`/public/segment-draft/load`, { token }, publicHeaders());
api.segmentDraft.save = (token, params) =>
  instance.post(
    `/public/segment-draft/save`,
    { ...params, token },
    publicHeaders(),
  );

/**
 * Summary namespace
 */
api.summary = {};
api.summary.getSummary = (admissionNumber, mock) =>
  instance.get(`${endpoints.summary}/${admissionNumber}`, {
    params: {
      mock,
    },
    ...setHeaders(),
  });

api.summary.prompt = (params = {}) => {
  return instance.post(`/summary/prompt`, params, {
    ...setHeaders(),
  });
};

/**
 * Navigation namespace
 */
api.navigation = {};
api.navigation.copyPatient = (params = {}) => {
  return instance.post(`/navigation/copy`, params, {
    ...setHeaders(),
  });
};

api.navigation.createDischargeSummary = (params = {}) => {
  return instance.post(`/navigation/discharge-summary`, params, {
    ...setHeaders(),
  });
};

/**
 * Intervention
 */
api.intervention = {};
// `config`: the multiple outcome sends both once per intervention and asks to
// wait on the rate limit (waitOnRateLimit); the single outcome fails at once
api.intervention.getOutcomeData = (params, config = {}) =>
  instance.get(`/intervention/outcome-data`, {
    params,
    ...setHeaders(),
    ...config,
  });

api.intervention.setOutcome = (params = {}, config = {}) => {
  return instance.post(`/intervention/set-outcome`, params, {
    ...setHeaders(),
    ...config,
  });
};

/**
 * ClinicalNotes namespace
 */
api.clinicalNotes = {};
api.clinicalNotes.removeAnnotation = (params = {}) => {
  return instance.post("/notes/remove-annotation", params, {
    ...setHeaders(),
  });
};

api.clinicalNotes.getSingle = (params) =>
  instance.get(`/notes/single/${params.id}`, {
    params,
    ...setHeaders(),
  });

api.clinicalNotes.getUserLast = (params) =>
  instance.get(`/notes/get-user-last`, {
    params,
    ...setHeaders(),
  });

api.clinicalNotes.getUserLastList = (params) =>
  instance.get(`/notes/get-user-last-list`, {
    params,
    ...setHeaders(),
  });

api.clinicalNotes.createClinicalNote = (params = {}) =>
  instance.post(`${endpoints.clinicalNotes}`, params, setHeaders());

api.clinicalNotes.generateSoap = (params = {}) =>
  instance.post(`${endpoints.clinicalNotes}/soap`, params, setHeaders());

api.clinicalNotes.requestDigitalSignature = (params = {}) =>
  instance.post(
    `${endpoints.clinicalNotes}/digital-signature`,
    params,
    setHeaders(),
  );

api.clinicalNotes.listByPrescription = (idPrescription) =>
  instance.get(`/prescription-clinical-note/${idPrescription}`, {
    ...setHeaders(),
  });

api.clinicalNotes.upsert = (params = {}) =>
  instance.post(`/prescription-clinical-note`, params, { ...setHeaders() });

/**
 * User admin
 */
api.userAdmin = {};
api.userAdmin.upsertUser = (params = {}) =>
  instance.post(endpoints.editUser, params, { ...setHeaders() });

api.userAdmin.getUsers = (params = {}) =>
  instance.get(endpoints.users, { params, ...setHeaders() });

api.userAdmin.getUserManagers = (params = {}) =>
  instance.get(`/user-admin/manager-list`, { params, ...setHeaders() });

api.userAdmin.getContactList = (params = {}) =>
  instance.get(`/user-admin/contact-list`, { params, ...setHeaders() });

/**
 * Segment namespace
 */
api.segments = {};
api.segments.getDepartments = (params = {}) =>
  instance.get(`${endpoints.segments}/departments`, {
    params,
    ...setHeaders(),
  });

/**
 * TAGS
 */
api.tags = {};
api.tags.getTags = (params = {}) =>
  instance.get(`tag/list`, {
    params,
    ...setHeaders(),
  });

/**
 * LISTS
 */
api.lists = {};
api.lists.getIcds = (params = {}) =>
  instance.get(`lists/icds`, {
    params,
    ...setHeaders(),
  });

api.lists.getRoutes = (params = {}) =>
  instance.get(`lists/routes`, {
    params,
    ...setHeaders(),
  });

api.lists.findIcds = (term) =>
  instance.get(`lists/icds/find`, {
    params: {
      term,
    },
    ...setHeaders(),
  });

api.lists.resolveIcds = (ids) =>
  instance.get(`lists/icds/resolve`, {
    params: {
      ids: (ids ?? []).join(","),
    },
    ...setHeaders(),
  });

/**
 * PROTOCOLS
 */
api.protocols = {};
api.protocols.getProtocols = (params = {}) =>
  instance.get(`protocol/list`, {
    params,
    ...setHeaders(),
  });

api.protocols.getProtocolDescription = (idProtocol) =>
  instance.get(`protocol/${idProtocol}/description`, {
    ...setHeaders(),
  });

api.protocols.tracePrescription = (params = {}) =>
  instance.get(`protocol/prescription-trace`, {
    params,
    ...setHeaders(),
  });

api.protocols.testSample = (params = {}) =>
  instance.post(`protocol/test/sample`, params, {
    ...setHeaders(),
  });

api.protocols.testConfig = (params = {}) =>
  instance.post(`protocol/test`, params, {
    ...setHeaders(),
  });

api.protocols.aiAgentChat = (params = {}) =>
  instance.post(`protocol/ai/agent-chat`, params, {
    ...setHeaders(),
  });

/**
 * AUTH
 */
api.auth = {};
api.auth.getSwitchSchemaData = (params = {}) =>
  instance.get(`switch-schema`, {
    params,
    ...setHeaders(),
  });

api.auth.switchToSchema = (params = {}) =>
  instance.post("switch-schema", params, {
    withCredentials: true,
    ...setHeaders(),
  });

/** GENERAL */
api.general = {};

const searchNames = (term) =>
  instance.get(`/names/search/${term?.replaceAll("/", "")}`, {
    ...setHeaders(),
  });

api.general.getQueueStatus = (requestId) =>
  instance.get(`/queue/status/${requestId}`, {
    ...setHeaders(),
  });

/**
 * API
 * all functions that can be used in API.
 */
const methods = {
  ...api,
  authenticate,
  authenticateOAuth,
  refreshToken,
  getAuthProvider,
  getGetnameToken,
  searchNames,
  getSegments,
  getPrescriptions,
  getPrescriptionsStatusList,
  getPrescriptionById,
  getPrescriptionCultures,
  getPrescriptionDrugPeriod,
  putPrescriptionById,
  getPatientList,
  getDrugs,
  getDrugsBySegment,
  getDrugSummary,
  getDrugFrequencies,
  getInterventionReasons,
  updateIntervention,
  getInterventions,
  searchInterventions,
  getExams,
  updatePatient,
  updatePrescriptionDrugNote,
  updatePrescriptionDrugForm,
  getSubstances,
  getSubstanceClasses,
  shouldUpdatePrescription,
  getMemory,
  putMemory,
  putMemoryUnique,
  updatePassword,
  completeOnboarding,
  forgotPassword,
  resetPassword,
  getClinicalNotes,
  updateClinicalNote,
  createClinicalNote,
  searchUsers,
  savePrescriptionDrug,
  suspendPrescriptionDrug,
  getDrugResources,
  searchPrescriptions,
  getPrescriptionMissingDrugs,
  copyPrescriptionMissingDrugs,
  scorePrepareGeneration,
  scoreGenerateSingle,
  scoreConfigDrugV2,
  scoreAddHistory,
  scoreRemoveOutlier,
};

export default methods;
