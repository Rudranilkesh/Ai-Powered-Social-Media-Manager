import { createContext, useContext } from "react";
import type { AxiosInstance } from "axios";

export interface User { _id: string; name: string; email: string }
export interface AuthError { code?: string; message: string }
export interface AuthContextType {
    user: User | null;
    isLoading: boolean;
    isAuthenticated: boolean;
    error: AuthError | null;
    api: AxiosInstance;
    getToken: () => Promise<string | null>;
    refreshUser: () => void;
    logout: () => Promise<void>;
    linkAccount: (password: string) => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
export function useAuthContext() {
    const context = useContext(AuthContext);
    if (!context) throw new Error("useAuthContext must be used inside AuthProvider");
    return context;
}
