import { createSlice, createAsyncThunk, isAnyOf } from "@reduxjs/toolkit";

import api from "services/api";
import { isRequestCancelled } from "services/rateLimit";
import { getErrorMessage } from "utils/errorHandler";
import { updateInterventionStatusThunk } from "store/ducks/prescriptions/thunk";
import { updateInterventionListStatusThunk } from "store/ducks/intervention/thunk";
import {
  buildOutcomeInitialValues,
  classifyOutcomeData,
  OUTCOME_CLASSIFICATION,
} from "../InterventionOutcome/outcomeValues";

export const MAX_SELECTED_INTERVENTIONS = 30;

const initialState = {
  open: false,
  stage: "idle", // idle | confirm | processing | review | finished
  outcome: null,
  idInterventionList: [],
  progress: 0,
  running: false,
  cancelRequested: false,
  // seconds of the wait on the request limit in course, null when not waiting
  waitSeconds: null,
  results: [], // { idIntervention, drugName, status: applied | skipped | error, reason }
  reviewQueue: [], // { idIntervention, outcomeData }
  reviewIndex: 0,
  saveStatus: "idle",
  selectedRows: {
    active: false,
    list: [],
  },
};

// ends the wait on the request limit of the run in course
let runWaitAbort = null;

/**
 * Request config of the two thunks below. While the run is in course they are
 * sent once per intervention, so on a 429 they wait and are resent
 * (services/rateLimit.ts). In the review step, one click sends one request:
 * it fails at once, like the single outcome.
 */
const getRequestConfig = (thunkAPI) => {
  if (!thunkAPI.getState().multipleInterventionOutcome.running) {
    return {};
  }

  return {
    waitOnRateLimit: true,
    rateLimitSignal: runWaitAbort?.signal,
    onRateLimitWait: (seconds) => thunkAPI.dispatch(setWaitSeconds(seconds)),
  };
};

/**
 * What a failed request rejects with: the API's error (or the network
 * error), its HTTP status (0 without a response) and whether it was cancelled
 * during a wait on the request limit.
 */
const getRejectValue = (err) => ({
  ...(err.response?.data ?? { status: "error", message: err.message }),
  httpStatus: err.response?.status ?? 0,
  cancelled: isRequestCancelled(err),
});

export const fetchOutcomeDataMultiple = createAsyncThunk(
  "multiple-intervention-outcome/get-data",
  async (params, thunkAPI) => {
    try {
      const response = await api.intervention.getOutcomeData(
        params,
        getRequestConfig(thunkAPI),
      );

      return response.data;
    } catch (err) {
      return thunkAPI.rejectWithValue(getRejectValue(err));
    }
  },
);

export const applyOutcomeMultiple = createAsyncThunk(
  "multiple-intervention-outcome/set-outcome",
  async (params, thunkAPI) => {
    try {
      const response = await api.intervention.setOutcome(
        params,
        getRequestConfig(thunkAPI),
      );

      return response.data;
    } catch (err) {
      return thunkAPI.rejectWithValue(getRejectValue(err));
    }
  },
);

const multipleOutcomeSlice = createSlice({
  name: "multiple-intervention-outcome",
  initialState,
  reducers: {
    reset() {
      return initialState;
    },
    startMultipleOutcome(state, action) {
      const { idInterventionList, outcome, skipConfirm } = action.payload;

      return {
        ...initialState,
        selectedRows: state.selectedRows,
        open: true,
        outcome,
        idInterventionList,
        stage: skipConfirm ? "processing" : "confirm",
      };
    },
    setStage(state, action) {
      state.stage = action.payload;
    },
    setProgress(state, action) {
      state.progress = action.payload;
    },
    setRunning(state, action) {
      state.running = action.payload;
    },
    requestCancel(state) {
      state.cancelRequested = true;
    },
    setWaitSeconds(state, action) {
      state.waitSeconds = action.payload;
    },
    addResult(state, action) {
      state.results.push(action.payload);
    },
    pushReviewItem(state, action) {
      state.reviewQueue.push(action.payload);
    },
    nextReviewItem(state) {
      state.reviewIndex += 1;

      if (state.reviewIndex >= state.reviewQueue.length) {
        state.stage = "finished";
      }
    },
    setSelectedRowsActive(state, action) {
      state.selectedRows.active = action.payload;

      if (!action.payload) {
        state.selectedRows.list = [];
      }
    },
    setSelectedRows(state, action) {
      state.selectedRows.list = action.payload.slice(
        0,
        MAX_SELECTED_INTERVENTIONS,
      );
    },
    toggleSelectedRows(state, action) {
      const index = state.selectedRows.list.indexOf(action.payload);

      if (index === -1) {
        if (state.selectedRows.list.length < MAX_SELECTED_INTERVENTIONS) {
          state.selectedRows.list.push(action.payload);
        }
      } else {
        state.selectedRows.list.splice(index, 1);
      }
    },
  },
  extraReducers(builder) {
    builder
      .addCase(applyOutcomeMultiple.pending, (state) => {
        state.saveStatus = "loading";
      })
      .addCase(applyOutcomeMultiple.fulfilled, (state) => {
        state.saveStatus = "succeeded";
      })
      .addCase(applyOutcomeMultiple.rejected, (state) => {
        state.saveStatus = "failed";
      })
      // a request that ended is no longer waiting on the request limit
      .addMatcher(
        isAnyOf(
          fetchOutcomeDataMultiple.fulfilled,
          fetchOutcomeDataMultiple.rejected,
          applyOutcomeMultiple.fulfilled,
          applyOutcomeMultiple.rejected,
        ),
        (state) => {
          state.waitSeconds = null;
        },
      );
  },
});

