import { createSlice, createAsyncThunk, PayloadAction } from "@reduxjs/toolkit";

import api from "services/api";

/**
 * The answers one prescription drug has in the presmed form, keyed by
 * question id, plus the flags the screen sets while the user fills it in.
 */
export interface IDrugFormValues {
  updated?: boolean;
  updatedAt?: string;
  [questionId: string]: unknown;
}

/** Form values keyed by idPrescriptionDrug; null while a drug has no answers */
export type DrugFormList = Record<string, IDrugFormValues | null | undefined>;

interface IDrugFormStatusState {
  status: "idle" | "loading" | "succeeded" | "failed";
  error: string | null | undefined;
  list: DrugFormList;
}

interface IUpdateDrugFormPayload {
  id: string | number;
  data: IDrugFormValues;
}

const initialState: IDrugFormStatusState = {
  status: "idle",
  error: null,
  list: {},
};

export const updateAllDrugForms = createAsyncThunk<
  unknown,
  DrugFormList,
  {
    state: { auth: { identify: { access_token?: string } } };
    rejectValue: unknown;
  }
>("drugFormStatus/update-all", async (params, thunkAPI) => {
  const { access_token } = thunkAPI.getState().auth.identify;

  try {
    const response = await api.updatePrescriptionDrugForm(access_token, params);
    return response.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(
      (err as { response: { data: unknown } }).response.data,
    );
  }
});

const drugFormStatusSlice = createSlice({
  name: "drugFormStatus",
  initialState,
  reducers: {
    setDrugFormList(state, action: PayloadAction<DrugFormList>) {
      state.list = action.payload;
    },
    updateDrugForm(state, action: PayloadAction<IUpdateDrugFormPayload>) {
      state.list[action.payload.id] = action.payload.data;
    },
    reset() {
      return initialState;
    },
  },
  extraReducers(builder) {
    builder
      .addCase(updateAllDrugForms.pending, (state) => {
        state.status = "loading";
      })
      .addCase(updateAllDrugForms.fulfilled, (state) => {
        state.status = "succeeded";
      })
      .addCase(updateAllDrugForms.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.error.message;
      });
  },
});

export const { setDrugFormList, updateDrugForm, reset } =
  drugFormStatusSlice.actions;

export const drugFormStatusReducer = drugFormStatusSlice.reducer;
