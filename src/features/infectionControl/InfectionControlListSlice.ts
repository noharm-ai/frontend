import { createSlice, createAsyncThunk, PayloadAction } from "@reduxjs/toolkit";
import { AxiosError } from "axios";

import api from "services/api";
import hospital from "services/hospital";
import { getStoredSession } from "services/rateLimit";
import { InfectionControlStatusEnum } from "models/InfectionControlEnum";

import { IFollowUpPending, ITriggerDefaults } from "./InfectionControlSlice";
import {
  DEFAULT_SORT,
  isSameSort,
  loadSort,
  sortFromParam,
  sortToParam,
  toWorklistSort,
  IWorklistSort,
} from "./worklistPreferences";

export const PAGE_SIZE = 50;
// the worklist loads at most this many admissions and pages them in the
// browser, where the patient names are
export const LIST_LIMIT = 500;
// the status refresh runs at most once in this many milliseconds: every
// window focus asks for it, and the requests count against the user's rate
// limit like any other
export const REFRESH_INTERVAL_MS = 10000;

const ALL_STATUSES = [
  InfectionControlStatusEnum.PENDING,
  InfectionControlStatusEnum.REVISED,
  InfectionControlStatusEnum.CLOSED,
];

// one followed admission of the worklist
export interface IFollowedAdmission {
  admissionNumber: number;
  idPatient: string | null;
  birthdate: string | null;
  gender: string | null;
  admissionDate: string | null;
  bed: string | null;
  department: string | null;
  // the global score of the latest prescription-day, as the prescription
  // prioritization shows it; null before it is calculated
  globalScore: number | null;
  // the sum of the AWaRe weights of the antimicrobials still prescribed
  // (Access 1, Watch 2, Reserve 3, Not recommended 4, no group 1), as the
  // rule last saw them; null before the rule runs on the record
  awareScore: number | null;
  // the highest AWaRe group (1 Access ... 4 Not recommended) among those
  // antimicrobials, the color of the score; null when none has a group
  awareScoreLevel: number | null;
  // InfectionControlStatusEnum
  status: number;
  statusDate: string;
  nextReviewDate: string | null;
  // the earliest valid-until date among the evaluations in force
  earliestValidUntil: string | null;
  pendings: IFollowUpPending[];
}

// an option chosen in a searched select, kept with its name so it shows
// while other searches come and go
export interface ILabeledValue {
  value: number;
  label: string;
}

// a range of treatment days (D1 is the first 24 hours); either end may be open
export interface ITreatmentDays {
  from: number | null;
  to: number | null;
}

// what an antimicrobial criterion is searched by: drugs or substances, never
// both
export type AntimicrobialCriterionType = "drug" | "substance";

// one running antimicrobial the worklist asks for: any of these drugs or any
// of these substances, as its type says, on a treatment day of the range;
// every part is optional
export interface IAntimicrobialCriterion {
  type: AntimicrobialCriterionType;
  drugs: ILabeledValue[];
  substances: ILabeledValue[];
  treatmentDays: ITreatmentDays | null;
}

export const EMPTY_CRITERION: IAntimicrobialCriterion = {
  type: "drug",
  drugs: [],
  substances: [],
  treatmentDays: null,
};

// at most this many antimicrobial criteria (the backend refuses more)
export const MAX_CRITERIA = 10;

/** Whether a criterion asks for nothing yet */
export const isEmptyCriterion = (criterion: IAntimicrobialCriterion) =>
  !criterion.drugs.length &&
  !criterion.substances.length &&
  !criterion.treatmentDays;

// an antimicrobial found by name
export interface IAntimicrobialOption {
  id: number;
  name: string;
}

