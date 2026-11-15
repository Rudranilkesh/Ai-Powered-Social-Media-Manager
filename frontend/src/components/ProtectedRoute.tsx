import { RedirectToSignIn, useAuth } from "@clerk/react";
import { Outlet } from "react-router-dom";
import AuthStatus from "./AuthStatus";
import AuthBoundary from "./AuthBoundary";

export default function ProtectedRoute() {
  const { isLoaded, isSignedIn } = useAuth({ treatPendingAsSignedOut: true });

  // This guards the SPA UI. Backend endpoints must also verify Clerk sessions.
  const content = !isLoaded ? <AuthStatus /> : isSignedIn ? <Outlet /> : <RedirectToSignIn />;
  return <AuthBoundary>{content}</AuthBoundary>;
}
