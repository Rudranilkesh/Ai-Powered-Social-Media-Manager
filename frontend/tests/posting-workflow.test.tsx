import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { expect, test } from "vitest";
import type { PostRecord } from "../src/api/types";
import { localDateTime } from "../src/api/postTime";
import ComposePost from "../src/pages/ComposePost";
import Scheduler from "../src/pages/Scheduler";
import Dashboard from "../src/pages/Dashboard";
import { apiFailure, connectedAccount, createApi, renderWorkspace } from "./helpers/workspace";

const linkedin = { ...connectedAccount, _id: "account-b", handle: "test-business", platform: "linkedin" };
const media = { id: "generation:one", name: "Generated cover", mediaUrl: "https://example.test/cover.png", mediaType: "image" as const };

test("saves a manual caption and reopens it without scheduling or generating content", async () => {
    let saved: PostRecord | undefined;
    const { api, requests } = createApi({
        "GET /posts": () => saved ? [saved] : [],
        "GET /accounts": () => [],
        "GET /posts/media": () => [],
        "POST /posts/drafts": config => {
            expect(JSON.parse(config.data)).toEqual({ content: "Ready to finish later", scheduledFor: null, targets: [] });
            saved = { _id: "draft-a", content: "Ready to finish later", status: "draft", platforms: [], draftRevision: 0 };
            return saved;
        },
    });
    renderWorkspace(<ComposePost />, api, "/compose");
    const caption = await screen.findByRole("textbox", { name: "Content" });
    expect(screen.queryByRole("button", { name: /generate|shorten|adapt for linkedin/i })).toBeNull();
    fireEvent.change(caption, { target: { value: "Ready to finish later" } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect((await screen.findByRole<HTMLTextAreaElement>("textbox", { name: "Main caption" })).value).toBe("Ready to finish later");
    fireEvent.click(screen.getByRole("link", { name: "New post" }));
    fireEvent.click(screen.getByText("Saved drafts"));
    fireEvent.click(screen.getByRole("link", { name: "Ready to finish later" }));
    expect((await screen.findByRole<HTMLTextAreaElement>("textbox", { name: "Main caption" })).value).toBe("Ready to finish later");
    expect(requests.filter(request => request.method === "POST").map(request => request.path)).toEqual(["/posts/drafts"]);
});

test("copies a saved AI Studio caption into the manual editor", async () => {
    const { api, requests } = createApi({
        "GET /posts": () => [],
        "GET /accounts": () => [],
        "GET /posts/media": () => [],
        "POST /posts/drafts": config => {
            expect(JSON.parse(config.data)).toEqual({ generationId: "one" });
            return { _id: "draft-a", content: "Previously generated caption", status: "draft", platforms: [], draftRevision: 0 };
        },
    });
    renderWorkspace(<ComposePost />, api, "/compose?generation=one");
    fireEvent.click(await screen.findByRole("button", { name: "Use saved caption" }));
    expect((await screen.findByRole<HTMLTextAreaElement>("textbox", { name: "Main caption" })).value).toBe("Previously generated caption");
    expect(requests.filter(request => request.method === "POST").map(request => request.path)).toEqual(["/posts/drafts"]);
});

test("reopens a generated draft, autosaves media and account captions, then schedules the saved revision", async () => {
    let record: PostRecord = { _id: "draft-a", status: "draft", content: "A generated caption", draftRevision: 0, platforms: [] };
    const { api, requests } = createApi({
        "GET /accounts": () => [connectedAccount, linkedin],
        "GET /posts": () => [record],
        "GET /posts/media": () => [media],
        "PATCH /posts/drafts/draft-a": config => {
            const { revision, content, mediaId, targets, scheduledFor } = JSON.parse(config.data);
            expect(revision).toBe(record.draftRevision);
            record = { ...record, content, draftRevision: revision + 1, draftTargets: targets };
            if (scheduledFor) record.scheduledfor = scheduledFor;
            if (mediaId === media.id) record = { ...record, mediaId, mediaUrl: media.mediaUrl, mediaType: "image" };
            return record;
        },
        "POST /posts/drafts/draft-a/schedule": config => {
            expect(JSON.parse(config.data)).toEqual({ revision: record.draftRevision, scheduledFor: record.scheduledfor });
            expect(record.draftTargets).toEqual([{ accountId: "account-a" }, { accountId: "account-b", contentOverride: "A LinkedIn variation" }]);
            record = { ...record, status: "scheduled" };
            return record;
        },
    });
    const pages = <Routes><Route path="/compose" element={<ComposePost />} /><Route path="/scheduler" element={<Scheduler />} /></Routes>;
    const first = renderWorkspace(pages, api, "/compose?draft=draft-a");
    const caption = await screen.findByRole("textbox", { name: "Main caption" });
    expect((caption as HTMLTextAreaElement).value).toBe("A generated caption");
    fireEvent.change(caption, { target: { value: "A revised main caption" } });
    await waitFor(() => expect(record.content).toBe("A revised main caption"), { timeout: 2000 });
    first.unmount();

    renderWorkspace(pages, api, "/compose?draft=draft-a");
    expect((await screen.findByRole("textbox", { name: "Main caption" }) as HTMLTextAreaElement).value).toBe("A revised main caption");
    await screen.findByRole("option", { name: "Generated cover" });
    fireEvent.change(screen.getByLabelText("Choose saved media"), { target: { value: media.id } });
    expect(screen.getByRole("img", { name: "Draft attachment preview" }).getAttribute("src")).toBe(media.mediaUrl);
    fireEvent.click(screen.getByRole("button", { name: "Set up scheduling" }));
    fireEvent.click(await screen.findByRole("checkbox", { name: /@test/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /test-business/ }));
    fireEvent.change(screen.getByLabelText(/caption for test-business/), { target: { value: "A LinkedIn variation" } });
    expect((screen.getByLabelText(/caption for test-business/) as HTMLTextAreaElement).value).toBe("A LinkedIn variation");
    fireEvent.change(screen.getByLabelText("Publishing time"), { target: { value: "2099-08-24T12:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Schedule draft" }));
    expect(within(await screen.findByRole("list", { name: "Upcoming posts" })).getByText("A revised main caption")).toBeTruthy();
    expect(requests.filter(request => request.path.endsWith("/schedule"))).toHaveLength(1);
    expect(record.mediaId).toBe(media.id);
});

test("reschedules a queued post and retries only the failed account", async () => {
    const now = new Date();
    const nextWednesday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) + 9, 12);
    const previous = nextWednesday.toISOString();
    const next = new Date(nextWednesday.getTime() + 3600000);
    const target = { accountId: "account-a", content: "Calendar test post", handle: "@test", platform: "twitter" };
    let upcoming: PostRecord = { _id: "upcoming", content: target.content, status: "scheduled", scheduledfor: previous, platforms: ["twitter"], destinations: [{ ...target, _id: "queued", status: "queued" }] };
    let mixed: PostRecord = { _id: "mixed", content: "Partial test post", status: "failed", scheduledfor: previous, platforms: ["twitter"], destinations: [
        { ...target, _id: "successful", status: "published" }, { ...target, handle: "@failed", _id: "failed", status: "failed", error: "Reconnect the account." },
    ] };
    const { api, requests } = createApi({
        "GET /posts": () => [upcoming, mixed],
        "PATCH /posts/upcoming/schedule": config => {
            expect(JSON.parse(config.data)).toEqual({ previousScheduledFor: previous, scheduledFor: next.toISOString() });
            upcoming = { ...upcoming, scheduledfor: next.toISOString() };
            return upcoming;
        },
        "POST /posts/mixed/destinations/failed/retry": () => {
            mixed = { ...mixed, status: "publishing", destinations: mixed.destinations?.map(item => item._id === "failed" ? { ...item, status: "queued", error: undefined } : item) };
            return mixed;
        },
    });
    renderWorkspace(<Scheduler />, api);
    await screen.findByText("Partially published");
    expect(requests.some(request => request.path === "/accounts")).toBe(false);
    expect(screen.getByRole("link", { name: "New post" }).getAttribute("href")).toBe("/compose");
    expect(screen.queryByRole("textbox", { name: "Content" })).toBeNull();
    expect(screen.queryByRole("button", { name: /retry @test/i })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /retry @failed/i }));
    await waitFor(() => expect(screen.queryByRole("button", { name: /retry @failed/i })).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Weekly calendar" }));
    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    fireEvent.click(screen.getByRole("button", { name: "Reschedule" }));
    fireEvent.change(screen.getByLabelText("New date and time"), { target: { value: localDateTime(next.toISOString()) } });
    fireEvent.click(screen.getByRole("button", { name: "Save new time" }));
    await waitFor(() => expect(screen.queryByLabelText("New date and time")).toBeNull());
    expect(requests.filter(request => request.method === "POST").map(request => request.path)).toEqual(["/posts/mixed/destinations/failed/retry"]);
});

