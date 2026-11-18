import { describe, expect, it, vi } from "vitest";
import { createAuthenticatedApi } from "../src/api/axios";

describe("Clerk API client", () => {
    it("gets a current token for each request and supports the backend /api prefix", async () => {
        const getToken = vi.fn().mockResolvedValueOnce("first-session-token").mockResolvedValueOnce("refreshed-session-token");
        const api = createAuthenticatedApi(getToken, "http://localhost:5000", "http://localhost:5173");
        const authorization: unknown[] = [];
        api.defaults.adapter = async config => {
            authorization.push(config.headers.get("Authorization"));
            expect(config.withCredentials).toBe(false);
            return { data: {}, status: 200, statusText: "OK", headers: {}, config };
        };
        expect(api.defaults.baseURL).toBe("http://localhost:5000/api");
        await api.get("/auth/me");
        await api.get("/posts");
        expect(authorization).toEqual(["Bearer first-session-token", "Bearer refreshed-session-token"]);
        expect(getToken).toHaveBeenCalledTimes(2);
    });

    for (const path of ["https://attacker.example/steal", "//attacker.example/steal", "/../outside", "/%2e%2e/outside", "http://localhost:5000/api-other/posts"]) {
        it(`never sends a token outside the configured API: ${path}`, async () => {
            const getToken = vi.fn().mockResolvedValue("private-token");
            const api = createAuthenticatedApi(getToken, "http://localhost:5000/api", "http://localhost:5173");
            const network = vi.fn();
            api.defaults.adapter = network;
            await expect(api.get(path)).rejects.toThrow();
            expect(getToken).not.toHaveBeenCalled();
            expect(network).not.toHaveBeenCalled();
        });
    }

    it("rejects a request-specific override to another API host", async () => {
        const getToken = vi.fn().mockResolvedValue("private-token");
        const api = createAuthenticatedApi(getToken, "/api", "http://localhost:5173");
        await expect(api.get("/posts", { baseURL: "https://attacker.example/api" })).rejects.toThrow();
        expect(getToken).not.toHaveBeenCalled();
    });

    it("does not send requests after Clerk stops providing a session", async () => {
        const api = createAuthenticatedApi(async () => null, "/api", "http://localhost:5173");
        const network = vi.fn();
        api.defaults.adapter = network;
        await expect(api.get("/auth/me")).rejects.toThrow("Sign in");
        expect(network).not.toHaveBeenCalled();
    });

    it("requires HTTPS for a remote backend", () => {
        expect(() => createAuthenticatedApi(async () => "token", "http://api.example.com/api", "http://localhost:5173")).toThrow("HTTPS");
    });
});
