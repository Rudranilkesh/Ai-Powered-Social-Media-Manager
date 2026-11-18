import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import Scheduler from "../src/pages/Scheduler";
import AiComposer from "../src/pages/AiComposer";
import { apiFailure, connectedAccount, createApi, renderWorkspace } from "./helpers/workspace";

async function fillSchedule() {
  await screen.findByRole("button", { name: "Twitter / X" });
  fireEvent.change(screen.getByLabelText("Content"), { target: { value: "A new coffee launch" } });
  fireEvent.click(screen.getByRole("button", { name: "Twitter / X" }));
  fireEvent.change(screen.getByLabelText("Select date"), { target: { value: "2099-12-31" } });
  fireEvent.change(screen.getByLabelText("Select time"), { target: { value: "10:00" } });
  return screen.getByLabelText("Content").closest("form")!;
}

it("saves a real API response and shows the saved post in the queue without duplicate submits", async () => {
  const posts: unknown[] = [];
  let finish: () => void = () => {};
  const saved = new Promise<void>(resolve => { finish = resolve; });
  const { api, requests } = createApi({
    "GET /accounts": () => [connectedAccount], "GET /posts": () => posts,
    "POST /posts": async config => {
      const input = JSON.parse(config.data);
      expect(input.platforms).toEqual(["twitter"]);
      expect(input.content).toBe("A new coffee launch");
      expect(new Date(input.scheduledFor).getTime()).toBeGreaterThan(Date.now());
      await saved;
      const post = { _id: "persisted-post", ...input, scheduledfor: input.scheduledFor, status: "scheduled" };
      posts.push(post); return post;
    },
  });
  renderWorkspace(<Scheduler />, api);
  const form = await fillSchedule();
  fireEvent.submit(form); fireEvent.submit(form);
  await waitFor(() => expect(requests.filter(request => request.method === "POST")).toHaveLength(1));
  expect(screen.queryByText("Post scheduled and saved.")).toBeNull();
  await act(async () => { finish(); });
  await screen.findByText("Post scheduled and saved.");
  expect(within(screen.getByRole("list", { name: "Upcoming posts" })).getByText("A new coffee launch")).toBeTruthy();
});

it("uploads media as multipart data and renders the persisted attachment", async () => {
  const posts: unknown[] = [];
  const { api } = createApi({
    "GET /accounts": () => [connectedAccount], "GET /posts": () => posts,
    "POST /posts": config => {
      expect(config.data).toBeInstanceOf(FormData);
      expect(config.data.get("media").name).toBe("coffee.png");
      expect(JSON.parse(config.data.get("platforms"))).toEqual(["twitter"]);
      const post = { _id: "media-post", content: config.data.get("content"), platforms: ["twitter"], scheduledfor: config.data.get("scheduledFor"), status: "scheduled", mediaType: "image", mediaUrl: "https://res.cloudinary.com/test/image/upload/coffee.png" };
      posts.push(post); return post;
    },
  });
  renderWorkspace(<Scheduler />, api);
  const form = await fillSchedule();
  fireEvent.change(screen.getByLabelText("Upload image or video"), { target: { files: [new File(["image"], "coffee.png", { type: "image/png" })] } });
  expect(screen.getByAltText("Preview of coffee.png")).toBeTruthy();
  fireEvent.submit(form);
  await screen.findByText("Post scheduled and saved.");
  expect(screen.getByAltText("Post attachment").getAttribute("src")).toContain("res.cloudinary.com");
});

it("reports a failed API submission without inventing a queued post or leaking details", async () => {
  const { api } = createApi({ "GET /accounts": () => [connectedAccount], "GET /posts": () => [], "POST /posts": () => apiFailure(500, "private database credentials") });
  renderWorkspace(<Scheduler />, api);
  fireEvent.submit(await fillSchedule());
  await screen.findAllByText("Unable to confirm scheduling. Check your queue before trying again.");
  expect(screen.queryByText("Post scheduled and saved.")).toBeNull();
  expect(screen.queryByText("private database credentials")).toBeNull();
  expect(screen.getByRole("button", { name: "Schedule Post" }).hasAttribute("disabled")).toBe(false);
});

