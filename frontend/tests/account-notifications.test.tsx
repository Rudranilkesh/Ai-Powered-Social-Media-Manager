import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import Accountss from "../src/pages/Accountss";
import { apiFailure, connectedAccount, createApi, renderWorkspace } from "./helpers/workspace";

const navigation = vi.hoisted(() => ({ startOAuth: vi.fn() }));
vi.mock("../src/api/navigation", () => ({ startOAuth: navigation.startOAuth }));
beforeEach(() => { navigation.startOAuth.mockReset(); vi.spyOn(window, "confirm").mockReturnValue(true); });

it("loads saved accounts and redirects through the backend OAuth URL without faking a connection", async () => {
  const { api, requests } = createApi({
    "GET /accounts": () => [], "GET /oauth/twitter/url": () => ({ url: "https://provider.example/authorize" }),
  });
  renderWorkspace(<Accountss />, api, "/accounts");
  await screen.findByText("No accounts connected");
  fireEvent.click(screen.getByRole("button", { name: "Connect Account" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: /Twitter \/ X/ }));
  await waitFor(() => expect(navigation.startOAuth).toHaveBeenCalledWith("https://provider.example/authorize"));
  expect(screen.getByText("0 accounts connected")).toBeTruthy();
  expect(requests.filter(request => request.method === "POST")).toHaveLength(0);
});

it("syncs an OAuth callback once and displays the verified saved account", async () => {
  let records: unknown[] = [];
  const { api, requests } = createApi({
    "GET /accounts": () => records, "GET /oauth/sync": () => { records = [connectedAccount]; return records; },
  });
  renderWorkspace(<Accountss />, api, "/accounts?connection=complete");
  await screen.findByText("@test");
  expect(screen.getByText("1 accounts connected")).toBeTruthy();
  expect(requests.filter(request => request.path === "/oauth/sync")).toHaveLength(1);
});

it("removes an account only after the authenticated DELETE succeeds", async () => {
  let records = [connectedAccount];
  let finish: () => void = () => {};
  const pending = new Promise<void>(resolve => { finish = resolve; });
  const { api, requests } = createApi({
    "GET /accounts": () => records,
    "DELETE /accounts/account-a": async () => { await pending; records = []; return { message: "Disconnected" }; },
  });
  renderWorkspace(<Accountss />, api, "/accounts");
  fireEvent.click(await screen.findByRole("button", { name: /^Disconnect Twitter/ }));
  await waitFor(() => expect(requests.some(request => request.method === "DELETE")).toBe(true));
  expect(screen.getByText("@test")).toBeTruthy();
  await act(async () => { finish(); });
  await screen.findByText("Social account disconnected.");
  expect(screen.queryByText("@test")).toBeNull();
});

it("does not delete or notify when disconnect is cancelled", async () => {
  vi.mocked(window.confirm).mockReturnValue(false);
  const { api, requests } = createApi({ "GET /accounts": () => [connectedAccount] });
  renderWorkspace(<Accountss />, api, "/accounts");
  fireEvent.click(await screen.findByRole("button", { name: /^Disconnect Twitter/ }));
  expect(requests.some(request => request.method === "DELETE")).toBe(false);
  expect(screen.getByText("@test")).toBeTruthy();
});

it("keeps the account and reports a safe error when provider disconnection fails", async () => {
  const { api } = createApi({ "GET /accounts": () => [connectedAccount], "DELETE /accounts/account-a": () => apiFailure(502, "private provider details") });
  renderWorkspace(<Accountss />, api, "/accounts");
  fireEvent.click(await screen.findByRole("button", { name: /^Disconnect Twitter/ }));
  await screen.findByText("Unable to disconnect the account. Please try again.");
  expect(screen.getByText("@test")).toBeTruthy();
  expect(screen.queryByText("private provider details")).toBeNull();
});

it("cancels a pending OAuth redirect when the user closes the picker", async () => {
  let finish: (value: unknown) => void = () => {};
  const response = new Promise(resolve => { finish = resolve; });
  const { api, requests } = createApi({ "GET /accounts": () => [], "GET /oauth/twitter/url": () => response });
  renderWorkspace(<Accountss />, api, "/accounts");
  await screen.findByText("No accounts connected");
  fireEvent.click(screen.getByRole("button", { name: "Connect Account" }));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /Twitter \/ X/ }));
  await waitFor(() => expect(requests.some(request => request.path === "/oauth/twitter/url")).toBe(true));
  fireEvent.click(screen.getByRole("button", { name: "Close platform picker" }));
  await act(async () => { finish({ url: "https://provider.example/authorize" }); });
  expect(navigation.startOAuth).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).toBeNull();
});
