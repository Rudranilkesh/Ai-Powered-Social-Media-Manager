import { screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import App from "../src/App";
import { createApi, renderWorkspace } from "./helpers/workspace";

vi.mock("@clerk/react", () => ({
    useAuth: () => ({ isLoaded: true, isSignedIn: true }),
    useUser: () => ({ user: { fullName: "Test User" } }),
    ClerkLoaded: ({ children }: { children: React.ReactNode }) => children,
    ClerkLoading: () => null,
    ClerkFailed: () => null,
    RedirectToSignIn: () => null,
    SignIn: () => <h2>Sign-in form</h2>,
    SignUp: () => <h2>Sign-up form</h2>,
}));

const routes: [string, string | RegExp][] = [
    ["/", /Schedule smarter/],
    ["/login", "Sign-in form"],
    ["/signup", "Sign-up form"],
    ["/billing", "Plans & billing"],
    ["/dashboard", /Welcome back/],
    ["/accounts", "Connected Accounts"],
    ["/compose", "Compose Post"],
    ["/drafts", "Compose Post"],
    ["/scheduler", "Scheduler"],
    ["/ai-composer", "AI Studio"],
    ["/insights", "Post performance"],
];

test.each(routes)("%s renders its expected page through the app router", async (path, heading) => {
    const { api } = createApi({
        "GET /accounts": () => [],
        "GET /posts": () => [],
        "GET /posts/media": () => [],
        "GET /posts/generations": () => [],
        "GET /dashboard": () => ({
            stats: { scheduled: 0, published: 0, failed: 0, connectedAccounts: 0, generations: 0 },
            activities: [],
        }),
    });
    renderWorkspace(<App />, api, path);
    expect(await screen.findByRole("heading", { name: heading })).toBeTruthy();
});