test("the dashboard checklist uses persisted progress", async () => {
    const { api } = createApi({ "GET /dashboard": () => ({ stats: { scheduled: 0, published: 0, failed: 0, connectedAccounts: 1, generations: 0 }, activities: [], firstPost: { connected: true, drafted: false, scheduled: false } }) });
    renderWorkspace(<Dashboard />, api);
    const checklist = within(await screen.findByRole("region", { name: "Your first post" }));
    expect(checklist.getByText("1 of 3 complete")).toBeTruthy();
    expect(checklist.getByRole("link", { name: /create a draft.*pending/i }).getAttribute("href")).toBe("/compose");
});

test("loads the latest saved revision directly from a stale autosave notice", async () => {
    let record: PostRecord = { _id: "draft-a", content: "Original caption", status: "draft", platforms: [], draftRevision: 0 };
    const { api } = createApi({
        "GET /accounts": () => [], "GET /posts/media": () => [], "GET /posts": () => [record],
        "PATCH /posts/drafts/draft-a": () => apiFailure(409, "This draft has changed. Reopen it before saving again."),
    });
    renderWorkspace(<ComposePost />, api, "/compose?draft=draft-a");
    const caption = await screen.findByRole("textbox", { name: "Main caption" });
    record = { ...record, content: "Saved in the other tab", draftRevision: 1 };
    fireEvent.change(caption, { target: { value: "Stale local edit" } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Reopen it");
    expect((screen.getByRole("textbox", { name: "Main caption" }) as HTMLTextAreaElement).value).toBe("Stale local edit");
    fireEvent.click(screen.getByRole("button", { name: "Load saved version" }));
    await waitFor(() => expect((screen.getByRole("textbox", { name: "Main caption" }) as HTMLTextAreaElement).value).toBe(record.content));
});

test("explains missing and invalid scheduling requirements and saves a reusable upload", async () => {
    const instagram = { ...connectedAccount, _id: "account-i", platform: "instagram", handle: "@photos" };
    const savedUpload = { ...media, id: "asset:photo", name: "photo.png" };
    let record: PostRecord = { _id: "draft-a", status: "draft", content: "A photo caption", draftRevision: 0, platforms: [], draftTargets: [{ accountId: "disconnected" }] };
    let library: typeof savedUpload[] = [];
    const { api, requests } = createApi({
        "GET /posts": () => [record], "GET /accounts": () => [instagram], "GET /posts/media": () => library,
        "POST /posts/media": config => {
            expect((config.data as FormData).get("media")).toBeInstanceOf(File);
            library = [savedUpload]; return savedUpload;
        },
        "PATCH /posts/drafts/draft-a": config => {
            const { mediaId, scheduledFor, targets, revision } = JSON.parse(config.data);
            record = { ...record, mediaId, scheduledfor: scheduledFor, draftTargets: targets, draftRevision: revision + 1 };
            return record;
        },
    });
    renderWorkspace(<ComposePost />, api, "/compose?draft=draft-a");
    fireEvent.click(await screen.findByRole("button", { name: "Set up scheduling" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove destination" }));
    await screen.findByText("Choose at least one connected account.");
    fireEvent.click(screen.getByRole("checkbox", { name: /@photos/ }));
    await screen.findByText("Add an image or video for Instagram.");
    const upload = screen.getByLabelText("Upload draft media");
    fireEvent.change(upload, { target: { files: [new File(["wrong format"], "notes.txt", { type: "text/plain" })] } });
    await screen.findByRole("alert");
    expect(requests.filter(request => request.path === "/posts/media" && request.method === "POST")).toHaveLength(0);
    fireEvent.change(upload, { target: { files: [new File(["photo bytes"], "photo.png", { type: "image/png" })] } });
    await screen.findByRole("img", { name: "Draft attachment preview" });
    await screen.findByText("Set a publishing time.");
    const time = screen.getByLabelText("Publishing time");
    fireEvent.change(time, { target: { value: "2000-01-01T09:00" } });
    expect(time.getAttribute("aria-invalid")).toBe("true");
    const schedule = screen.getByRole<HTMLButtonElement>("button", { name: "Schedule draft" });
    expect(schedule.disabled).toBe(true);
    fireEvent.change(time, { target: { value: "2099-01-01T09:00" } });
    expect(schedule.disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Remove attachment" }));
    expect(schedule.disabled).toBe(true);
    expect(screen.getByRole("option", { name: "photo.png" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(record.mediaId).toBeNull());
});

test("reuses uploaded media when retrying a failed draft save", async () => {
    const asset = { ...media, id: "upload:one", name: "photo.png" };
    let attempts = 0;
    const { api, requests } = createApi({
        "GET /posts": () => [],
        "GET /accounts": () => [],
        "GET /posts/media": () => [asset],
        "POST /posts/media": config => {
            expect(config.data.get("media").name).toBe("photo.png");
            return asset;
        },
        "POST /posts/drafts": config => {
            const fields = JSON.parse(config.data);
            expect(fields).toMatchObject({ mediaId: asset.id, content: "A caption with media" });
            if (++attempts === 1) return apiFailure(500, "Temporary failure");
            return { _id: "draft-a", ...fields, status: "draft", platforms: [], draftRevision: 0, mediaUrl: asset.mediaUrl, mediaType: "image" };
        },
    });
    renderWorkspace(<ComposePost />, api, "/compose");
    fireEvent.change(await screen.findByRole("textbox", { name: "Content" }), { target: { value: "A caption with media" } });
    fireEvent.change(screen.getByLabelText("Upload image or video"), { target: { files: [new File(["photo"], "photo.png", { type: "image/png" })] } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await screen.findAllByText("Unable to save your draft. Your edits are still here.");
    expect(screen.getByAltText("Preview of photo.png")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect((await screen.findByRole<HTMLTextAreaElement>("textbox", { name: "Main caption" })).value).toBe("A caption with media");
    expect(requests.filter(request => request.method === "POST").map(request => request.path)).toEqual(["/posts/media", "/posts/drafts", "/posts/drafts"]);
});