// the worklist filters; the antimicrobials and substances keep their names,
// filtersToRequest sends only the ids
export interface IInfectionControlListFilters {
  // InfectionControlStatusEnum shown; none means every status
  status: number[];
  // department of the latest prescription of the admission
  idDepartment: number[];
  // segment of the latest prescription of the admission
  idSegment: number[];
  // InfectionControlPendingTypeEnum: admissions with any of these open
  pendingTypes: number[];
  admissionNumbers: number[];
  // only admissions whose scheduled review date has passed
  overdueReview: boolean;
  // the filters below match what the follow-up last saw running
  // admissions meeting any criterion, or every one with
  // antimicrobialsMatchAll, each by a running antimicrobial of its own (e.g.
  // amoxicillin on D1 and vancomycin on D2). One value, so the "see more"
  // badge counts it once
  antimicrobials: IAntimicrobialCriterion[];
  // how the criteria combine; the badge leaves it out, it is part of them
  antimicrobialsMatchAll: boolean;
  // admissions running an antimicrobial of any of these AWaRe levels
  awareLevels: number[];
  // admissions with an evaluation in force judged non conforming
  nonConforming: boolean;
  // admissions with an antimicrobial still prescribed, whichever it is, that
  // needs review: leaves out the ones whose last order ended and are only kept
  // for the 36h gap tolerance
  activeCourse: boolean;
  // also the admissions running only antimicrobials that need no review
  // (the review exceptions), hidden otherwise
  includeNotRequired: boolean;
  // the closed admissions listed are the ones closed within this many days
  // (all of them when searched by admission number)
  closedDays: number;
}

// how far back the closed admissions can be listed, in days
export const CLOSED_DAYS_OPTIONS = [7, 30, 90, 180, 365];

export const DEFAULT_FILTERS: IInfectionControlListFilters = {
  status: [InfectionControlStatusEnum.PENDING],
  idDepartment: [],
  idSegment: [],
  pendingTypes: [],
  admissionNumbers: [],
  overdueReview: false,
  antimicrobials: [],
  antimicrobialsMatchAll: false,
  awareLevels: [],
  nonConforming: false,
  activeCourse: false,
  includeNotRequired: false,
  closedDays: 30,
};

/** Whether the statuses list the closed admissions: none chosen lists every
 * status */
export const listsClosed = (status: number[] | undefined) =>
  !status?.length || status.includes(InfectionControlStatusEnum.CLOSED);

/** Whether the filters ask only for closed admissions, which have nothing
 * running, no open reason and no evaluation in force: the antimicrobial and
 * follow-up filters find none of them */
export const isClosedOnly = (status: number[] | undefined) =>
  status?.length === 1 && status[0] === InfectionControlStatusEnum.CLOSED;

/** The worklist filters as the backend takes them, but the status; the
 * criteria that ask for nothing are left out, and each sends only the list of
 * its type. With only the closed ones the filters they never match are
 * disabled, and left out too */
export const filtersToRequest = (filters: IInfectionControlListFilters) => {
  const closedOnly = isClosedOnly(filters.status);

  return {
    ...filters,
    awareLevels: closedOnly ? [] : filters.awareLevels,
    pendingTypes: closedOnly ? [] : filters.pendingTypes,
    nonConforming: closedOnly ? false : filters.nonConforming,
    activeCourse: closedOnly ? false : filters.activeCourse,
    antimicrobials: (closedOnly ? [] : filters.antimicrobials)
      .filter((criterion) => !isEmptyCriterion(criterion))
      .map(({ type, drugs, substances, treatmentDays }) => ({
        idDrug: type === "drug" ? drugs.map((drug) => drug.value) : [],
        idSubstance:
          type === "substance"
            ? substances.map((substance) => substance.value)
            : [],
        treatmentDayFrom: treatmentDays?.from ?? null,
        treatmentDayTo: treatmentDays?.to ?? null,
      })),
  };
};

/**
 * The worklist filters, but the status, and its order as a query string: the
 * patient page opens in a new tab, without the worklist state, and takes them
 * from its URL to go to the next pending patient of the same worklist. Empty
 * with no filter and the default order
 */
