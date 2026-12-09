import { isEmpty } from "lodash";

import api from "services/api";
import appInfo from "utils/appInfo";
import { errorHandler } from "utils";
import { segmentsFetchListSuccess } from "features/segments/SegmentsSlice";
import {
  logout as userLogout,
  setLoginStart as userSetLoginStart,
  setCurrentUser as userSetCurrentUser,
} from "features/user/UserSlice";
import { Creators as AuthCreators } from "./index";
import {
  setConfig as appSetConfig,
  setCurrentVersion as appSetCurrentVersion,
  resetScreeningListFilter as appResetScreeningListFilter,
} from "features/app/AppSlice";
import { resetReduxState } from "../reset";
import {
  setSavedPreferences,
  reset as resetPreferences,
} from "features/preferences/PreferencesSlice";
import { fetchPendingActionTickets } from "src/features/support/SupportSlice";
import { setNotifications } from "features/notifications/NotificationsSlice";
import { setStorageItem, removeStorageItem } from "utils/storage";
import { lockPatientCache, startSession } from "services/patientCacheKey";

const { authSetErrorIdentify, authDelIdentify } = AuthCreators;

export const oauthLoginThunk = (params) => async (dispatch) => {
  return new Promise(async (resolve, reject) => {
    resetReduxState(dispatch);
    dispatch(userSetLoginStart());

    const { data, error } = await api
      .authenticateOAuth(params)
      .catch(errorHandler);

    if (!isEmpty(error)) {
      dispatch(userLogout());
      dispatch(authSetErrorIdentify(error, error.message));
      reject(error);
      return;
    }

    setUser(data.data, dispatch);
    resolve(data.data);
  });
};

// keepMeLogged (the login checkbox) is only kept out of the request
export const loginThunk =
  ({ keepMeLogged: _keepMeLogged, ...userIndentify }) =>
  async (dispatch) => {
    return new Promise(async (resolve, reject) => {
      resetReduxState(dispatch);
      dispatch(userSetLoginStart());

      const { data, error } = await api
        .authenticate(userIndentify)
        .catch(errorHandler);

      if (!isEmpty(error)) {
        dispatch(userLogout());
        dispatch(authSetErrorIdentify(error, error.message));
        reject(error);
        return;
      }

      setUser(data, dispatch);

      resolve(data);
    });
  };

export const logoutThunk = () => {
  return (dispatch) => {
    return new Promise(async (resolve) => {
      removeStorageItem("ac1");
      removeStorageItem("ac2");
      // names and key leave the memory; the encrypted cache stays on disk
      lockPatientCache();

      dispatch(userLogout());
      dispatch(authDelIdentify());

      resolve();
    });
  };
};

export const setUser = (userData, dispatch) => {
  const {
    userId,
    userName,
    email,
    schema,
    roles,
    features,
    userFeatures,
    permissions,
    nameUrl,
    multipleNameUrl,
    nameHeaders,
    getnameType,
    apiKey,
    notifications,
    proxy,
    segments,
    logoutUrl,
    integrationStatus,
    signature,
    onboardingStatus,
    training,
    recentNews,
    namesCacheKey,
    ...identify
  } = userData;
  const user = {
    userId,
    userName,
    email,
    schema,
    roles,
    nameUrl,
    multipleNameUrl,
    proxy,
    nameHeaders,
    getnameType,
    apiKey,
    permissions,
    signature,
    onboardingStatus,
    training,
    // published news from the last days, for the menu badge (login only)
    recentNews: recentNews ?? 0,
  };

  setStorageItem("schema", schema);
  if (userData.oauth) {
    setStorageItem("oauth", "active");
  } else {
    removeStorageItem("oauth");
  }

  setStorageItem("maintainer", permissions.includes("MAINTAINER"));

  setStorageItem("ac1", identify.access_token.substring(0, 10));
  setStorageItem("ac2", identify.access_token.substring(10));
  // the key of the names cache comes with the login and stays in memory:
  // never in the store, which is persisted. The names of another user or
  // schema leave the memory here, in this tab and in the others
  startSession(namesCacheKey);

  user.features = [...features, ...userFeatures];
  // the schema's own, for what a user feature must not turn on
  user.schemaFeatures = [...features];
  appInfo.apiKey = apiKey;

  if (userData.preferences) {
    dispatch(setSavedPreferences(userData.preferences));
  } else {
    dispatch(resetPreferences());
  }

  dispatch(segmentsFetchListSuccess(segments));
  dispatch(appSetCurrentVersion(appInfo.version));
  dispatch(userSetCurrentUser(user));
  dispatch(
    appSetConfig({
      nameUrl,
      multipleNameUrl,
      apiKey,
      nameHeaders,
      getnameType,
      proxy,
      logoutUrl,
      integrationStatus,
    }),
  );
  dispatch(setNotifications(notifications ?? []));

  // reset filters
  if (permissions.includes("MAINTAINER")) {
    console.log("Resetting screening list filters for maintainer user");
    dispatch(appResetScreeningListFilter({}));
  }

  // check for pending tickets
  dispatch(fetchPendingActionTickets());
};
