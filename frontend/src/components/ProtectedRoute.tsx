import { RedirectToSignIn, useAuth } from "@clerk/react";
import { Outlet } from "react-router-dom";
import AuthStatus from "./AuthStatus";

export default function ProtectedRoute() {
  const { isLoaded, isSignedIn } = useAuth({ treatPendingAsSignedOut: true });

  if (!isLoaded) return <AuthStatus />;
  if (!isSignedIn) return <RedirectToSignIn />;

  // This guards the SPA UI. Backend endpoints must also verify Clerk sessions.
  return <Outlet />;
}