export const filtersToSearch = (
  filters: IInfectionControlListFilters,
  sort: IWorklistSort = DEFAULT_SORT,
) => {
  const params = new URLSearchParams();
  const request = filtersToRequest(filters);
  (
    [
      "idSegment",
      "idDepartment",
      "pendingTypes",
      "admissionNumbers",
      "awareLevels",
    ] as const
  ).forEach((key) => {
    if (request[key].length) params.set(key, request[key].join(","));
  });
  if (request.antimicrobials.length) {
    params.set("antimicrobials", JSON.stringify(request.antimicrobials));
    if (filters.antimicrobialsMatchAll)
      params.set("antimicrobialsMatchAll", "1");
  }
  if (filters.overdueReview) params.set("overdueReview", "1");
  if (filters.nonConforming) params.set("nonConforming", "1");
  if (request.activeCourse) params.set("activeCourse", "1");
  if (filters.includeNotRequired) params.set("includeNotRequired", "1");
  if (!isSameSort(sort, DEFAULT_SORT)) params.set("order", sortToParam(sort));

  return params.toString();
};

/** The worklist order of a filtersToSearch query string, the default without
 * one */
export const sortFromSearch = (params: URLSearchParams): IWorklistSort =>
  params.has("order")
    ? sortFromParam(params.get("order"))
    : // a link from before the order had several keys
      params.has("orderBy") || params.has("orderDirection")
      ? toWorklistSort([
          {
            by: params.get("orderBy") ?? "status",
            direction: params.get("orderDirection"),
          },
        ])
      : DEFAULT_SORT;

/**
 * The antimicrobial criteria of a filtersToSearch query string, without the
 * names; anything else than ids and days is dropped
 */
const criteriaFromSearch = (search: string | null) => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(search ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const ids = (list: unknown) =>
    (Array.isArray(list) ? list : [])
      .filter((value) => Number.isInteger(value) && value > 0)
      .map((value: number) => ({ value, label: String(value) }));
  const day = (value: unknown) =>
    Number.isInteger(value) && (value as number) > 0 ? (value as number) : null;

  return parsed
    .slice(0, MAX_CRITERIA)
    .map((item: any): IAntimicrobialCriterion => {
      const from = day(item?.treatmentDayFrom);
      const to = day(item?.treatmentDayTo);
      const drugs = ids(item?.idDrug);
      const substances = ids(item?.idSubstance);
      return {
        type: !drugs.length && substances.length ? "substance" : "drug",
        drugs,
        substances,
        treatmentDays: from || to ? { from, to } : null,
      };
    })
    .filter((criterion) => !isEmptyCriterion(criterion));
};

/**
 * The worklist filters of a filtersToSearch query string. The antimicrobials
 * and substances come without their names: the patient page only searches
 * with them
 */
export const filtersFromSearch = (
  params: URLSearchParams,
): IInfectionControlListFilters => {
  const numbers = (key: string) =>
    (params.get(key) ?? "")
      .split(",")
      .filter((value) => /^\d+$/.test(value))
      .map(Number);

  return {
    ...DEFAULT_FILTERS,
    idDepartment: numbers("idDepartment"),
    idSegment: numbers("idSegment"),
    pendingTypes: numbers("pendingTypes"),
    admissionNumbers: numbers("admissionNumbers"),
    overdueReview: params.get("overdueReview") === "1",
    antimicrobials: criteriaFromSearch(params.get("antimicrobials")),
    antimicrobialsMatchAll: params.get("antimicrobialsMatchAll") === "1",
    awareLevels: numbers("awareLevels"),
    nonConforming: params.get("nonConforming") === "1",
    activeCourse: params.get("activeCourse") === "1",
    includeNotRequired: params.get("includeNotRequired") === "1",
  };
};

type Status = "idle" | "loading" | "succeeded" | "failed";

