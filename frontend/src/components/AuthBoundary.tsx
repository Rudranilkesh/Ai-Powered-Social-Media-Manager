import { ClerkFailed, ClerkLoaded, ClerkLoading } from "@clerk/react";
import type { ReactNode } from "react";
import AuthStatus from "./AuthStatus";

export default function AuthBoundary({ children }: { children: ReactNode }) {
  return (
    <>
      <ClerkFailed>
        <AuthStatus
          error
          title="Sign-in couldn't load"
          description="Check your connection and reload to try again."
          onRetry={() => window.location.reload()}
        />
      </ClerkFailed>
      <ClerkLoading><AuthStatus /></ClerkLoading>
      <ClerkLoaded>{children}</ClerkLoaded>
    </>
  );
}
