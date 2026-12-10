import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import type { AxiosError } from "axios";

import api from "services/api";
import regulationApi from "services/regulation/api.ts";

type ListStatus = "idle" | "loading" | "succeeded" | "failed";

// a list loaded by one of the thunks below: the backend's `data` and the
// request status (`error` is the rejected action's message)
interface IListState<T> {
  list: T[];
  status: ListStatus;
  error: string | null | undefined;
}

// what the backend answers for every list: the items in `data`
interface IListResponse<T> {
  data: T[];
}

// what a thunk of this slice resolves to once dispatched: the backend's
// `data` list, or `error` when it was rejected
export interface IListThunkResult<T> {
  error?: unknown;
  payload: { data: T[] };
}

// the item shapes are typed where a TypeScript reader uses them; the others
// keep the backend's fields open
type ListItem = Record<string, unknown>;

// a patient found by name (GET /names/search/:term)
export interface IPatientName {
  idPatient: number;
  name: string;
  birthdate?: string | null;
  number?: string | null;
}

// a substance found by name (GET /substance/find)
export interface ISubstance {
  sctid: string;
  name: string;
}

// a substance class found by name (GET /substance/class/find)
export interface ISubstanceClass {
  id: string;
  name: string;
  parent?: string | null;
}

// a tag of the list (GET /tag/list)
export interface ITag {
  name: string;
}

export interface ISegmentDepartment {
  idSegment: number;
  idDepartment: number;
  label: string;
}

export interface IProtocol {
  id: number;
  name: string;
}

export interface IRegulationType {
  id: number;
  name: string;
  type: number;
}

interface ITermParams {
  term: string;
}

interface IListsState {
  status: ListStatus;
  error: string | null;
  substanceClasses: IListState<ListItem>;
  searchPrescriptions: IListState<ListItem>;
  searchAggPrescriptions: IListState<ListItem>;
  searchDrugs: IListState<ListItem>;
  getMemory: IListState<ListItem>;
  searchSubstances: IListState<ISubstance>;
  searchSubstanceClasses: IListState<ISubstanceClass>;
  searchNames: IListState<IPatientName>;
  getSubstances: IListState<ListItem>;
  searchUsers: IListState<ListItem>;
  getPrescriptionMissingDrugs: IListState<ListItem>;
  getSegmentDepartments: IListState<ISegmentDepartment>;
  getTags: IListState<ITag>;
  getIcds: IListState<ListItem>;
  getProtocols: IListState<IProtocol>;
  getContactList: IListState<ListItem>;
  regulation: {
    types: IListState<IRegulationType>;
  };
}

interface IThunkConfig {
  state: {
    lists: IListsState;
    auth: { identify: { access_token?: string } };
  };
  rejectValue: unknown;
}

const rejectData = (err: unknown) => (err as AxiosError).response?.data;

const initialState: IListsState = {
  status: "idle",
  error: null,

  substanceClasses: {
    list: [],
    status: "idle",
    error: null,
  },
  searchPrescriptions: {
    list: [],
    status: "idle",
    error: null,
  },
  searchAggPrescriptions: {
    list: [],
    status: "idle",
    error: null,
  },
  searchDrugs: {
    list: [],
    status: "idle",
    error: null,
  },
  getMemory: {
    list: [],
    status: "idle",
    error: null,
  },
  searchSubstances: {
    list: [],
    status: "idle",
    error: null,
  },
  searchSubstanceClasses: {
    list: [],
    status: "idle",
    error: null,
  },
  searchNames: {
    list: [],
    status: "idle",
    error: null,
  },
  getSubstances: {
    list: [],
    status: "idle",
    error: null,
  },
  searchUsers: {
    list: [],
    status: "idle",
    error: null,
  },
  getPrescriptionMissingDrugs: {
    list: [],
    status: "idle",
    error: null,
  },
  getSegmentDepartments: {
    list: [],
    status: "idle",
    error: null,
  },
  getTags: {
    list: [],
    status: "idle",
    error: null,
  },
  getIcds: {
    list: [],
    status: "idle",
    error: null,
  },
  getProtocols: {
    list: [],
    status: "idle",
    error: null,
  },
  getContactList: {
    list: [],
    status: "idle",
    error: null,
  },
  regulation: {
    types: {
      list: [],
      status: "idle",
      error: null,
    },
  },
};

