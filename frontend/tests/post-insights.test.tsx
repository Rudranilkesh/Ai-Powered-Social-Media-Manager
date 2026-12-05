import { fireEvent, screen, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { expect, test } from "vitest";
import Scheduler from "../src/pages/Scheduler";
import PostInsights from "../src/pages/PostInsights";
import { createApi, renderWorkspace } from "./helpers/workspace";

const date = "2026-10-01T15:00:00.000Z";
const posts = [
    { _id: "shared", status: "published", platforms: ["instagram", "linkedin"], content: "Workshop launch", publishedAt: date, scheduledfor: date },
    { _id: "separate", status: "published", platforms: ["linkedin"], content: "Hiring announcement", publishedAt: date, scheduledfor: date },
    { _id: "scheduled", status: "scheduled", platforms: ["linkedin"], content: "Upcoming only", scheduledfor: date },
];

test("opens a published post from Scheduler and separates provider metrics from missing values", async () => {
    const { api, requests } = createApi({
        "GET /posts": () => [{ ...posts[0], platforms: ["instagram", "linkedin", "facebook", "twitter"] }, ...posts.slice(1)],
        "GET /posts/shared/insights": () => ({ postId: "shared", rows: [
            { id: "ig", platform: "instagram", handle: "workshop", status: "synced", metrics: { views: 100, impressions: 99, likes: 0, shares: 2, reposts: 3 }, url: "https://instagram.com/p/demo" },
            { id: "li", platform: "linkedin", status: "synced", metrics: { impressions: 52, shares: 7 } },
            { id: "fb", platform: "facebook", status: "synced", metrics: { likes: 8, shares: 4 } },
            { id: "x", platform: "twitter", status: "synced", metrics: { impressions: 60, comments: 9, shares: 6 } },
        ] }),
    });
    renderWorkspace(<Routes><Route path="/scheduler" element={<Scheduler />} /><Route path="/insights" element={<PostInsights />} /></Routes>, api, "/scheduler");
    const queue = await screen.findByRole("list", { name: "Published posts" });
    fireEvent.click(within(queue).getAllByRole("link", { name: "View post insights" })[0]);
    const instagram = within(await screen.findByRole("region", { name: "Instagram" }));
    const linkedin = within(screen.getByRole("region", { name: "LinkedIn" }));
    const facebook = within(screen.getByRole("region", { name: "Facebook" }));
    const twitter = within(screen.getByRole("region", { name: "Twitter / X" }));
    expect(instagram.getByText("100")).toBeTruthy();
    expect(instagram.getByText("0")).toBeTruthy();
    expect(instagram.getByRole("link", { name: "View on Instagram" }).getAttribute("href")).toBe("https://instagram.com/p/demo");
    expect(linkedin.getByText("52")).toBeTruthy();
    expect(instagram.queryByText("Impressions")).toBeNull();
    expect(instagram.getByText("Shares").nextElementSibling?.textContent).toBe("2");
    expect(instagram.getByText("Reposts").nextElementSibling?.textContent).toBe("3");
    expect(linkedin.queryByText("Views")).toBeNull();
    expect(linkedin.getByText("Reposts").nextElementSibling?.textContent).toBe("7");
    expect(linkedin.getAllByText("Unavailable").length).toBe(3);
    expect(facebook.getByText("Reactions").nextElementSibling?.textContent).toBe("8");
    expect(facebook.getByText("Shares").nextElementSibling?.textContent).toBe("4");
    expect(twitter.getByText("Replies").nextElementSibling?.textContent).toBe("9");
    expect(twitter.getByText("Reposts").nextElementSibling?.textContent).toBe("Unavailable");
    expect(twitter.getByText("Shares").nextElementSibling?.textContent).toBe("6");
    expect(screen.queryByText("Upcoming only")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Filter by platform/ }));
    fireEvent.click(screen.getByRole("option", { name: "Instagram" }));
    expect(screen.queryByText("Hiring announcement")).toBeNull();
    expect(requests.filter(item => item.path.endsWith("/insights")).map(item => item.path)).toEqual(["/posts/shared/insights"]);
});

test("shows a usable empty state without requesting provider data", async () => {
    const { api, requests } = createApi({ "GET /posts": () => [posts[2]] });
    renderWorkspace(<PostInsights />, api, "/insights");
    await screen.findByText("No published posts yet");
    expect(screen.getByRole("link", { name: "Compose a post" }).getAttribute("href")).toBe("/compose");
    expect(requests.map(item => item.path)).toEqual(["/posts"]);
});