interface IInfectionControlListSlice {
  status: Status;
  list: IFollowedAdmission[];
  // every admission matching the filters: more than the list holds when the
  // limit cut it. The backend counts up to a limit of its own
  count: number;
  // more match than the backend counted
  countLimited: boolean;
  // the backend's error code when the list failed
  errorCode: string | null;
  filters: IInfectionControlListFilters;
  // how the backend orders the list, kept in this browser (worklistPreferences)
  sort: IWorklistSort;
  // the latest load: switching filters quickly drops the responses to the
  // earlier ones
  requestId: string | null;
  // the session (user and schema) the list was loaded in: the token is shared
  // by every tab, so a login or a schema switch in another one must not
  // refresh this list with another schema's admissions
  session: string | null;
  // the status refresh in flight, the only one whose answer is applied
  refreshRequestId: string | null;
  // when the latest status refresh started (ms), to space them out
  refreshStartedAt: number;
}

const initialState: IInfectionControlListSlice = {
  status: "idle",
  list: [],
  count: 0,
  countLimited: false,
  errorCode: null,
  filters: DEFAULT_FILTERS,
  sort: loadSort(),
  requestId: null,
  session: null,
  refreshRequestId: null,
  refreshStartedAt: 0,
};

export const fetchFollowedAdmissions = createAsyncThunk(
  "infectionControlList/fetchFollowedAdmissions",
  async (
    params: { filters: IInfectionControlListFilters; sort: IWorklistSort },
    thunkAPI,
  ) => {
    const { filters, sort } = params;
    const session = getStoredSession();
    try {
      const response = await api.infectionControl.listAdmissions({
        ...filtersToRequest(filters),
        status: filters.status.length ? filters.status : ALL_STATUSES,
        // ordered before the limit cuts the list
        order: sort,
        limit: LIST_LIMIT,
        offset: 0,
      });
      const data: {
        count: number;
        countLimited: boolean;
        admissions: IFollowedAdmission[];
      } = response.data.data;

      // names come from the hospital name service; PatientNameCache shows them
      // once they arrive, so the list does not wait for them
      const { config } = (thunkAPI.getState() as any).app;
      // the JSDoc of getPatients leaves out the name service settings
      (hospital.getPatients as any)({
        listToRequest: data.admissions
          .filter((a) => a.idPatient)
          .map((a) => ({ idPatient: a.idPatient, birthdate: a.birthdate })),
        nameUrl: config.nameUrl,
        proxy: config.proxy,
        nameHeaders: config.nameHeaders,
      }).catch(() => {});

      return { ...data, session };
    } catch (err) {
      return thunkAPI.rejectWithValue((err as AxiosError).response?.data);
    }
  },
);

// what a review, a manual follow or the rule changes on a worklist row
export type IFollowedAdmissionStatus = Pick<
  IFollowedAdmission,
  | "admissionNumber"
  | "status"
  | "statusDate"
  | "nextReviewDate"
  | "earliestValidUntil"
  | "pendings"
  | "awareScore"
  | "awareScoreLevel"
>;

/**
 * Refreshes the status of the admissions the worklist shows, with one small
 * request and no filter: the patient page opens in a new tab, so a patient
 * reviewed there would still show as pending. The rows keep their place (one
 * reviewed stays listed, now revised, until the list loads again; a
 * discharged one closed). Skipped while the list loads or failed, while a
 * refresh is in flight, within REFRESH_INTERVAL_MS of the last one, and when
 * the stored session is no longer the one the list was loaded in; a failure
 * leaves the list as it is
 */
export const refreshFollowedAdmissionsStatus = createAsyncThunk<
  {
    requestId: string | null;
    session: string | null;
    admissions: IFollowedAdmissionStatus[];
  },
  void,
  { pendingMeta: { startedAt: number } }