it("keeps invalid date and missing content checks inline before any API mutation", async () => {
  const { api, requests } = createApi({ "GET /accounts": () => [connectedAccount], "GET /posts": () => [] });
  renderWorkspace(<Scheduler />, api);
  const form = await fillSchedule();
  fireEvent.change(screen.getByLabelText("Select date"), { target: { value: "2000-01-01" } });
  fireEvent.submit(form);
  expect(screen.getByText("Choose a date and time in the future.")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Content"), { target: { value: " " } });
  fireEvent.submit(form);
  expect(screen.getByText("Write some content before scheduling your post.")).toBeTruthy();
  expect(requests.filter(request => request.method === "POST")).toHaveLength(0);
});

it("generates from the selected prompt, tone, and image choice and reloads saved history", async () => {
  const generations: unknown[] = [];
  const { api, requests } = createApi({
    "GET /posts/generations": () => generations,
    "POST /posts/generate": config => {
      expect(JSON.parse(config.data)).toEqual({ prompt: "A coffee launch", tone: "Creative", generateImage: false });
      const generation = { _id: "saved-generation", content: "A freshly generated caption", tone: "Creative", createdAt: new Date().toISOString() };
      generations.push(generation); return generation;
    },
  });
  renderWorkspace(<AiComposer />, api);
  await screen.findByText("No content generated yet. Try generating some content using the AI.");
  fireEvent.change(screen.getByLabelText("Your idea"), { target: { value: "A coffee launch" } });
  fireEvent.click(screen.getByRole("button", { name: "Creative" }));
  fireEvent.click(screen.getByRole("button", { name: "Generate" }));
  await screen.findByText("Post generated and saved.");
  expect(screen.getByText("A freshly generated caption")).toBeTruthy();
  expect(requests.filter(request => request.method === "POST")).toHaveLength(1);
});

it("preserves generated text and explains an optional image failure", async () => {
  const generations: unknown[] = [];
  const { api } = createApi({
    "GET /posts/generations": () => generations,
    "POST /posts/generate": config => {
      expect(JSON.parse(config.data).generateImage).toBe(true);
      const generation = { _id: "text-saved", content: "Text safely saved", tone: "Professional", createdAt: new Date().toISOString(), imageWarning: "Image unavailable" };
      generations.push(generation); return generation;
    },
  });
  renderWorkspace(<AiComposer />, api);
  fireEvent.change(screen.getByLabelText("Your idea"), { target: { value: "A coffee launch" } });
  fireEvent.click(screen.getByRole("switch", { name: "Include an AI-generated image" }));
  fireEvent.click(screen.getByRole("button", { name: "Generate" }));
  await screen.findByText("Post text saved. The optional image could not be generated or stored.");
  expect(screen.getByText("Text safely saved")).toBeTruthy();
});

it("schedules an edited generation through the API and reuses its permanent image URL", async () => {
  const generation = { _id: "existing-generation", content: "Original generated caption", tone: "Professional", createdAt: new Date().toISOString(), mediaUrl: "https://res.cloudinary.com/test/image/upload/ai-generations/coffee.png", mediaType: "image" };
  const { api, requests } = createApi({
    "GET /posts/generations": () => [generation], "GET /accounts": () => [connectedAccount],
    "POST /posts": config => {
      const input = JSON.parse(config.data);
      expect(input.content).toBe("Edited short caption"); expect(input.mediaUrl).toBe(generation.mediaUrl);
      return { _id: "saved-schedule", ...input, scheduledfor: input.scheduledFor, status: "scheduled" };
    },
  });
  renderWorkspace(<AiComposer />, api);
  fireEvent.click(await screen.findByRole("button", { name: /^Schedule post created/ }));
  const dialog = screen.getByRole("dialog");
  fireEvent.click(await within(dialog).findByRole("button", { name: "Twitter / X" }));
  fireEvent.change(within(dialog).getByLabelText("Post content"), { target: { value: "Edited short caption" } });
  fireEvent.change(within(dialog).getByLabelText("Date"), { target: { value: "2099-12-31" } });
  fireEvent.change(within(dialog).getByLabelText("Time"), { target: { value: "10:00" } });
  fireEvent.submit(within(dialog).getByLabelText("Post content").closest("form")!);
  await screen.findAllByText("Post scheduled and saved.");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(requests.filter(request => request.method === "POST")).toHaveLength(1);
});