test("moves focus through platform options, closes on Escape or outside click, and resets empty filters", async () => {
    const { api } = createApi({
        "GET /posts": () => posts,
        "GET /posts/shared/insights": () => ({ postId: "shared", rows: [] }),
    });
    renderWorkspace(<PostInsights />, api, "/insights");
    const filter = await screen.findByRole("button", { name: /Filter by platform.*All platforms/ });
    filter.focus();
    fireEvent.keyDown(filter, { key: "ArrowDown" });
    const all = screen.getByRole("option", { name: "All platforms", selected: true });
    expect(document.activeElement).toBe(all);
    fireEvent.keyDown(all, { key: "End" });
    const instagram = screen.getByRole("option", { name: "Instagram" });
    expect(document.activeElement).toBe(instagram);
    fireEvent.keyDown(instagram, { key: "ArrowUp" });
    const facebook = screen.getByRole("option", { name: "Facebook" });
    expect(document.activeElement).toBe(facebook);
    fireEvent.keyDown(facebook, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(filter);
    fireEvent.click(filter);
    fireEvent.pointerDown(screen.getByRole("searchbox", { name: "Search published posts" }));
    expect(screen.queryByRole("listbox")).toBeNull();
    fireEvent.click(filter);
    fireEvent.click(screen.getByRole("option", { name: "Facebook" }));
    expect(document.activeElement).toBe(filter);
    expect(screen.getByRole("button", { name: /Filter by platform.*Facebook/ })).toBe(filter);
    expect(screen.getByText("No posts match these filters.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.queryByText("No posts match these filters.")).toBeNull();
    expect(screen.getByRole("button", { name: /Filter by platform.*All platforms/ })).toBe(filter);
});

test("requests current counts on open and refreshes both posts and insights on demand", async () => {
    let reads = 0;
    const { api, requests } = createApi({
        "GET /posts": () => posts,
        "GET /posts/shared/insights": config => {
            expect(config.params).toEqual({ refresh: true });
            reads++;
            return { postId: "shared", checkedAt: date, rows: [
                { id: "ig", platform: "instagram", status: "synced", metrics: { views: 100 + reads } },
                { id: "li", platform: "linkedin", status: "synced", metrics: { impressions: 52 + reads } },
            ] };
        },
    });
    renderWorkspace(<PostInsights />, api, "/insights?post=shared");
    const instagram = within(await screen.findByRole("region", { name: "Instagram" }));
    const linkedin = within(screen.getByRole("region", { name: "LinkedIn" }));
    expect(instagram.getByText("101")).toBeTruthy();
    expect(linkedin.getByText("53")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Last checked");
    fireEvent.click(screen.getByRole("button", { name: "Check for updates" }));
    await instagram.findByText("102");
    expect(linkedin.getByText("54")).toBeTruthy();
    expect(requests.filter(request => request.path === "/posts")).toHaveLength(2);
});

test("shows sync and publishing failure alongside the metric labels on a partial post", async () => {
    const post = {
        ...posts[0], status: "failed",
        destinations: [
            { _id: "ig", platform: "instagram", status: "failed" },
            { _id: "li", platform: "linkedin", status: "published" },
        ],
    };
    const { api } = createApi({
        "GET /posts": () => [post],
        "GET /posts/shared/insights": () => ({ postId: "shared", rows: [
            { id: "ig", platform: "instagram", status: "publish_failed" },
            { id: "li", platform: "linkedin", status: "pending" },
        ] }),
    });
    renderWorkspace(<PostInsights />, api, "/insights?post=shared");
    const instagram = within(await screen.findByRole("region", { name: "Instagram" }));
    const linkedin = within(screen.getByRole("region", { name: "LinkedIn" }));
    expect(instagram.getByText("Publishing failed")).toBeTruthy();
    expect(instagram.getByRole("link", { name: "Check publishing in Scheduler" }).getAttribute("href")).toBe("/scheduler");
    expect(linkedin.getByText("Sync pending")).toBeTruthy();
    expect(linkedin.getByText("Reactions")).toBeTruthy();
    expect(linkedin.getByText("Impressions")).toBeTruthy();
    expect(linkedin.queryByText("0")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Filter by platform/ }));
    fireEvent.click(screen.getByRole("option", { name: "Instagram" }));
    expect(screen.getByRole("region", { name: "Instagram" })).toBeTruthy();
});
