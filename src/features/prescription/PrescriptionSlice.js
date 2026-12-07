import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";

import api from "services/api";
import { isRequestCancelled } from "services/rateLimit";

const initialState = {
  evaluation: {
    status: "idle",
    error: null,
    data: {},
    active: false,
  },
  checkSummary: {
    prescription: null,
  },
  singleClinicalNotes: {
    status: "idle",
    error: null,
    data: {},
    id: null,
  },
  filters: [],
  perspective: "default",
  selectedRows: {
    active: false,
    list: [],
  },
  multipleCheck: {
    status: "idle",
    list: [],
  },
  chooseConciliation: {
    admissionNumber: null,
    status: "idle",
    list: [],
  },
  checkedIndexReport: null,
  carePlan: {
    open: false,
    status: "idle",
  },
};

export const getSingleClinicalNotes = createAsyncThunk(
  "prescription/single-clinical-notes",
  async (params, thunkAPI) => {
    try {
      const response = await api.clinicalNotes.getSingle(params);

      return response.data;
    } catch (err) {
      return thunkAPI.rejectWithValue(err.response.data);
    }
  },
);

export const startEvaluation = createAsyncThunk(
  "prescription/start-evaluation",
  async (params, thunkAPI) => {
    try {
      const response = await api.prescription.startEvaluation(params);

      return response.data;
    } catch (err) {
      return thunkAPI.rejectWithValue(err.response.data);
    }
  },
);

export const fastCheckPrescription = createAsyncThunk(
  "prescription/fast-check",
  async (params, thunkAPI) => {
    try {
      // one request per row of the multiple check: on a 429 it waits and is
      // resent (`rateLimit`: the run's rateLimitSignal and onRateLimitWait)
      const response = await api.prescription.setStatus(
        {
          idPrescription: params.idPrescription,
          status: "s",
          evaluationTime: 0,
          fastCheck: true,
        },
        { waitOnRateLimit: true, ...params.rateLimit },
      );

      return response.data;
    } catch (err) {
      // no err.response means a network error / blocked request (status 0),
      // or a wait on the rate limit that was cancelled
      return thunkAPI.rejectWithValue({
        ...(err.response?.data ?? {
          status: "error",
          message: err.message,
        }),
        httpStatus: err.response?.status ?? 0,
        cancelled: isRequestCancelled(err),
      });
    }
  },
);

export const createConciliation = createAsyncThunk(
  "prescription/create-conciliation",
  async (params, thunkAPI) => {
    try {
      const response = await api.conciliation.createConciliation(params);

      return response.data;
    } catch (err) {
      return thunkAPI.rejectWithValue(err.response.data);
    }
  },
);

export const createCarePlan = createAsyncThunk(
  "prescription/create-care-plan",
  async (params, thunkAPI) => {
    try {
      const response = await api.clinicalNotes.createClinicalNote(params);
      return response.data;
    } catch (err) {
      return thunkAPI.rejectWithValue(err.response.data);
    }
  },
);

export const getConciliationList = createAsyncThunk(
  "prescription/get-conciliation-list",
  async (params, thunkAPI) => {
    try {
      const response = await api.conciliation.getAvailableConciliations(params);

      return response.data;
    } catch (err) {
      return thunkAPI.rejectWithValue(err.response.data);
    }
  },
);

export const copyConciliation = createAsyncThunk(
  "prescription/copy-conciliation",
  async (params, thunkAPI) => {
    try {
      const response = await api.conciliation.copy(params);

      return response.data;
    } catch (err) {
      return thunkAPI.rejectWithValue(err.response.data);
    }
  },
);

const prescriptionSlice = createSlice({
  name: "prescription",
  initialState,
  reducers: {
    reset() {
      return initialState;
    },
    setPrescriptionFilters(state, action) {
      state.filters = action.payload;
    },
    setPrescriptionPerspective(state, action) {
      state.perspective = action.payload;
    },
    setCheckSummary(state, action) {
      state.checkSummary.prescription = action.payload;
    },
    setSelectedRowsActive(state, action) {
      state.selectedRows.active = action.payload;
      if (!action.payload) {
        state.selectedRows.list = [];
      }
    },
    setSelectedRows(state, action) {
      state.selectedRows.list = action.payload;
    },
    toggleSelectedRows(state, action) {
      const index = state.selectedRows.list.indexOf(action.payload);
      if (index !== -1) {
        state.selectedRows.list.splice(index, 1);
      } else {
        state.selectedRows.list.push(action.payload);
      }
    },
    selectSingleClinicalNotes(state, action) {
      state.singleClinicalNotes.id = action.payload;
    },
    setMultipleCheckList(state, action) {
      state.multipleCheck.list = action.payload;
    },
    setChooseConciliationModal(state, action) {
      state.chooseConciliation.admissionNumber = action.payload;
    },
    setCheckedIndexReport(state, action) {
      state.checkedIndexReport = action.payload;
    },
    setCarePlanOpen(state, action) {
      state.carePlan.open = action.payload;
      if (!action.payload) state.carePlan.status = "idle";
    },
  },
  extraReducers(builder) {
    builder
      .addCase(startEvaluation.pending, (state, action) => {
        state.evaluation.status = "loading";
      })
      .addCase(startEvaluation.fulfilled, (state, action) => {
        state.evaluation.status = "succeeded";
        state.evaluation.data = action.payload.data;
      })
      .addCase(startEvaluation.rejected, (state, action) => {
        state.evaluation.status = "failed";
      })
      .addCase(getSingleClinicalNotes.pending, (state, action) => {
        state.singleClinicalNotes.status = "loading";
      })
      .addCase(getSingleClinicalNotes.fulfilled, (state, action) => {
        state.singleClinicalNotes.status = "succeeded";
        state.singleClinicalNotes.data = action.payload.data;
      })
      .addCase(getSingleClinicalNotes.rejected, (state, action) => {
        state.singleClinicalNotes.status = "failed";
      })
      .addCase(getConciliationList.pending, (state, action) => {
        state.chooseConciliation.status = "loading";
      })
      .addCase(getConciliationList.fulfilled, (state, action) => {
        state.chooseConciliation.status = "succeeded";
        state.chooseConciliation.list = action.payload.data;
      })
      .addCase(getConciliationList.rejected, (state, action) => {
        state.chooseConciliation.status = "failed";
      })
      .addCase(createCarePlan.pending, (state) => {
        state.carePlan.status = "loading";
      })
      .addCase(createCarePlan.fulfilled, (state) => {
        state.carePlan.status = "succeeded";
      })
      .addCase(createCarePlan.rejected, (state) => {
        state.carePlan.status = "failed";
      });
  },
});

export const {
  reset,
  setPrescriptionFilters,
  setCheckSummary,
  setPrescriptionPerspective,
  setSelectedRowsActive,
  toggleSelectedRows,
  setSelectedRows,
  selectSingleClinicalNotes,
  setMultipleCheckList,
  setChooseConciliationModal,
  setCheckedIndexReport,
  setCarePlanOpen,
} = prescriptionSlice.actions;

export default prescriptionSlice.reducer;
