import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { StrictMode } from "react";
import { AuthProvider } from "../src/context/AuthContext";
import { useAuthContext } from "../src/context/auth-context";
import toast from "react-hot-toast";
import AppToaster from "../src/components/AppToaster";

const mocks = vi.hoisted(() => ({
    auth: { isLoaded: true, isSignedIn: true, sessionId: "session-a", getToken: vi.fn(), signOut: vi.fn() },
    clerk: { session: { id: "session-a" } },
    requests: [] as { signal: AbortSignal; resolve: (value: unknown) => void; reject: (error: unknown) => void }[],
    post: vi.fn(),
    tokenGetters: [] as (() => Promise<string | null>)[],
}));
vi.mock("@clerk/react", () => ({ useAuth: () => mocks.auth, useClerk: () => mocks.clerk }));
vi.mock("../src/api/axios", () => ({
    createAuthenticatedApi: (getToken: () => Promise<string | null>) => {
        mocks.tokenGetters.push(getToken);
        return { get: (_url: string, config: { signal: AbortSignal }) => new Promise((resolve, reject) => mocks.requests.push({ signal: config.signal, resolve, reject })), post: mocks.post };
    },
}));

function Probe() {
    const auth = useAuthContext();
    return <>
        <p data-testid="status">{auth.isLoading ? "loading" : auth.isAuthenticated ? auth.user?.name : "signed-out"}</p>
        <p data-testid="error">{auth.error?.message}</p>
        <button onClick={auth.refreshUser}>Retry</button>
        <button onClick={() => { void auth.linkAccount("old-password"); }}>Link</button>
        <button onClick={() => { void auth.logout().catch(() => {}); }}>Sign out</button>
    </>;
}
const tree = () => <AuthProvider><Probe /></AuthProvider>;
beforeEach(() => {
    mocks.requests.length = 0; mocks.tokenGetters.length = 0;
    Object.assign(mocks.auth, { isLoaded: true, isSignedIn: true, sessionId: "session-a" });
    mocks.clerk.session = { id: "session-a" };
    mocks.auth.getToken.mockReset().mockResolvedValue("test-session-token");
    mocks.auth.signOut.mockReset();
    mocks.post.mockReset();
    localStorage.clear();
    toast.remove();
    vi.stubGlobal("matchMedia", () => ({ matches: true, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => { cleanup(); toast.remove(); vi.unstubAllGlobals(); });

it("loads the backend user and removes old local JWT credentials", async () => {
    localStorage.setItem("token", "old-jwt"); localStorage.setItem("user", "old-user");
    render(tree());
    expect(screen.getByTestId("status").textContent).toBe("loading");
    await act(async () => mocks.requests[0].resolve({ data: { _id: "mongo-a", name: "Alice", email: "a@example.com" } }));
    expect(screen.getByTestId("status").textContent).toBe("Alice");
    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("user")).toBeNull();
});

it("does not contact the backend until Clerk has an authenticated session", () => {
    mocks.auth.isLoaded = false; mocks.auth.isSignedIn = false;
    const view = render(tree());
    expect(mocks.requests).toHaveLength(0);
    mocks.auth.isLoaded = true;
    view.rerender(tree());
    expect(screen.getByTestId("status").textContent).toBe("signed-out");
    expect(mocks.requests).toHaveLength(0);
});

it("shows a backend error and retries without signing the user out", async () => {
    render(tree());
    await act(async () => mocks.requests[0].reject(new Error("offline")));
    expect(screen.getByTestId("error").textContent).toContain("couldn't connect");
    fireEvent.click(screen.getByText("Retry"));
    expect(screen.getByTestId("status").textContent).toBe("loading");
    await act(async () => mocks.requests[1].resolve({ data: { _id: "mongo-a", name: "Alice", email: "a@example.com" } }));
    expect(screen.getByTestId("status").textContent).toBe("Alice");
});

it("ignores stale responses and tokens when the active Clerk session changes", async () => {
    const view = render(tree());
    const oldGetter = mocks.tokenGetters[0];
    mocks.auth.sessionId = "session-b"; mocks.clerk.session.id = "session-b";
    view.rerender(tree());
    expect(mocks.requests[0].signal.aborted).toBe(true);
    await act(async () => mocks.requests[0].resolve({ data: { _id: "mongo-a", name: "Alice" } }));
    expect(screen.getByTestId("status").textContent).toBe("loading");
    expect(await oldGetter()).toBeNull();
    await act(async () => mocks.requests[1].resolve({ data: { _id: "mongo-b", name: "Bob", email: "bob@example.com" } }));
    expect(screen.getByTestId("status").textContent).toBe("Bob");
    mocks.auth.isSignedIn = false;
    view.rerender(tree());
    expect(screen.getByTestId("status").textContent).toBe("signed-out");
});

it("cancels the first StrictMode request and all requests on unmount", () => {
    const view = render(<StrictMode>{tree()}</StrictMode>);
    expect(mocks.requests[0].signal.aborted).toBe(true);
    view.unmount();
    expect(mocks.requests.every(request => request.signal.aborted)).toBe(true);
});

it("shows the linking state and uses the existing workspace returned by the backend", async () => {
    render(tree());
    await act(async () => mocks.requests[0].reject({ isAxiosError: true, response: { status: 409, data: { code: "ACCOUNT_LINK_REQUIRED" } } }));
    expect(screen.getByTestId("error").textContent).toContain("Link your existing");
    mocks.post.mockResolvedValue({ data: { _id: "original-id", name: "Original workspace", email: "test@example.com" } });
    await act(async () => fireEvent.click(screen.getByText("Link")));
    expect(mocks.post).toHaveBeenCalledWith("/auth/link", { password: "old-password" });
    expect(screen.getByTestId("status").textContent).toBe("Original workspace");
});

it("discards a token if the user changes accounts while Clerk obtains it", async () => {
    let resolveToken: (value: string) => void = () => {};
    mocks.auth.getToken.mockImplementation(() => new Promise(resolve => { resolveToken = resolve; }));
    render(tree());
    const pending = mocks.tokenGetters[0]();
    mocks.clerk.session.id = "session-b";
    resolveToken("token-from-prior-session");
    expect(await pending).toBeNull();
});

it("rejects a successful HTTP response that does not contain a backend user", async () => {
    render(tree());
    await act(async () => mocks.requests[0].resolve({ data: "<html>unexpected proxy response</html>" }));
    expect(screen.getByTestId("status").textContent).toBe("signed-out");
    expect(screen.getByTestId("error").textContent).toContain("couldn't connect");
});

it("updates sign-out feedback after Clerk actually completes", async () => {
    let finish: () => void = () => {};
    mocks.auth.signOut.mockReturnValue(new Promise<void>(resolve => { finish = resolve; }));
    render(<AuthProvider><Probe /><AppToaster /></AuthProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(screen.getByText("Signing out...")).toBeTruthy();
    expect(screen.queryByText("Signed out.")).toBeNull();
    await act(async () => { finish(); });
    expect(screen.queryByText("Signing out...")).toBeNull();
    expect(screen.getByText("Signed out.")).toBeTruthy();
});

it("shows a safe sign-out error and never a success when Clerk rejects", async () => {
    mocks.auth.signOut.mockRejectedValue(new Error("private provider details"));
    render(<AuthProvider><Probe /><AppToaster /></AuthProvider>);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Sign out" })));
    expect(screen.getByText("Unable to sign out. Please try again.")).toBeTruthy();
    expect(screen.queryByText("Signed out.")).toBeNull();
    expect(screen.queryByText("private provider details")).toBeNull();
});
