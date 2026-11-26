import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import type { InternalAxiosRequestConfig } from "axios";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { createAuthenticatedApi } from "../../src/api/axios";
import { AuthContext } from "../../src/context/auth-context";
import AppToaster from "../../src/components/AppToaster";

type Handler = (config: InternalAxiosRequestConfig) => unknown | Promise<unknown>;
const clients: QueryClient[] = [];
export const connectedAccount = { _id: "account-a", platform: "twitter", handle: "@test", status: "connected", zernioAccountId: "provider-a" };
export function createApi(handlers: Record<string, Handler>) {
    const api = createAuthenticatedApi(async () => "test-session", "/api", "http://localhost:5173");
    const requests: { method: string; path: string; config: InternalAxiosRequestConfig }[] = [];
    api.defaults.adapter = async config => {
        const path = new URL(api.getUri(config)).pathname.replace(/^\/api/, "");
        const method = config.method!.toUpperCase();
        requests.push({ method, path, config });
        const handler = handlers[`${method} ${path}`];
        if (!handler) throw new Error(`Unexpected API request: ${method} ${path}`);
        const data = await handler(config);
        if (data instanceof ReadableStream) return { data, status: 200, statusText: "OK", headers: { "content-type": "application/x-ndjson" }, config };
        return { data: data === undefined ? null : JSON.parse(JSON.stringify(data)), status: 200, statusText: "OK", headers: { "content-type": "application/json" }, config };
    };
    return { api, requests };
}
export function apiFailure(status: number, message: string): never {
    throw new AxiosError("Request failed", "ERR_BAD_RESPONSE", undefined, undefined, { status, data: { message }, statusText: "Failed", headers: {}, config: {} as InternalAxiosRequestConfig });
}
export function renderWorkspace(element: ReactNode, api: ReturnType<typeof createApi>["api"], route = "/") {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0, gcTime: 0 }, mutations: { retry: false } } });
    clients.push(client);
    return { client, ...render(<AuthContext.Provider value={{ user: { _id: "user-a", name: "Test User", email: "test@example.com" }, api, isLoading: false, isAuthenticated: true, error: null,
        getToken: async () => "test-session", refreshUser() {}, logout: async () => {}, linkAccount: async () => {} }}>
        <QueryClientProvider client={client}><MemoryRouter initialEntries={[route]}>{element}<AppToaster /></MemoryRouter></QueryClientProvider>
    </AuthContext.Provider>) };
}

beforeEach(() => {
    toast.remove();
    for (const name of ["showModal", "close"]) {
        if (typeof Reflect.get(HTMLDialogElement.prototype, name) !== "function") Object.defineProperty(HTMLDialogElement.prototype, name, { value() {}, writable: true, configurable: true });
    }
    for (const name of ["createObjectURL", "revokeObjectURL"]) {
        if (typeof Reflect.get(URL, name) !== "function") Object.defineProperty(URL, name, { value() {}, writable: true, configurable: true });
    }
    vi.stubGlobal("matchMedia", () => ({ matches: true, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
    vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(function () { this.open = true; });
    vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function () { this.open = false; });
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test-preview");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});
afterEach(async () => {
    cleanup(); toast.remove();
    await Promise.all(clients.map(client => client.cancelQueries()));
    clients.splice(0).forEach(client => client.clear());
    vi.unstubAllGlobals();
});
