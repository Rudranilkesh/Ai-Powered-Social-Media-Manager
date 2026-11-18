import { RedirectToSignIn, useAuth } from "@clerk/react";
import { Outlet } from "react-router-dom";
import AuthStatus from "./AuthStatus";
import AuthBoundary from "./AuthBoundary";
import { useAuthContext } from "../context/auth-context";
import LinkAccount from "./LinkAccount";
import { useState } from "react";

export default function ProtectedRoute() {
  const { isLoaded, isSignedIn } = useAuth({ treatPendingAsSignedOut: true });
  const account = useAuthContext();
  const [signOutFailed, setSignOutFailed] = useState(false);

  // This guards the SPA UI. The API separately verifies the Clerk session and record ownership.
  let content = <AuthStatus />;
  if (isLoaded && !isSignedIn) content = <RedirectToSignIn />;
  else if (isLoaded && isSignedIn && !account.isLoading) {
    if (account.error?.code === "ACCOUNT_LINK_REQUIRED") content = <LinkAccount />;
    else if (account.error) content = <AuthStatus
      error
      title="Unable to open your workspace"
      description={signOutFailed ? "Unable to sign out. Please try again." : account.error.message}
      onRetry={() => { setSignOutFailed(false); account.refreshUser(); }}
      onSignOut={() => { void account.logout().catch(() => setSignOutFailed(true)); }}
    />;
    else if (account.isAuthenticated) content = <Outlet />;
  }
  return <AuthBoundary>{content}</AuthBoundary>;
}
