import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { persistReducer, createMigrate } from "redux-persist";
import type { MigrationManifest, PersistedState } from "redux-persist";
import storage from "redux-persist/lib/storage";
import autoMergeLevel2 from "redux-persist/lib/stateReconciler/autoMergeLevel2";
import { omit } from "lodash";

/** Mandatory training counts shipped at login (see useTrainingStatus). */
export interface UserTraining {
  mandatoryTotal?: number;
  mandatoryFinished?: number;
  [key: string]: unknown;
}

/**
 * The logged user, as built by `setUser` (store/ducks/auth/thunk) from the
 * authentication payload. Read across the app (permissions, features, api key
 * of the requests, signature, report filters...).
 */
export interface UserAccount {
  userId: number | string;
  userName: string;
  email: string;
  permissions: string[];
  schema?: string;
  roles?: string[];
  /** schema features plus the user's own */
  features?: string[];
  /** the schema's own, for what a user feature must not turn on */
  schemaFeatures?: string[];
  nameUrl?: string | null;
  multipleNameUrl?: string | null;
  proxy?: boolean | null;
  nameHeaders?: Record<string, string>;
  getnameType?: string | null;
  apiKey?: string | null;
  signature?: string | null;
  onboardingStatus?: string | null;
  training?: UserTraining | null;
  /** published news from the last days, for the menu badge (login only) */
  recentNews?: number;
}

export interface UserState {
  account: UserAccount;
  /** a login request is running (login screens) */
  isLogging: boolean;
}

const initialState: UserState = {
  account: {
    userId: "",
    userName: "",
    email: "",
    permissions: [],
  },
  isLogging: false,
};

const userSlice = createSlice({
  name: "user",
  initialState,
  reducers: {
    logout() {
      return initialState;
    },
    setLoginStart(state) {
      state.isLogging = true;
    },
    setCurrentUser(state, action: PayloadAction<Partial<UserAccount>>) {
      state.isLogging = false;
      state.account = { ...state.account, ...action.payload };
    },
    setAccountField(state, action: PayloadAction<Partial<UserAccount>>) {
      state.account = { ...state.account, ...action.payload };
    },
  },
});

export const { logout, setLoginStart, setCurrentUser, setAccountField } =
  userSlice.actions;

/**
 * The legacy duck also persisted `keepMeLogged` and `isLogged`, which nothing
 * reads (and blacklisted `save`, dropped too in case an entry kept it). Drop
 * them from the `persist:user` entry so they are not merged back into the
 * state on rehydration.
 */
const migrations: MigrationManifest = {
  0: (persisted) =>
    persisted
      ? (omit(persisted, [
          "keepMeLogged",
          "isLogged",
          "save",
        ]) as PersistedState)
      : persisted,
};

export const userReducer = persistReducer<UserState>(
  {
    storage,
    key: "user",
    version: 0,
    blacklist: ["isLogging"],
    stateReconciler: autoMergeLevel2,
    migrate: createMigrate(migrations, { debug: false }),
  },
  userSlice.reducer,
);