export const {
  reset,
  startMultipleOutcome,
  setStage,
  setProgress,
  setRunning,
  requestCancel,
  setWaitSeconds,
  addResult,
  pushReviewItem,
  nextReviewItem,
  setSelectedRowsActive,
  setSelectedRows,
  toggleSelectedRows,
} = multipleOutcomeSlice.actions;

/**
 * Cancel the run: no other intervention is sent, and a wait on the request
 * limit ends now instead of holding the modal until the resend.
 */
export const cancelMultipleOutcomeThunk = () => (dispatch) => {
  dispatch(requestCancel());
  runWaitAbort?.abort();
};

/**
 * Why a failed request leaves its intervention untouched instead of being an
 * error of it: the wait on the request limit was cancelled ("canceled"), or
 * the API still refused after the waits ("rateLimit"). Null for a real error.
 */
const getSkipReason = (response) => {
  if (response.payload?.cancelled) {
    return "canceled";
  }

  return response.payload?.httpStatus === 429 ? "rateLimit" : null;
};

export const runMultipleOutcomeThunk = (t) => async (dispatch, getState) => {
  const initial = getState().multipleInterventionOutcome;

  if (initial.running) {
    return;
  }

  dispatch(setRunning(true));
  runWaitAbort = new AbortController();

  const { idInterventionList, outcome } = initial;
  const progressStep = 100 / idInterventionList.length;
  let progressTotal = 0;
  // still over the request limit after the waits: the next ones would be
  // refused too, each after its own waits, so the rest is skipped
  let rateLimited = false;

  // an item whose request failed: skipped when nothing was tried on it
  const addFailure = (response, idIntervention, drugName) => {
    const skipReason = getSkipReason(response);

    rateLimited = rateLimited || skipReason === "rateLimit";
    // cancelled without the user asking: the session changed during the
    // wait, so nothing else of this run may be sent
    if (skipReason === "canceled") {
      dispatch(requestCancel());
    }
    dispatch(
      addResult({
        idIntervention,
        drugName,
        status: skipReason ? "skipped" : "error",
        reason: skipReason ?? getErrorMessage(response, t),
      }),
    );
  };

  for (let i = 0; i < idInterventionList.length; i++) {
    const idIntervention = idInterventionList[i];
    const canceled =
      getState().multipleInterventionOutcome.cancelRequested;

    if (canceled || rateLimited) {
      dispatch(
        addResult({
          idIntervention,
          drugName: null,
          status: "skipped",
          reason: canceled ? "canceled" : "rateLimit",
        }),
      );
    } else {
      const fetchResponse = await dispatch(
        fetchOutcomeDataMultiple({ idIntervention }),
      );

      if (fetchResponse.payload?.status !== "success") {
        addFailure(fetchResponse, idIntervention, null);
      } else {
        const outcomeData = fetchResponse.payload.data;
        const drugName = outcomeData.header?.originDrug;
        const classification = classifyOutcomeData(outcomeData, outcome);

        if (classification === OUTCOME_CLASSIFICATION.SKIP_ARCHIVED) {
          dispatch(
            addResult({
              idIntervention,
              drugName,
              status: "skipped",
              reason: "archived",
            }),
          );
        } else if (classification === OUTCOME_CLASSIFICATION.SKIP_CLOSED) {
          dispatch(
            addResult({
              idIntervention,
              drugName,
              status: "skipped",
              reason: "closed",
            }),
          );
        } else if (classification === OUTCOME_CLASSIFICATION.REVIEW) {
          dispatch(pushReviewItem({ idIntervention, outcomeData }));
        } else {
          const payload = buildOutcomeInitialValues(outcomeData, outcome);
          const saveResponse = await dispatch(applyOutcomeMultiple(payload));

          if (saveResponse.payload?.status !== "success") {
            addFailure(saveResponse, idIntervention, drugName);
          } else {
            dispatch(
              addResult({
                idIntervention,
                drugName,
                status: "applied",
                reason: null,
              }),
            );
            dispatch(updateInterventionStatusThunk(idIntervention, outcome));
            dispatch(
              updateInterventionListStatusThunk(idIntervention, outcome),
            );
          }
        }
      }
    }

    if (i === idInterventionList.length - 1) {
      progressTotal = 100;
    } else {
      progressTotal += progressStep;
    }

    dispatch(setProgress(progressTotal));
  }

  const finalState = getState().multipleInterventionOutcome;

  if (finalState.cancelRequested) {
    finalState.reviewQueue.forEach((item) => {
      dispatch(
        addResult({
          idIntervention: item.idIntervention,
          drugName: item.outcomeData.header?.originDrug,
          status: "skipped",
          reason: "canceled",
        }),
      );
    });
    dispatch(setStage("finished"));
  } else if (finalState.reviewQueue.length > 0) {
    dispatch(setStage("review"));
  } else {
    dispatch(setStage("finished"));
  }

  dispatch(setSelectedRows([]));
  dispatch(setSelectedRowsActive(false));
  dispatch(setRunning(false));
  runWaitAbort = null;
};

export default multipleOutcomeSlice.reducer;
