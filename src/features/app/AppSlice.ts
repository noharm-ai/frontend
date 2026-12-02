import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import type { Dispatch } from "@reduxjs/toolkit";
import { persistReducer, createMigrate } from "redux-persist";
import type { MigrationManifest, PersistedState } from "redux-persist";
import storage from "redux-persist/lib/storage";
import autoMergeLevel2 from "redux-persist/lib/stateReconciler/autoMergeLevel2";
import { omit } from "lodash";

import {
  TrackedPrescriptionPrioritizationAction,
  trackPrescriptionPrioritizationAction,
} from "src/utils/tracker";

/**
 * Hospital integration settings sent by the backend at login. Read by the
 * patient name lookups (getname), the logout redirect and the support and
 * training gates (integrationStatus).
 */
export interface AppConfig {
  nameUrl: string | null;
  multipleNameUrl?: string | null;
  logoutUrl: string | null;
  nameHeaders: Record<string, string>;
  getnameType?: string | null;
  proxy?: boolean | null;
  apiKey: string | null;
  integrationStatus?: number | null;
}

/** Prioritization list filter. Fields beyond the defaults are set by the filter form. */
export interface ScreeningListFilter {
  idSegment: number[];
  idDepartment: number[];
  idDrug: number[];
  pending: number;
  [key: string]: unknown;
}

export interface AppState {
  config: AppConfig;
  sider: {
    collapsed: boolean;
  };
  filter: {
    screeningList: ScreeningListFilter;
  };
  /** App version of the session; a mismatch forces a new login (lib/withAuth). */
  currentVersion: string;
}

const initialScreeningListFilter: ScreeningListFilter = {
  idSegment: [],
  idDepartment: [],
  idDrug: [],
  pending: 0,
};

const initialState: AppState = {
  config: {
    nameUrl: null,
    logoutUrl: null,
    nameHeaders: {},
    apiKey: import.meta.env.VITE_APP_API_KEY || null,
  },
  sider: {
    collapsed: true,
  },
  filter: {
    screeningList: { ...initialScreeningListFilter },
  },
  currentVersion: "0",
};

const appSlice = createSlice({
  name: "app",
  initialState,
  reducers: {
    setConfig(state, action: PayloadAction<Partial<AppConfig>>) {
      state.config = { ...state.config, ...action.payload };
    },
    setSider(state, action: PayloadAction<Partial<AppState["sider"]>>) {
      state.sider = { ...state.sider, ...action.payload };
    },
    updateScreeningListFilter(
      state,
      action: PayloadAction<Partial<ScreeningListFilter>>,
    ) {
      state.filter.screeningList = {
        ...state.filter.screeningList,
        ...action.payload,
      };
    },
    resetScreeningListFilter(
      state,
      action: PayloadAction<Partial<ScreeningListFilter> | undefined>,
    ) {
      state.filter.screeningList = {
        ...initialScreeningListFilter,
        ...action.payload,
      };
    },
    setCurrentVersion(state, action: PayloadAction<string>) {
      state.currentVersion = action.payload;
    },
  },
});

export const {
  setConfig,
  setSider,
  updateScreeningListFilter,
  resetScreeningListFilter,
  setCurrentVersion,
} = appSlice.actions;

/**
 * Updates the prioritization filter and tracks every field that was given a
 * value, as the filter form expects.
 */
export const setScreeningListFilter =
  (params: Partial<ScreeningListFilter> = {}) =>
  (dispatch: Dispatch) => {
    dispatch(updateScreeningListFilter(params));

    Object.keys(params).forEach((k) => {
      const value = params[k];
      if (
        value !== null &&
        value !== undefined &&
        value !== "" &&
        (value as { length?: number })?.length !== 0
      ) {
        trackPrescriptionPrioritizationAction(
          TrackedPrescriptionPrioritizationAction.USE_FILTER,
          { title: k },
        );
      }
    });
  };

/**
 * The legacy duck also kept `help.section`, `data` and `preferences.journey`,
 * which nothing reads anymore. Drop them from the persisted `persist:app`
 * entry so they are not merged back into the state on rehydration.
 */
const migrations: MigrationManifest = {
  0: (persisted) =>
    persisted
      ? (omit(persisted, ["help", "data", "preferences"]) as PersistedState)
      : persisted,
};

export const appReducer = persistReducer<AppState>(
  {
    storage,
    key: "app",
    version: 0,
    stateReconciler: autoMergeLevel2,
    migrate: createMigrate(migrations, { debug: false }),
  },
  appSlice.reducer,
);
