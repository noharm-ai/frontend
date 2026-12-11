import { createSlice, createAsyncThunk, PayloadAction } from "@reduxjs/toolkit";
import { AxiosError } from "axios";

import api from "services/admin/api";

/** An exam row as returned by the admin exam list endpoints. */
export interface IAdminExam {
  idSegment: number;
  segment?: string;
  type: string;
  name: string;
  initials: string;
  ref?: string;
  min?: number | null;
  max?: number | null;
  active?: boolean;
  order?: number | null;
  updatedAt?: string | null;
}

/** An exam that may be added to a segment's most frequent list. */
export interface IMostFrequentExam {
  type: string;
  count?: number;
  min?: number | null;
  max?: number | null;
  [key: string]: unknown;
}

export interface IListExamsParams {
  idSegment?: number | string | null;
  [key: string]: unknown;
}

export interface ICopyExamsParams {
  idSegmentOrigin: number | string | null;
  idSegmentDestiny: number | string | null;
}

export interface IAddMostFrequentParams {
  idSegment: number | string | null;
  examTypes: string[];
}

export interface ISetExamsOrderParams {
  idSegment: number | string | null;
  exams: (string | null)[];
}

interface IListResponse<T> {
  data: { data: T[] };
}

/** `copyExams` answers with the number of exams inserted in the destiny. */
export interface ICopyExamsResponse {
  data: { data: number };
}

type Status = "idle" | "loading" | "succeeded" | "failed";

interface IAdminExamSlice {
  exams: {
    list: IAdminExam[];
    status: Status;
    error: string | null | undefined;
    lastParams: IListExamsParams | null;
  };
  copyExams: {
    status: Status;
    error: string | null;
  };
  addMostFrequent: {
    status: Status;
    error: string | null;
  };
  fetchMostFrequent: {
    list: IMostFrequentExam[];
    status: Status;
    error: string | null;
  };
  setExamsOrder: {
    status: Status;
    error: string | null | undefined;
    list: IAdminExam[];
  };
}

const initialState: IAdminExamSlice = {
  exams: {
    list: [],
    status: "idle",
    error: null,
    lastParams: null,
  },
  copyExams: {
    status: "idle",
    error: null,
  },
  addMostFrequent: {
    status: "idle",
    error: null,
  },
  fetchMostFrequent: {
    list: [],
    status: "idle",
    error: null,
  },
  setExamsOrder: {
    status: "idle",
    error: null,
    list: [],
  },
};

const rejectData = (err: unknown) => (err as AxiosError).response?.data;

export const listExams = createAsyncThunk<
  IListResponse<IAdminExam>,
  IListExamsParams,
  { rejectValue: unknown }
