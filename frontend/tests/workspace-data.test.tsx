import { StrictMode } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { AuthContext } from "../src/context/auth-context";
import type { AuthContextType } from "../src/context/auth-context";
import ApiQueryProvider from "../src/components/ApiQueryProvider";
import { usePosts } from "../src/api/queries";
import Dashboard from "../src/pages/Dashboard";
import Hero from "../src/components/Home/Hero";
import Billing from "../src/pages/Billing";
import { apiFailure, createApi, renderWorkspace } from "./helpers/workspace";

const overview = { stats: { scheduled: 7, published: 14, connectedAccounts: 2, generations: 19, failed: 1 },
    activities: [{ _id: "activity-real", actionType: "POST_SCHEDULED", description: "Saved caption scheduled for Twitter.", createdAt: "2026-11-18T10:00:00Z" }] };

it("renders dashboard counts and activity from the authenticated API", async () => {
    const { api } = createApi({ "GET /dashboard": () => overview });
    renderWorkspace(<Dashboard />, api);
    await screen.findByText("Saved caption scheduled for Twitter.");
    for (const value of ["7", "14", "2", "19"]) expect(screen.getByText(value)).toBeTruthy();
    expect(screen.getByText(/1 post needs attention/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Connected Accounts" }).getAttribute("href")).toBe("/accounts");
});

it("retains the last dashboard on refresh failure and offers a retry", async () => {
    let failed = false;
    const { api } = createApi({ "GET /dashboard": () => failed ? apiFailure(500, "private database details") : overview });
    renderWorkspace(<Dashboard />, api);
    await screen.findByText("Saved caption scheduled for Twitter.");
    failed = true;
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await screen.findByText("Unable to refresh. Showing the last loaded dashboard.");
    expect(screen.getByText("Saved caption scheduled for Twitter.")).toBeTruthy();
    expect(screen.queryByText("private database details")).toBeNull();
    expect(screen.getByRole("button", { name: /Try again/ })).toBeTruthy();
});

it("shows real account data in the landing preview with no sample activity", async () => {
    const { api } = createApi({ "GET /dashboard": () => overview });
    renderWorkspace(<Hero />, api);
    await screen.findByText("Saved caption scheduled for Twitter.");
    expect(screen.getByText("14")).toBeTruthy();
    expect(screen.queryByText("AI replied to 3 comments")).toBeNull();
    expect(screen.getByRole("link", { name: /Open dashboard/ }).getAttribute("href")).toBe("/dashboard");
});

it("billing previews select planned options without sending payment requests", async () => {
    const { api, requests } = createApi({});
    renderWorkspace(<Billing />, api, "/billing?plan=pro");
    expect(screen.getByRole("heading", { name: "Pro preview" })).toBeTruthy();
    expect((screen.getByRole("button", { name: "Checkout unavailable" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/No payments, trials, or subscription changes/)).toBeTruthy();
    expect(requests).toHaveLength(0);
});

const context = (id: string | null, api: AuthContextType["api"]): AuthContextType => ({
    user: id ? { _id: id, name: id, email: id + "@example.com" } : null, api,
    isLoading: false, isAuthenticated: Boolean(id), error: null,
    getToken: async () => "test-session", refreshUser() {}, logout: async () => {}, linkAccount: async () => {},
});
function PostsProbe() {
    const posts = usePosts();
    return <div>{posts.data?.map(post => <p key={post._id}>{post.content}</p>) ?? "Loading records"}</div>;
}
function Session({ id, api }: { id: string | null; api: AuthContextType["api"] }) {
    return <StrictMode><AuthContext.Provider value={context(id, api)}><ApiQueryProvider><PostsProbe /></ApiQueryProvider></AuthContext.Provider></StrictMode>;
}
it("loads real data through the session query provider under React StrictMode", async () => {
    const { api } = createApi({ "GET /posts": () => [{ _id: "post-a", content: "Owned by user A", scheduledfor: "2099-01-01", status: "scheduled", platforms: ["twitter"] }] });
    render(<Session id="user-a" api={api} />);
    await screen.findByText("Owned by user A");
});
it("clears the visible workspace across user changes and ignores late old-user requests", async () => {
    let finish: (value: unknown) => void = () => {};
    const delayed = new Promise(resolve => { finish = resolve; });
    const a = createApi({ "GET /posts": () => delayed });
    const b = createApi({ "GET /posts": () => [{ _id: "post-b", content: "Owned by user B", scheduledfor: "2099-01-01", status: "scheduled", platforms: ["twitter"] }] });
    const view = render(<Session id="user-a" api={a.api} />);
    await waitFor(() => expect(a.requests.length).toBeGreaterThan(0));
    view.rerender(<Session id="user-b" api={b.api} />);
    await screen.findByText("Owned by user B");
    await act(async () => { finish([{ _id: "post-a", content: "Private user A data" }]); });
    expect(screen.queryByText("Private user A data")).toBeNull();
    expect(a.requests.every(request => request.config.signal?.aborted)).toBe(true);
    view.rerender(<Session id={null} api={b.api} />);
    expect(screen.queryByText("Owned by user B")).toBeNull();
});