>(
  "infectionControlList/refreshFollowedAdmissionsStatus",
  async (_: void, thunkAPI) => {
    const { list, requestId } = (thunkAPI.getState() as any)
      .infectionControlList as IInfectionControlListSlice;
    // the session the request goes with
    const session = getStoredSession();
    try {
      const response = await api.infectionControl.listAdmissionsStatus(
        list.map((admission) => admission.admissionNumber),
      );

      return {
        // the load the refreshed list came from
        requestId,
        session,
        admissions: response.data.data as IFollowedAdmissionStatus[],
      };
    } catch (err) {
      return thunkAPI.rejectWithValue((err as AxiosError).response?.data);
    }
  },
  {
    condition: (_, { getState }) => {
      const { status, list, session, refreshRequestId, refreshStartedAt } = (
        getState() as any
      ).infectionControlList as IInfectionControlListSlice;
      return (
        status === "succeeded" &&
        list.length > 0 &&
        !refreshRequestId &&
        Date.now() - refreshStartedAt >= REFRESH_INTERVAL_MS &&
        getStoredSession() === session
      );
    },
    getPendingMeta: () => ({ startedAt: Date.now() }),
  },
);

/**
 * The pending admission after `admissionNumber` in the worklist order (the
 * ones pending longest first, or the highest global score first), within the
 * worklist filters; null when it is
 * the only one. One that left the pending ones (just reviewed) is followed by
 * the first, and the last by the first, back to the ones skipped earlier.
 * Leaves the worklist state alone: the patient page asks for it
 */
export const fetchNextPending = createAsyncThunk(
  "infectionControlList/fetchNextPending",
  async (
    params: {
      admissionNumber: number;
      filters: IInfectionControlListFilters;
      sort: IWorklistSort;
    },
    thunkAPI,
  ) => {
    try {
      const response = await api.infectionControl.listAdmissions({
        ...filtersToRequest(params.filters),
        status: [InfectionControlStatusEnum.PENDING],
        order: params.sort,
        limit: LIST_LIMIT,
        offset: 0,
      });
      const admissions: number[] = (
        response.data.data.admissions as IFollowedAdmission[]
      ).map((admission) => admission.admissionNumber);

      const index = admissions.indexOf(params.admissionNumber);
      const next = admissions[(index + 1) % admissions.length];

      return next !== undefined && next !== params.admissionNumber
        ? next
        : null;
    } catch (err) {
      return thunkAPI.rejectWithValue((err as AxiosError).response?.data);
    }
  },
);

/** Antimicrobials by name, for the worklist filter; kept by the caller */
export const searchAntimicrobials = createAsyncThunk(
  "infectionControlList/searchAntimicrobials",
  async (params: { term: string }, thunkAPI) => {
    try {
      const response = await api.infectionControl.searchAntimicrobials(
        params.term,
      );

      return response.data.data as IAntimicrobialOption[];
    } catch (err) {
      return thunkAPI.rejectWithValue((err as AxiosError).response?.data);
    }
  },
);

// a substance or a drug of the review exceptions, with its name
export interface IReviewExceptionItem {
  id: string;
  name: string | null;
}

// the antimicrobials whose courses need no review: substances (each covers
// every drug of it) and drugs (each covers only itself)
export interface IReviewExceptions {
  substances: IReviewExceptionItem[];
  drugs: IReviewExceptionItem[];
}

// one saved version of the list: when and by whom (NoHarm for the NoHarm
// team) it was saved
export interface IReviewExceptionsVersion extends IReviewExceptions {
  updatedAt: string | null;
  updatedBy: string | null;
}

// the list in force and the version it replaced (null without one)
export interface IReviewExceptionsSaved extends IReviewExceptionsVersion {
  previous: IReviewExceptionsVersion | null;
}

/** The schema's review exceptions; kept by the caller */
export const fetchReviewExceptions = createAsyncThunk(
  "infectionControlList/fetchReviewExceptions",
  async (_: void, thunkAPI) => {
    try {
      const response = await api.infectionControl.getReviewExceptions();

      return response.data.data as IReviewExceptionsSaved;
    } catch (err) {
      return thunkAPI.rejectWithValue((err as AxiosError).response?.data);
    }
  },
);

