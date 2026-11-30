import { createSlice, createAsyncThunk, PayloadAction } from "@reduxjs/toolkit";

import adminApi from "services/admin/api";

/** The reference text curators registered for a substance */
export interface IDrugReference {
  name?: string;
  ref?: string;
}

interface IDrugReferenceDrawerState {
  sctid: string | null;
  status: "idle" | "loading" | "succeeded" | "failed";
  error: string | null | undefined;
  data: IDrugReference;
}

interface IFetchDrugReferenceParams {
  sctid: string;
}

interface IFetchDrugReferenceResponse {
  data: { data: IDrugReference };
}

const initialState: IDrugReferenceDrawerState = {
  sctid: null,
  status: "idle",
  error: null,
  data: {},
};

export const fetchDrugReference = createAsyncThunk<
  IFetchDrugReferenceResponse,
  IFetchDrugReferenceParams,
  { rejectValue: unknown }
>("admin-drug-reference/fetch", async (params, thunkAPI) => {
  try {
    const response = await adminApi.drugs.getDrugRef(params);

    return response;
  } catch (err) {
    return thunkAPI.rejectWithValue(
      (err as { response: { data: unknown } }).response.data,
    );
  }
});

const drugReferenceDrawerSlice = createSlice({
  name: "drugReferenceDrawerSlice",
  initialState,
  reducers: {
    reset() {
      return initialState;
    },
    setDrawerSctid(state, action: PayloadAction<string | null | undefined>) {
      state.sctid = action.payload ?? null;

      if (!action.payload) {
        state.data = {};
      }
    },
  },
  extraReducers(builder) {
    builder
      .addCase(fetchDrugReference.pending, (state) => {
        state.status = "loading";
      })
      .addCase(fetchDrugReference.fulfilled, (state, action) => {
        // a late answer for a substance the drawer no longer shows
        if (action.meta.arg.sctid !== state.sctid) {
          return;
        }

        state.status = "succeeded";
        state.data = action.payload.data.data;
      })
      .addCase(fetchDrugReference.rejected, (state, action) => {
        if (action.meta.arg.sctid !== state.sctid) {
          return;
        }

        state.status = "failed";
        state.error = action.error.message;
        state.data = {};
      });
  },
});

export const { reset, setDrawerSctid } = drugReferenceDrawerSlice.actions;

export const drugReferenceDrawerReducer = drugReferenceDrawerSlice.reducer;
