import { useAuth, useClerk } from "@clerk/react";
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { createAuthenticatedApi } from "../api/axios";
import { AuthContext } from "./auth-context";
import type { AuthError, User } from "./auth-context";

function accountError(error: unknown): AuthError {
    if (axios.isAxiosError(error)) {
        const code = error.response?.data?.code;
        if (code === "ACCOUNT_LINK_REQUIRED") return { code, message: "Link your existing SocialSync AI account to keep your posts and connected accounts." };
        if (code === "EMAIL_VERIFICATION_REQUIRED") return { code, message: "Verify your primary email in Clerk, then retry." };
        if (error.response?.status === 401) return { message: "Your session could not be verified. Sign out and sign in again." };
    }
    return { message: "We couldn't connect to your account. Check that the backend is running and try again." };
}

type AccountResult = { sessionId: string; attempt: number; user: User | null; error: AuthError | null };

function readUser(data: unknown): User {
    if (!data || typeof data !== "object" || !("_id" in data) || !("name" in data) || !("email" in data) ||
        typeof data._id !== "string" || !data._id.trim() || typeof data.name !== "string" || typeof data.email !== "string") {
        throw new Error("Invalid account response");
    }
    return { _id: data._id, name: data.name, email: data.email };
}

export function AuthProvider({ children }: { children: ReactNode }) {
    const { isLoaded, isSignedIn, sessionId, getToken, signOut } = useAuth({ treatPendingAsSignedOut: true });
    const clerk = useClerk();
    const [result, setResult] = useState<AccountResult | null>(null);
    const [attempt, setAttempt] = useState(0);
    const api = useMemo(() => createAuthenticatedApi(async () => {
        if (!sessionId || clerk.session?.id !== sessionId) return null;
        const token = await getToken();
        return clerk.session?.id === sessionId ? token : null;
    }), [clerk, getToken, sessionId]);

    useEffect(() => {
        // Discard credentials from the old demo/JWT flow. Clerk manages the session.
        try { localStorage.removeItem("token"); localStorage.removeItem("user"); } catch { /* Storage may be disabled. */ }
    }, []);

    useEffect(() => {
        if (!isLoaded || !isSignedIn || !sessionId) return;
        const controller = new AbortController();
        api.get<unknown>("/auth/me", { signal: controller.signal }).then(({ data }) => {
            if (!controller.signal.aborted) setResult({ sessionId, attempt, user: readUser(data), error: null });
        }).catch((error: unknown) => {
            if (!controller.signal.aborted) setResult({ sessionId, attempt, user: null, error: accountError(error) });
        });
        return () => controller.abort();
    }, [api, isLoaded, isSignedIn, sessionId, attempt]);

    const current = isSignedIn && result?.sessionId === sessionId && result.attempt === attempt ? result : null;
    const value = {
        user: current?.user ?? null,
        isLoading: !isLoaded || Boolean(isSignedIn && !current),
        isAuthenticated: Boolean(isSignedIn && current?.user),
        error: current?.error ?? null,
        api,
        getToken,
        refreshUser: () => setAttempt(value => value + 1),
        logout: () => toast.promise(async () => { await signOut({ redirectUrl: "/" }); }, {
            loading: "Signing out...",
            success: "Signed out.",
            error: "Unable to sign out. Please try again.",
        }, { id: "auth-signout" }),
        linkAccount: async (password: string) => {
            if (!sessionId || !isSignedIn) throw new Error("Sign in to continue.");
            await toast.promise(async () => {
                const { data } = await api.post<unknown>("/auth/link", { password });
                setResult({ sessionId, attempt, user: readUser(data), error: null });
            }, {
                loading: "Linking your account...",
                success: "Your existing account is linked.",
                error: (error: unknown) => axios.isAxiosError(error) && error.response?.status === 429
                    ? "Too many linking attempts. Please try again in 15 minutes."
                    : "Unable to link your account. Check your existing password and try again.",
            }, { id: "auth-link" });
        },
    };
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
