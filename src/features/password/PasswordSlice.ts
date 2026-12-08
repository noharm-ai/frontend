import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";

import api from "services/api";
import { errorHandler } from "utils/index";

/** What utils/errorHandler resolves to: the backend body, or "error". */
export type PasswordError = { message?: string } | string | null;

interface RequestState {
  /** the screens read only this; the error comes with the rejected action */
  isSaving: boolean;
}

interface PasswordState {
  /** "Esqueci a senha" tab of the login screen */
  forgotPassword: RequestState;
  /** page behind the link sent by e-mail (/reset/:token) */
  resetPassword: RequestState;
}

const initialRequest: RequestState = { isSaving: false };

const initialState: PasswordState = {
  forgotPassword: { ...initialRequest },
  resetPassword: { ...initialRequest },
};

interface ApiResult {
  status?: number | string;
  error?: PasswordError;
}

/** Asks for the recovery e-mail; resolves to the address it was sent to. */
export const forgotPassword = createAsyncThunk<
  string,
  string,
  { rejectValue: PasswordError }
>("password/forgot", async (email, thunkAPI) => {
  const { status, error } = (await api
    .forgotPassword(email)
    .catch(errorHandler)) as ApiResult;

  if (status !== 200) {
    return thunkAPI.rejectWithValue(error ?? null);
  }

  return email;
});

/** Sets the new password with the token of the recovery e-mail. */
export const resetPassword = createAsyncThunk<
  void,
  { token: string; password: string },
  { rejectValue: PasswordError }
>("password/reset", async ({ token, password }, thunkAPI) => {
  const { status, error } = (await api
    .resetPassword(token, password)
    .catch(errorHandler)) as ApiResult;

  if (status !== 200) {
    return thunkAPI.rejectWithValue(error ?? null);
  }
});

const passwordSlice = createSlice({
  name: "password",
  initialState,
  reducers: {},
  extraReducers(builder) {
    builder
      .addCase(forgotPassword.pending, (state) => {
        state.forgotPassword.isSaving = true;
      })
      .addCase(forgotPassword.fulfilled, (state) => {
        state.forgotPassword.isSaving = false;
      })
      .addCase(forgotPassword.rejected, (state) => {
        state.forgotPassword.isSaving = false;
      })
      .addCase(resetPassword.pending, (state) => {
        state.resetPassword.isSaving = true;
      })
      .addCase(resetPassword.fulfilled, (state) => {
        state.resetPassword.isSaving = false;
      })
      .addCase(resetPassword.rejected, (state) => {
        state.resetPassword.isSaving = false;
      });
  },
});

export const passwordReducer = passwordSlice.reducer;