>("admin-exam/list-exams", async (params, thunkAPI) => {
  try {
    const response = await api.exams.listExams(params);

    return response;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const listExamsOrder = createAsyncThunk<
  IListResponse<IAdminExam>,
  IListExamsParams,
  { rejectValue: unknown }
>("admin-exam/list-exams-order", async (params, thunkAPI) => {
  try {
    const response = await api.exams.listExams(params);

    return response;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const setExamsOrder = createAsyncThunk<
  unknown,
  ISetExamsOrderParams,
  { rejectValue: unknown }
>("admin-exam/order", async (params, thunkAPI) => {
  try {
    const response = await api.exams.setExamsOrder(params);

    return response;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const copyExams = createAsyncThunk<
  ICopyExamsResponse,
  ICopyExamsParams,
  { rejectValue: unknown }
>("admin-exam/copy-exams", async (params, thunkAPI) => {
  try {
    const response = await api.exams.copyExams(params);

    return response;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const addMostFrequent = createAsyncThunk<
  unknown,
  IAddMostFrequentParams,
  { rejectValue: unknown }
>("admin-exam/add-most-frequent", async (params, thunkAPI) => {
  try {
    const response = await api.exams.addMostFrequentExams(params);

    return response;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

export const fetchMostFrequent = createAsyncThunk<
  IListResponse<IMostFrequentExam>,
  Record<string, unknown> | undefined,
  { rejectValue: unknown }
>("admin-exam/most-frequent", async (params, thunkAPI) => {
  try {
    const response = await api.exams.getMostFrequentExams(params);

    return response;
  } catch (err) {
    return thunkAPI.rejectWithValue(rejectData(err));
  }
});

const examsSlice = createSlice({
  name: "adminExam",
  initialState,
  reducers: {
    reset() {
      return initialState;
    },
    upsertExamInList(state, action: PayloadAction<IAdminExam | undefined>) {
      const exam = action.payload;

      if (!exam) return;

      const index = state.exams.list.findIndex(
        (item) => item.idSegment === exam.idSegment && item.type === exam.type,
      );

      if (index !== -1) {
        // keep the row where it is, so the user does not lose their place
        state.exams.list[index] = exam;
        return;
      }

      const filteredSegment = state.exams.lastParams?.idSegment;

      if (
        filteredSegment != null &&
        Number(filteredSegment) !== Number(exam.idSegment)
      ) {
        return;
      }

      // new exam: insert following the name ordering used by the backend
      const insertAt = state.exams.list.findIndex(
        (item) => (item.name ?? "").localeCompare(exam.name ?? "") > 0,
      );

      if (insertAt === -1) {
        state.exams.list.push(exam);
      } else {
        state.exams.list.splice(insertAt, 0, exam);
      }
    },
  },
  extraReducers(builder) {
    builder
      .addCase(copyExams.pending, (state) => {
        state.copyExams.status = "loading";
      })
      .addCase(copyExams.fulfilled, (state) => {
        state.copyExams.status = "succeeded";
      })
      .addCase(copyExams.rejected, (state) => {
        state.copyExams.status = "failed";
      })
      .addCase(addMostFrequent.pending, (state) => {
        state.addMostFrequent.status = "loading";
      })
      .addCase(addMostFrequent.fulfilled, (state) => {
        state.addMostFrequent.status = "succeeded";
      })
      .addCase(addMostFrequent.rejected, (state) => {
        state.addMostFrequent.status = "failed";
      })
      .addCase(fetchMostFrequent.pending, (state) => {
        state.fetchMostFrequent.status = "loading";
      })
      .addCase(fetchMostFrequent.fulfilled, (state, action) => {
        state.fetchMostFrequent.status = "succeeded";
        state.fetchMostFrequent.list = action.payload.data.data;
      })
      .addCase(fetchMostFrequent.rejected, (state, action) => {
        state.exams.status = "failed";
        state.exams.error = action.error.message;
      })
      .addCase(listExams.pending, (state, action) => {
        state.exams.status = "loading";
        state.exams.lastParams = action.meta.arg;
      })
      .addCase(listExams.fulfilled, (state, action) => {
        state.exams.status = "succeeded";
        state.exams.list = action.payload.data.data;
      })
      .addCase(listExams.rejected, (state, action) => {
        state.exams.status = "failed";
        state.exams.error = action.error.message;
      })
      .addCase(setExamsOrder.pending, (state) => {
        state.setExamsOrder.status = "loading";
      })
      .addCase(setExamsOrder.fulfilled, (state) => {
        state.setExamsOrder.status = "succeeded";
      })
      .addCase(setExamsOrder.rejected, (state) => {
        state.setExamsOrder.status = "failed";
      })
      .addCase(listExamsOrder.pending, (state) => {
        state.setExamsOrder.status = "loading";
      })
      .addCase(listExamsOrder.fulfilled, (state, action) => {
        state.setExamsOrder.status = "succeeded";
        state.setExamsOrder.list = action.payload.data.data;
      })
      .addCase(listExamsOrder.rejected, (state, action) => {
        state.setExamsOrder.status = "failed";
        state.setExamsOrder.error = action.error.message;
      });
  },
});

export const { reset, upsertExamInList } = examsSlice.actions;

export default examsSlice.reducer;