export const getTags = createAsyncThunk<
  IListResponse<ITag>,
  { tagType?: number; active?: boolean },
  IThunkConfig
>("lists/get-tags", async (params, thunkAPI) => {
  try {
    const response = await api.tags.getTags(params);

    return response.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const getIcds = createAsyncThunk<
  IListResponse<ListItem>,
  Record<string, unknown> | void,
  IThunkConfig
>("lists/get-icds", async (params, thunkAPI) => {
  try {
    const response = await api.lists.getIcds(params ?? {});

    return response.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const getContactList = createAsyncThunk<
  IListResponse<ListItem>,
  { role: string },
  IThunkConfig
>("lists/get-contact-list", async (params, thunkAPI) => {
  try {
    const response = await api.userAdmin.getContactList(params);

    return response.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const getProtocols = createAsyncThunk<
  IListResponse<IProtocol>,
  { protocolTypeList?: number[]; active?: boolean },
  IThunkConfig
>("lists/get-protocols", async (params, thunkAPI) => {
  try {
    const response = await api.protocols.getProtocols(params);

    return response.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const searchPrescriptions = createAsyncThunk<
  IListResponse<ListItem>,
  ITermParams,
  IThunkConfig
>("lists/search-prescriptions", async (params, thunkAPI) => {
  const { access_token } = thunkAPI.getState().auth.identify;

  try {
    const response = await api.searchPrescriptions(access_token, params.term);

    return response.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const searchAggPrescriptions = createAsyncThunk<
  IListResponse<ListItem>,
  ITermParams,
  IThunkConfig
>("lists/search-agg-prescriptions", async (params, thunkAPI) => {
  const { access_token } = thunkAPI.getState().auth.identify;

  try {
    const response = await api.searchPrescriptions(access_token, params.term);

    return response.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const getSegmentDepartments = createAsyncThunk<
  IListResponse<ISegmentDepartment>,
  Record<string, unknown> | void,
  IThunkConfig
>("lists/segment-departments", async (params, thunkAPI) => {
  try {
    const response = await api.segments.getDepartments(params ?? {});

    return response.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const fetchSubstanceClasses = createAsyncThunk<
  IListResponse<ListItem>,
  void,
  IThunkConfig
>("lists/substance-classes", async (_params, thunkAPI) => {
  const { access_token } = thunkAPI.getState().auth.identify;

  try {
    const response = await api.getSubstanceClasses(access_token, {});

    return response.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const searchSubstances = createAsyncThunk<
  IListResponse<ISubstance>,
  ITermParams,
  IThunkConfig
>("lists/search-substances", async (params, thunkAPI) => {
  try {
    const response = await api.substance.findSubstances(params.term);

    return response.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const searchSubstanceClasses = createAsyncThunk<
  IListResponse<ISubstanceClass>,
  ITermParams,
  IThunkConfig
>("lists/search-substances-classes", async (params, thunkAPI) => {
  try {
    const response = await api.substance.findSubstanceClasses(params.term);

    return response.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const getSubstances = createAsyncThunk<
  IListResponse<ListItem>,
  { useCache?: boolean; [key: string]: unknown } | void,
  IThunkConfig
>("lists/get-substances", async (params, thunkAPI) => {
  try {
    if (params?.useCache) {
      const { list } = thunkAPI.getState().lists.getSubstances;

      if (list && list.length > 0) {
        return { data: list };
      }
    }

    const response = await api.getSubstances(null, params ?? {});

    return response.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const searchUsers = createAsyncThunk<
  IListResponse<ListItem>,
  ITermParams,
  IThunkConfig
>("lists/search-users", async (params, thunkAPI) => {
  try {
    const response = await api.searchUsers(null, params.term);

    return response.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const searchDrugs = createAsyncThunk<
  IListResponse<ListItem>,
  { idSegment?: number | string | null; [key: string]: unknown },
  IThunkConfig
>("lists/search-drugs", async (params, thunkAPI) => {
  const { access_token } = thunkAPI.getState().auth.identify;

  try {
    const response = await api.getDrugsBySegment(
      access_token,
      params.idSegment,
      params,
    );

    return response.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const getMemory = createAsyncThunk<
  IListResponse<ListItem>,
  { type: string },
  IThunkConfig
>("lists/get-memory", async (params, thunkAPI) => {
  try {
    const response = await api.getMemory(null, params.type);

    return response.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const getPrescriptionMissingDrugs = createAsyncThunk<
  IListResponse<ListItem>,
  { idPrescription: number | string },
  IThunkConfig
>("lists/get-presc-missing-drugs", async (params, thunkAPI) => {
  try {
    const response = await api.getPrescriptionMissingDrugs(
      null,
      params.idPrescription,
    );

    return response.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const getRegulationTypes = createAsyncThunk<
  IListResponse<IRegulationType>,
  Record<string, unknown> | void,
  IThunkConfig
>("lists/get-regulation-types", async (params, thunkAPI) => {
  try {
    const response = await regulationApi.fetchTypes(params);

    return response.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const searchNames = createAsyncThunk<
  IListResponse<IPatientName>,
  ITermParams,
  IThunkConfig
>("lists/search-names", async (params, thunkAPI) => {
  try {
    const response = await api.searchNames(params.term);

    return response.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

const listsSlice = createSlice({
  name: "lists",
  initialState,
  reducers: {
    reset() {
      return initialState;
    },
  },
  extraReducers(builder) {
    builder
      .addCase(fetchSubstanceClasses.pending, (state) => {
        state.substanceClasses.status = "loading";
      })
      .addCase(fetchSubstanceClasses.fulfilled, (state, action) => {
        state.substanceClasses.status = "succeeded";
        state.substanceClasses.list = action.payload.data;
      })
      .addCase(fetchSubstanceClasses.rejected, (state, action) => {
        state.substanceClasses.status = "failed";
        state.substanceClasses.error = action.error.message;
      })
      .addCase(getTags.pending, (state) => {
        state.getTags.status = "loading";
      })
      .addCase(getTags.fulfilled, (state, action) => {
        state.getTags.status = "succeeded";
        state.getTags.list = action.payload.data;
      })
      .addCase(getTags.rejected, (state, action) => {
        state.getTags.status = "failed";
        state.getTags.error = action.error.message;
      })
      .addCase(getIcds.pending, (state) => {
        state.getIcds.status = "loading";
      })
      .addCase(getIcds.fulfilled, (state, action) => {
        state.getIcds.status = "succeeded";
        state.getIcds.list = action.payload.data;
      })
      .addCase(getIcds.rejected, (state, action) => {
        state.getIcds.status = "failed";
        state.getIcds.error = action.error.message;
      })
      .addCase(getProtocols.pending, (state) => {
        state.getProtocols.status = "loading";
      })
      .addCase(getProtocols.fulfilled, (state, action) => {
        state.getProtocols.status = "succeeded";
        state.getProtocols.list = action.payload.data;
      })
      .addCase(getProtocols.rejected, (state, action) => {
        state.getProtocols.status = "failed";
        state.getProtocols.error = action.error.message;
      })
      .addCase(searchPrescriptions.pending, (state) => {
        state.searchPrescriptions.status = "loading";
      })
      .addCase(searchPrescriptions.fulfilled, (state, action) => {
        state.searchPrescriptions.status = "succeeded";
        state.searchPrescriptions.list = action.payload.data;
      })
      .addCase(searchPrescriptions.rejected, (state, action) => {
        state.searchPrescriptions.status = "failed";
        state.searchPrescriptions.error = action.error.message;
      })
      .addCase(searchAggPrescriptions.pending, (state) => {
        state.searchAggPrescriptions.status = "loading";
      })
      .addCase(searchAggPrescriptions.fulfilled, (state, action) => {
        state.searchAggPrescriptions.status = "succeeded";
        state.searchAggPrescriptions.list = action.payload.data;
      })
      .addCase(searchAggPrescriptions.rejected, (state, action) => {
        state.searchAggPrescriptions.status = "failed";
        state.searchAggPrescriptions.error = action.error.message;
      })
      .addCase(searchDrugs.pending, (state) => {
        state.searchDrugs.status = "loading";
      })
      .addCase(searchDrugs.fulfilled, (state, action) => {
        state.searchDrugs.status = "succeeded";
        state.searchDrugs.list = action.payload.data;
      })
      .addCase(searchDrugs.rejected, (state, action) => {
        state.searchDrugs.status = "failed";
        state.searchDrugs.error = action.error.message;
      })
      .addCase(getMemory.pending, (state) => {
        state.getMemory.status = "loading";
      })
      .addCase(getMemory.fulfilled, (state, action) => {
        state.getMemory.status = "succeeded";
        state.getMemory.list = action.payload.data;
      })
      .addCase(getMemory.rejected, (state, action) => {
        state.getMemory.status = "failed";
        state.getMemory.error = action.error.message;
      })
      .addCase(searchSubstances.pending, (state) => {
        state.searchSubstances.status = "loading";
      })
      .addCase(searchSubstances.fulfilled, (state, action) => {
        state.searchSubstances.status = "succeeded";
        state.searchSubstances.list = action.payload.data;
      })
      .addCase(searchSubstances.rejected, (state, action) => {
        state.searchSubstances.status = "failed";
        state.searchSubstances.error = action.error.message;
      })
      .addCase(searchSubstanceClasses.pending, (state) => {
        state.searchSubstanceClasses.status = "loading";
      })
      .addCase(searchSubstanceClasses.fulfilled, (state, action) => {
        state.searchSubstanceClasses.status = "succeeded";
        state.searchSubstanceClasses.list = action.payload.data;
      })
      .addCase(searchSubstanceClasses.rejected, (state, action) => {
        state.searchSubstanceClasses.status = "failed";
        state.searchSubstanceClasses.error = action.error.message;
      })
      .addCase(getSubstances.pending, (state) => {
        state.getSubstances.status = "loading";
      })
      .addCase(getSubstances.fulfilled, (state, action) => {
        state.getSubstances.status = "succeeded";
        state.getSubstances.list = action.payload.data;
      })
      .addCase(getSubstances.rejected, (state, action) => {
        state.getSubstances.status = "failed";
        state.getSubstances.error = action.error.message;
      })
      .addCase(searchUsers.pending, (state) => {
        state.searchUsers.status = "loading";
      })
      .addCase(searchUsers.fulfilled, (state, action) => {
        state.searchUsers.status = "succeeded";
        state.searchUsers.list = action.payload.data;
      })
      .addCase(searchUsers.rejected, (state, action) => {
        state.searchUsers.status = "failed";
        state.searchUsers.error = action.error.message;
      })
      .addCase(getPrescriptionMissingDrugs.pending, (state) => {
        state.getPrescriptionMissingDrugs.status = "loading";
      })
      .addCase(getPrescriptionMissingDrugs.fulfilled, (state, action) => {
        state.getPrescriptionMissingDrugs.status = "succeeded";
        state.getPrescriptionMissingDrugs.list = action.payload.data;
      })
      .addCase(getPrescriptionMissingDrugs.rejected, (state, action) => {
        state.getPrescriptionMissingDrugs.status = "failed";
        state.getPrescriptionMissingDrugs.error = action.error.message;
      })
      .addCase(getSegmentDepartments.pending, (state) => {
        state.getSegmentDepartments.status = "loading";
      })
      .addCase(getSegmentDepartments.fulfilled, (state, action) => {
        state.getSegmentDepartments.status = "succeeded";
        state.getSegmentDepartments.list = action.payload.data;
      })
      .addCase(getSegmentDepartments.rejected, (state, action) => {
        state.getSegmentDepartments.status = "failed";
        state.getSegmentDepartments.error = action.error.message;
      })
      .addCase(getRegulationTypes.pending, (state) => {
        state.regulation.types.status = "loading";
      })
      .addCase(getRegulationTypes.fulfilled, (state, action) => {
        state.regulation.types.status = "succeeded";
        state.regulation.types.list = action.payload.data;
      })
      .addCase(getRegulationTypes.rejected, (state, action) => {
        state.regulation.types.status = "failed";
        state.regulation.types.error = action.error.message;
      })
      .addCase(getContactList.pending, (state) => {
        state.getContactList.status = "loading";
      })
      .addCase(getContactList.fulfilled, (state, action) => {
        state.getContactList.status = "succeeded";
        state.getContactList.list = action.payload.data;
      })
      .addCase(getContactList.rejected, (state, action) => {
        state.getContactList.status = "failed";
        state.getContactList.error = action.error.message;
      })
      .addCase(searchNames.pending, (state) => {
        state.searchNames.status = "loading";
      })
      .addCase(searchNames.fulfilled, (state, action) => {
        state.searchNames.status = "succeeded";
        state.searchNames.list = action.payload.data;
      })
      .addCase(searchNames.rejected, (state, action) => {
        state.searchNames.status = "failed";
        state.searchNames.error = action.error.message;
      });
  },
});

export const { reset } = listsSlice.actions;

export default listsSlice.reducer;
