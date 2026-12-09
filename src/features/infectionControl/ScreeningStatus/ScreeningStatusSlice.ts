import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { AxiosError } from "axios";

import api from "services/api";
import type { IRootState } from "src/store";

import {
  IAntimicrobialEvaluation,
  IFollowUpPending,
} from "../InfectionControlSlice";

export interface IScreeningSummaryReview {
  id: string;
  notes: string | null;
  nextReviewDate: string | null;
  createdAt: string;
  createdBy: string | null;
  // the evaluations the review recorded, in the order they were saved
  evaluations: IAntimicrobialEvaluation[];
}

/**
 * Where an admission stands in the infection control, as the screening shows
 * it (backend infection_control_service.get_admission_summary): no course,
 * only the status, the open reasons and the last review. Only `enabled`
 * comes when the schema has not turned the feature on. It doesn't carry the
 * admission number: the state keeps the one it asked for.
 */
export interface IScreeningSummary {
  enabled: boolean;
  followed?: boolean;
  // InfectionControlStatusEnum, null when the admission is not followed
  status?: number | null;
  statusDate?: string | null;
  nextReviewDate?: string | null;
  pendings?: IFollowUpPending[];
  lastReview?: IScreeningSummaryReview | null;
  // the names of the drugs the evaluations and the reasons name
  drugNames?: Record<number, string>;
}

interface ScreeningStatusState {
  // the admission the summary was asked for: a late answer of another one is
  // dropped
  admissionNumber: number | null;
  status: "idle" | "loading" | "succeeded" | "failed";
  data: IScreeningSummary | null;
}

const initialState: ScreeningStatusState = {
  admissionNumber: null,
  status: "idle",
  data: null,
};

export const fetchScreeningSummary = createAsyncThunk(
  "infectionControlScreeningStatus/fetch",
  async (params: { admissionNumber: number }, thunkAPI) => {
    try {
      const response = await api.infectionControl.getAdmissionSummary(
        params.admissionNumber,
      );
      return response.data.data as IScreeningSummary;
    } catch (err) {
      return thunkAPI.rejectWithValue((err as AxiosError).response?.data);
    }
  },
  {
    // the same admission already asked for (a screening rendered again):
    // its answer is on the way
    condition: (params, { getState }) => {
      const state = (getState() as IRootState).infectionControlScreeningStatus;
      return !(
        state.status === "loading" &&
        state.admissionNumber === params.admissionNumber
      );
    },
  },
);

const screeningStatusSlice = createSlice({
  name: "infectionControlScreeningStatus",
  initialState,
  reducers: {
    reset() {
      return initialState;
    },
  },
  extraReducers(builder) {
    builder
      .addCase(fetchScreeningSummary.pending, (state, action) => {
        // a reload of the same admission keeps what it had read, so the
        // status it showed doesn't step back while the new answer comes
        if (state.admissionNumber !== action.meta.arg.admissionNumber) {
          state.data = null;
        }
        state.admissionNumber = action.meta.arg.admissionNumber;
        state.status = "loading";
      })
      .addCase(fetchScreeningSummary.fulfilled, (state, action) => {
        if (state.admissionNumber !== action.meta.arg.admissionNumber) {
          return;
        }
        state.status = "succeeded";
        state.data = action.payload;
      })
      .addCase(fetchScreeningSummary.rejected, (state, action) => {
        if (state.admissionNumber !== action.meta.arg.admissionNumber) {
          return;
        }
        state.status = "failed";
      });
  },
});

export const { reset: resetScreeningSummary } = screeningStatusSlice.actions;

export const infectionControlScreeningStatusReducer =
  screeningStatusSlice.reducer;