/** Substances of antimicrobials and antimicrobial drugs without a
 * substance, by name, for the review exceptions; kept by the caller */
export const searchReviewExceptionOptions = createAsyncThunk(
  "infectionControlList/searchReviewExceptionOptions",
  async (params: { term: string }, thunkAPI) => {
    try {
      const response = await api.infectionControl.searchReviewExceptionOptions(
        params.term,
      );

      return response.data.data as IReviewExceptions;
    } catch (err) {
      return thunkAPI.rejectWithValue((err as AxiosError).response?.data);
    }
  },
);

/** Replaces the schema's review exceptions (WRITE_INFECTION_CONTROL) */
export const saveReviewExceptions = createAsyncThunk(
  "infectionControlList/saveReviewExceptions",
  // ids as the backend sends them: strings, since a substance's sctid can be
  // longer than a number holds exactly
  async (params: { substances: string[]; drugs: string[] }, thunkAPI) => {
    try {
      const response = await api.infectionControl.saveReviewExceptions(params);

      return response.data.data as IReviewExceptionsSaved;
    } catch (err) {
      return thunkAPI.rejectWithValue((err as AxiosError).response?.data);
    }
  },
);

// an exam of the timeline, by its reference (tpexame_ref); available when
// the schema maps an active exam to it
export interface ITimelineExam {
  examRef: string;
  name: string;
  available: boolean;
}

