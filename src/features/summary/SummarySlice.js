import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "services/api";
import hospital from "services/hospital";
import * as patientCache from "utils/patientCache";

const initialState = {
  data: {},
  blocks: {
    patient: {
      text: null,
      original: null,
      ai: false,
      like: "idle",
    },
    admission: {
      text: null,
      original: null,
      ai: false,
      like: "idle",
    },
    reason: {
      text: null,
      original: null,
      ai: true,
      aiStatus: "paused",
      like: "idle",
    },
    diagnosis: {
      text: null,
      original: null,
      ai: true,
      aiStatus: "paused",
      like: "idle",
    },
    allergies: {
      text: null,
      original: null,
      ai: false,
      like: "idle",
    },
    previousDrugs: {
      text: null,
      original: null,
      ai: true,
      aiStatus: "paused",
      like: "idle",
    },
    clinicalSummary: {
      text: null,
      original: null,
      ai: true,
      aiStatus: "paused",
      like: "idle",
    },
    labExams: {
      text: null,
      original: null,
      ai: false,
      like: "idle",
    },
    textExams: {
      text: null,
      original: null,
      ai: true,
      aiStatus: "paused",
      like: "idle",
    },
    procedures: {
      text: null,
      original: null,
      ai: true,
      aiStatus: "paused",
      like: "idle",
    },
    drugsUsed: {
      text: null,
      original: null,
      ai: false,
      like: "idle",
    },
    drugsSuspended: {
      text: null,
      original: null,
      ai: false,
      like: "idle",
    },
    dischargeCondition: {
      text: null,
      original: null,
      ai: true,
      aiStatus: "paused",
      like: "idle",
    },
    dischargeStats: {
      text: null,
      original: null,
      ai: false,
      like: "idle",
    },
    dischargePlan: {
      text: null,
      original: null,
      ai: true,
      aiStatus: "paused",
      like: "idle",
    },
    recipe: {
      text: null,
      original: null,
      ai: false,
      like: "idle",
    },
  },
  status: "idle",
  saveStatus: "pending",
  error: null,
};

export const fetchSummary = createAsyncThunk(
  "summary/fetch",
  async (params, thunkAPI) => {
    const { access_token } = thunkAPI.getState().auth.identify;

    const { data } = await api.summary.getSummary(
      params.admissionNumber,
      params.mock
    );

    const requestConfig = {
      listToRequest: [{ idPatient: data.data.patient.idPatient }],
      nameUrl: thunkAPI.getState().app.config.nameUrl,
      proxy: thunkAPI.getState().app.config.proxy,
      nameHeaders: thunkAPI.getState().app.config.nameHeaders,
    };

    await hospital.getPatients(requestConfig);

    const patient = patientCache.getPatient(data.data.patient.idPatient);
    if (patient) {
      data.data.patient.name = patient.name;
    }

    return data;
  }
);

export const setLike = createAsyncThunk(
  "summary/setLike",
  async (params, thunkAPI) => {
    const { access_token } = thunkAPI.getState().auth.identify;

    const { data } = await api.putMemory(access_token, params);

    return data;
  }
);

export const promptSummaryBlock = createAsyncThunk(
  "summary/prompt",
  async (params, thunkAPI) => {
    try {
      const response = await api.summary.prompt(params);

      return response.data;
    } catch (err) {
      return thunkAPI.rejectWithValue({
        ...err.response.data,
      });
    }
  }
);

export const navigatePatient = createAsyncThunk(
  "summary/navigate",
  async (params, thunkAPI) => {
    try {
      const response = await api.navigation.copyPatient(params);

      return response.data;
    } catch (err) {
      // a network error has no response: reject with the generic error
      return thunkAPI.rejectWithValue({
        ...err.response?.data,
      });
    }
  }
);

export const createNavigationDischargeSummary = createAsyncThunk(
  "summary/navigationDischargeSummary",
  async (params, thunkAPI) => {
    try {
      const response = await api.navigation.createDischargeSummary(params);

      return response.data;
    } catch (err) {
      return thunkAPI.rejectWithValue({
        ...err.response.data,
      });
    }
  }
);

const summarySlice = createSlice({
  name: "summary",
  initialState,
  reducers: {
    setBlock(state, action) {
      state.blocks[action.payload.id].text = action.payload.data;
      if (action.payload.original) {
        state.blocks[action.payload.id].original = action.payload.original;
      }

      state.saveStatus = "pending";
    },
    startBlock(state, action) {
      state.blocks[action.payload.id].aiStatus = "started";
    },
    setSaveStatus(state, action) {
      state.saveStatus = action.payload.saveStatus;
    },
    reset() {
      return initialState;
    },
  },
  extraReducers(builder) {
    builder
      .addCase(fetchSummary.pending, (state, action) => {
        state.status = "loading";
      })
      .addCase(fetchSummary.fulfilled, (state, action) => {
        state.status = "succeeded";
        state.data = action.payload.data;
      })
      .addCase(fetchSummary.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.error.message;
      })
      .addCase(setLike.pending, (state, action) => {
        if (action.meta.arg.status !== "edited") {
          state.blocks[action.meta.arg.block].like = "loading";
        }
      })
      .addCase(setLike.fulfilled, (state, action) => {
        if (action.meta.arg.status !== "edited") {
          state.blocks[action.meta.arg.block].like = action.meta.arg.status;
        }
      });
  },
});

export default summarySlice.reducer;

export const { setBlock, startBlock, reset, setSaveStatus } =
  summarySlice.actions;
