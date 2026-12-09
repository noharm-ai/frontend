import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import type { AxiosError } from "axios";

import api from "services/api";

type Status = "idle" | "loading" | "succeeded" | "failed";

// an intervention reason as the form offers it (backend
// admin_intervention_reason_service.list_to_dto)
export interface IInterventionFormReason {
  id: number;
  name: string;
  parentId: number | null;
  parentName: string | null;
  active: boolean;
  suspension: boolean;
  substitution: boolean;
  // InterventionReasonRelationType: whether it relates the drug to others
  relationType: number;
  customEconomy: boolean;
  blocking: boolean;
  ram: boolean;
  // flagged for infection control
  infectionControl: boolean;
}

// an intervention as the screening lists it (backend
// intervention_service.get_interventions), or the fields a new one starts with
export interface IInterventionFormIntervention {
  idIntervention?: string;
  // "s" pending its outcome, "a" accepted... (interventionStatus); none or
  // "0" for a new one
  status?: string;
  error?: boolean | null;
  cost?: boolean | null;
  idInterventionReason?: number[] | null;
  // the drugs its reasons relate it to
  interactions?: number[] | null;
  interactionsList?: { name: string; idDrug: string }[] | null;
  observation?: string | null;
  transcription?: Record<string, unknown> | null;
  economyDays?: number | null;
  expendedDose?: number | null;
  ram?: Record<string, unknown> | null;
  idSegment?: number | null;
  idPrescription?: string | null;
  // registered by infection control
  infectionControl?: boolean;
  nonce?: number;
}

export type ISavedIntervention = IInterventionFormIntervention & {
  idIntervention: string;
};

export interface IInterventionFormOption {
  value: string | number;
  label: string;
}

/**
 * What the intervention is on, a prescribed drug or (idPrescriptionDrug "0")
 * the patient of a prescription, and the intervention itself
 */
export interface IInterventionFormItem {
  idPrescription: string;
  // "0" for an intervention on the patient
  idPrescriptionDrug: string;
  admissionNumber: number;
  idSegment: number | null;
  idDrug?: string | null;
  drug?: string | null;
  dosage?: string | null;
  dose?: number | null;
  measureUnit?: IInterventionFormOption | null;
  frequency?: IInterventionFormOption | null;
  route?: string | null;
  interval?: string | null;
  time?: string | null;
  totalPeriod?: number | null;
  age?: string | number | null;
  // the drugs of the prescription, offered first as related drugs
  uniqueDrugList?: unknown[];
  intervention: IInterventionFormIntervention;
}

// where an intervention was registered (backend InterventionOriginEnum)
export enum InterventionOrigin {
  INFECTION_CONTROL = 1,
}

interface IInterventionFormSlice {
  // the active reasons, loaded once
  reasons: {
    status: Status;
    list: IInterventionFormReason[];
  };
  saveStatus: Status;
}

const initialState: IInterventionFormSlice = {
  reasons: {
    status: "idle",
    list: [],
  },
  saveStatus: "idle",
};

export const fetchInterventionFormReasons = createAsyncThunk(
  "interventionForm/fetchReasons",
  async (_: void, thunkAPI) => {
    try {
      const response = await api.getInterventionReasons(null, {
        idSegment: null,
        idDrug: null,
      });
      return response.data.data as IInterventionFormReason[];
    } catch (err) {
      return thunkAPI.rejectWithValue((err as AxiosError).response?.data);
    }
  },
  {
    condition: (_, { getState }) => {
      const { status } = (
        getState() as { interventionForm: IInterventionFormSlice }
      ).interventionForm.reasons;
      return status !== "loading" && status !== "succeeded";
    },
  },
);

// creates, changes or (status "0") undoes an intervention (PUT
// /intervention); answers the interventions it saved
export const saveInterventionForm = createAsyncThunk(
  "interventionForm/save",
  async (params: Record<string, unknown>, thunkAPI) => {
    try {
      const response = await api.updateIntervention(null, params);
      return response.data.data as ISavedIntervention[];
    } catch (err) {
      return thunkAPI.rejectWithValue((err as AxiosError).response?.data);
    }
  },
);

const interventionFormSlice = createSlice({
  name: "interventionForm",
  initialState,
  reducers: {},
  extraReducers(builder) {
    builder
      .addCase(fetchInterventionFormReasons.pending, (state) => {
        state.reasons.status = "loading";
      })
      .addCase(fetchInterventionFormReasons.fulfilled, (state, action) => {
        state.reasons.status = "succeeded";
        state.reasons.list = action.payload;
      })
      .addCase(fetchInterventionFormReasons.rejected, (state) => {
        state.reasons.status = "failed";
      })
      .addCase(saveInterventionForm.pending, (state) => {
        state.saveStatus = "loading";
      })
      .addCase(saveInterventionForm.fulfilled, (state) => {
        state.saveStatus = "succeeded";
      })
      .addCase(saveInterventionForm.rejected, (state) => {
        state.saveStatus = "failed";
      });
  },
});

export const interventionFormReducer = interventionFormSlice.reducer;
