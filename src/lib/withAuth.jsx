import React, { useEffect } from "react";
import { connect } from "react-redux";
import { bindActionCreators } from "redux";
import { Navigate } from "react-router-dom";

import { logoutThunk } from "store/ducks/auth/thunk";
import hospital from "services/hospital";
import appInfo from "utils/appInfo";
import { getStorageItem } from "utils/storage";

const noop = () => {};

const AuthHandler = ({
  logout,
  isLoginPage,
  isLogoutPage,
  isPublicPage,
  currentVersion,
  component: Component,
  ...props
}) => {
  const isLogged = getStorageItem("ac1") != null;

  // Opens the stored patient names cache as soon as there is a session, so
  // the names are there by the time a screen reads them. After every render,
  // not once: a login or a schema switch may keep this component mounted, and
  // the call is a no-op while the cache of the session is open.
  useEffect(() => {
    if (isLogged && !isLoginPage && !isLogoutPage && !isPublicPage) {
      hospital.unlockPatientCache();
    }
  });

  if (!isLoginPage && !isLogoutPage && !isPublicPage && !isLogged) {
    const schema = getStorageItem("schema");
    const oauth = getStorageItem("oauth");
    const maintainer = getStorageItem("maintainer");

    if (schema && oauth) {
      if (maintainer === "true") {
        return <Navigate to={`/login/noharm`} />;
      }

      return <Navigate to={`/login/${schema}`} />;
    }

    return <Navigate to="/login" />;
  }

  if (currentVersion !== appInfo.version && isLogged) {
    logout({ preventDefault: noop });
    return <Navigate to="/login" />;
  }

  try {
    if (window.cwr) {
      window.cwr("addSessionAttributes", {
        schema: getStorageItem("schema"),
      });
    }
  } catch {
    console.error("cwr set schema error");
  }

  return <Component {...props} />;
};

const mapStateToProps = ({ user, session, app }) => ({
  user,
  session,
  currentVersion: app.currentVersion,
});
const mapDispatchToProps = (dispatch) =>
  bindActionCreators(
    {
      logout: logoutThunk,
    },
    dispatch
  );

const Auth = connect(mapStateToProps, mapDispatchToProps)(AuthHandler);

const AuthConnected = (props = {}) => <Auth {...props} />;

export default AuthConnected;
