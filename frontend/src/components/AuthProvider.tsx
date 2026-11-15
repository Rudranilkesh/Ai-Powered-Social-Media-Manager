import { ClerkProvider } from "@clerk/react";
import type { ComponentProps, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import AuthStatus from "./AuthStatus";

const appearance = {
  cssLayerName: "clerk",
  variables: {
    colorPrimary: "var(--color-brand)",
    colorPrimaryForeground: "var(--color-on-brand)",
    colorBackground: "var(--color-surface)",
    colorForeground: "var(--color-ink)",
    colorMuted: "var(--color-canvas)",
    colorMutedForeground: "var(--color-ink-muted)",
    colorInput: "var(--color-canvas)",
    colorInputForeground: "var(--color-ink)",
    colorBorder: "var(--color-line)",
    colorRing: "var(--color-brand)",
    colorDanger: "var(--color-negative)",
    fontFamily: "var(--font-sans)",
    borderRadius: "1rem",
  },
  elements: {
    rootBox: "w-full",
    cardBox: "w-full rounded-2xl border border-line shadow-sm",
    card: "bg-surface shadow-none",
    headerTitle: "text-ink",
    headerSubtitle: "text-ink-muted",
    formFieldInput: "rounded-full border-line bg-canvas text-ink placeholder:text-ink-muted",
    formButtonPrimary: "rounded-full bg-brand text-on-brand hover:bg-brand-hover",
    footerActionLink: "text-brand hover:text-brand-hover",
    socialButtonsBlockButton: "rounded-full border-line text-ink hover:bg-canvas",
    footer: "bg-canvas/50",
  },
} satisfies NonNullable<ComponentProps<typeof ClerkProvider>["appearance"]>;

export default function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY?.trim();

  if (!publishableKey || !/^pk_(test|live)_/.test(publishableKey)) {
    return <AuthStatus error title="Sign-in is unavailable" description="Authentication has not been configured for this app." />;
  }

  return (
    <ClerkProvider
      publishableKey={publishableKey}
      routerPush={(to) => navigate(to)}
      routerReplace={(to) => navigate(to, { replace: true })}
      signInUrl="/login"
      signUpUrl="/signup"
      signInFallbackRedirectUrl="/dashboard"
      signUpFallbackRedirectUrl="/dashboard"
      afterSignOutUrl="/"
      appearance={appearance}
    >
      {children}
    </ClerkProvider>
  );
}