// one saved version of the timeline exams
export interface ITimelineExamsVersion {
  exams: ITimelineExam[];
  // following the NoHarm default (its exams then), changes to it included
  default: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

// the exams the timeline opens with (the default ones while the schema never
// chose them), the version they replaced, and what can be chosen
export interface ITimelineExamsSaved extends ITimelineExamsVersion {
  previous: ITimelineExamsVersion | null;
  defaultExams: ITimelineExam[];
  options: { examRef: string; name: string }[];
}

/** The exams the antimicrobial timeline opens with; kept by the caller */
export const fetchTimelineExams = createAsyncThunk(
  "infectionControlList/fetchTimelineExams",
  async (_: void, thunkAPI) => {
    try {
      const response = await api.infectionControl.getTimelineExams();

      return response.data.data as ITimelineExamsSaved;
    } catch (err) {
      return thunkAPI.rejectWithValue((err as AxiosError).response?.data);
    }
  },
);

/**
 * Replaces the exams the timeline opens with, or goes back to following the
 * default (`default`: no copy of it is saved) (WRITE_INFECTION_CONTROL)
 */
export const saveTimelineExams = createAsyncThunk(
  "infectionControlList/saveTimelineExams",
  async (params: { exams: string[] } | { default: true }, thunkAPI) => {
    try {
      const response = await api.infectionControl.saveTimelineExams(params);

      return response.data.data as ITimelineExamsSaved;
    } catch (err) {
      return thunkAPI.rejectWithValue((err as AxiosError).response?.data);
    }
  },
);

// one saved version of the defaults
export interface ITriggerDefaultsVersion extends ITriggerDefaults {
  updatedAt: string | null;
  updatedBy: string | null;
}

// the defaults as saved, with the version they replaced
export interface ITriggerDefaultsSaved extends ITriggerDefaultsVersion {
  previous: ITriggerDefaultsVersion | null;
}

export const fetchTriggerDefaults = createAsyncThunk(
  "infectionControlList/fetchTriggerDefaults",
  async (_: void, thunkAPI) => {
    try {
      const response = await api.infectionControl.getTriggerDefaults();

      return response.data.data as ITriggerDefaultsSaved;
    } catch (err) {
      return thunkAPI.rejectWithValue((err as AxiosError).response?.data);
    }
  },
);

/** Replaces the defaults of the fixed triggers (WRITE_INFECTION_CONTROL) */
export const saveTriggerDefaults = createAsyncThunk(
  "infectionControlList/saveTriggerDefaults",
  async (params: ITriggerDefaults, thunkAPI) => {
    try {
      const response = await api.infectionControl.saveTriggerDefaults(params);

      return response.data.data as ITriggerDefaultsSaved;
    } catch (err) {
      return thunkAPI.rejectWithValue((err as AxiosError).response?.data);
    }
  },
);

export type BackfillType = "admissions" | "summary";

export interface IBackfillResult {
  processed: number;
  // admissions followed (admissions) or summaries filled (summary)
  updated: number;
}

/**
 * Follows the admissions already on antimicrobials (admissions) or fills the
 * summary of the followed ones without it (summary), batch after batch until
 * the backend has no next one. A failure stops it, rejecting with what was
 * done so far
 */
export const runBackfill = createAsyncThunk(
  "infectionControlList/runBackfill",
  async (params: { type: BackfillType }, thunkAPI) => {
    const result: IBackfillResult = { processed: 0, updated: 0 };
    let after: number | null = 0;

    try {
      while (after !== null) {
        const response =
          params.type === "admissions"
            ? await api.infectionControl.backfill({ after })
            : await api.infectionControl.backfillSummary({ after });
        const data: {
          processed: number;
          created?: number;
          filled?: number;
          next: number | null;
        } = response.data.data;

        result.processed += data.processed;
        result.updated += data.created ?? data.filled ?? 0;
        after = data.next;
      }

      return result;
    } catch (err) {
      return thunkAPI.rejectWithValue({
        ...((err as AxiosError).response?.data as object),
        ...result,
      });
    }
  },
);

const infectionControlListSlice = createSlice({
  name: "infectionControlList",
  initialState,
  reducers: {
    setFilters(state, action: PayloadAction<IInfectionControlListFilters>) {
      state.filters = action.payload;
    },
    setSort(state, action: PayloadAction<IWorklistSort>) {
      state.sort = action.payload;
    },
  },
  extraReducers(builder) {
    builder
      .addCase(fetchFollowedAdmissions.pending, (state, action) => {
        state.status = "loading";
        state.requestId = action.meta.requestId;
        state.errorCode = null;
      })
      .addCase(fetchFollowedAdmissions.fulfilled, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.status = "succeeded";
        state.list = action.payload.admissions;
        state.count = action.payload.count;
        state.countLimited = action.payload.countLimited ?? false;
        state.session = action.payload.session;
      })
      .addCase(fetchFollowedAdmissions.rejected, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.status = "failed";
        state.list = [];
        state.count = 0;
        state.countLimited = false;
        state.errorCode = (action.payload as any)?.code ?? null;
      })
      .addCase(refreshFollowedAdmissionsStatus.pending, (state, action) => {
        state.refreshRequestId = action.meta.requestId;
        state.refreshStartedAt = action.meta.startedAt;
      })
      .addCase(refreshFollowedAdmissionsStatus.rejected, (state, action) => {
        if (state.refreshRequestId === action.meta.requestId)
          state.refreshRequestId = null;
      })
      .addCase(refreshFollowedAdmissionsStatus.fulfilled, (state, action) => {
        if (state.refreshRequestId !== action.meta.requestId) return;
        state.refreshRequestId = null;
        // a load that started meanwhile brings its own status, and another
        // session's answer is about another schema's admissions
        if (
          state.status !== "succeeded" ||
          state.requestId !== action.payload.requestId ||
          state.session !== action.payload.session ||
          !action.payload.admissions?.length
        )
          return;
        const byAdmission = new Map(
          action.payload.admissions.map((row) => [row.admissionNumber, row]),
        );
        state.list = state.list.map((admission) => {
          const row = byAdmission.get(admission.admissionNumber);
          return row ? { ...admission, ...row } : admission;
        });
      });
  },
});

export const { setFilters, setSort } = infectionControlListSlice.actions;

export const infectionControlListReducer = infectionControlListSlice.reducer;
