import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import Accountss from "../src/pages/Accountss";
import { apiFailure, connectedAccount, createApi, renderWorkspace } from "./helpers/workspace";

const authorizationTab = { opener: null as Window | null, closed: false, location: { replace: vi.fn() }, close: vi.fn() };
beforeEach(() => {
  authorizationTab.opener = window;
  authorizationTab.closed = false;
  authorizationTab.location.replace.mockReset();
  authorizationTab.close.mockReset().mockImplementation(() => { authorizationTab.closed = true; });
  vi.spyOn(window, "open").mockReturnValue(authorizationTab as unknown as Window);
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

it("loads saved accounts and redirects through the backend OAuth URL without faking a connection", async () => {
  const { api, requests } = createApi({
    "GET /accounts": () => [], "GET /oauth/twitter/url": () => {
      expect(window.open).toHaveBeenCalledWith("about:blank", "_blank");
      expect(authorizationTab.opener).toBeNull();
      return { url: "https://provider.example/authorize" };
    },
  });
  renderWorkspace(<Accountss />, api, "/accounts");
  await screen.findByText("No accounts connected");
  fireEvent.click(screen.getByRole("button", { name: "Connect Account" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: /Twitter \/ X/ }));
  await waitFor(() => expect(authorizationTab.location.replace).toHaveBeenCalledWith("https://provider.example/authorize"));
  expect(authorizationTab.close).not.toHaveBeenCalled();
  expect(screen.getByText("0 accounts connected")).toBeTruthy();
  expect(requests.filter(request => request.method === "POST")).toHaveLength(0);
});

it("syncs an OAuth callback once and displays the verified saved account", async () => {
  let records: unknown[] = [];
  const { api, requests } = createApi({
    "GET /accounts": () => records, "GET /oauth/sync": () => { records = [connectedAccount]; return records; },
  });
  renderWorkspace(<Accountss />, api, "/accounts?connection=complete&connectPlatform=twitter&accountId=provider-a");
  await screen.findByText("@test");
  await screen.findByText("Twitter / X is connected.");
  expect(screen.getByText("1 accounts connected")).toBeTruthy();
  expect(requests.filter(request => request.path === "/oauth/sync")).toHaveLength(1);
});

it("keeps LinkedIn and explains when an Instagram callback returns no matching account", async () => {
  const linkedin = { ...connectedAccount, platform: "linkedin" };
  const { api } = createApi({ "GET /accounts": () => [linkedin], "GET /oauth/sync": () => [linkedin] });
  renderWorkspace(<Accountss />, api, "/accounts?connection=complete&connectPlatform=instagram");
  await screen.findByText("Zernio did not return an account for Instagram in this workspace. Try connecting again.");
  expect(screen.getByText("LinkedIn")).toBeTruthy();
  expect(screen.queryByText("Instagram is connected.")).toBeNull();
});

it("refreshes the original Accounts tab after the authorization tab syncs", async () => {
  let records = [connectedAccount];
  const { api, requests } = createApi({ "GET /accounts": () => records });
  renderWorkspace(<Accountss />, api, "/accounts");
  await screen.findByText("@test");

  const otherTab = new BroadcastChannel("socialsync-accounts-user-a");
  try {
    records = [...records, { ...connectedAccount, _id: "instagram", platform: "instagram", handle: "@new-instagram", zernioAccountId: "provider-instagram" }];
    otherTab.postMessage("accounts-synced");
    await screen.findByText("@new-instagram");
    expect(requests.some(request => request.path === "/oauth/sync")).toBe(false);
  } finally {
    otherTab.close();
  }
});

it("reports a blocked authorization tab before requesting an OAuth URL", async () => {
  vi.mocked(window.open).mockReturnValue(null);
  const { api, requests } = createApi({ "GET /accounts": () => [] });
  renderWorkspace(<Accountss />, api, "/accounts");
  fireEvent.click(screen.getByRole("button", { name: "Connect Account" }));
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.click(dialog.getByRole("button", { name: /Instagram/ }));
  expect((await dialog.findByRole("alert")).textContent).toContain("Your browser blocked the authorization tab.");
  expect(requests.some(request => request.path === "/oauth/instagram/url")).toBe(false);
});

it("reconnects the saved Instagram account without deleting it or switching identities", async () => {
  const instagram = { ...connectedAccount, platform: "instagram", status: "disconnected" };
  const { api, requests } = createApi({
    "GET /accounts": () => [instagram],
    "GET /oauth/instagram/url": config => {
      expect(config.params).toEqual({ accountId: instagram._id });
      return { url: "https://provider.example/reauthorize" };
    },
  });
  renderWorkspace(<Accountss />, api, "/accounts");
  fireEvent.click(await screen.findByRole("button", { name: /^Reconnect Instagram/ }));
  await waitFor(() => expect(authorizationTab.location.replace).toHaveBeenCalledWith("https://provider.example/reauthorize"));
  expect(requests.some(request => request.method === "DELETE")).toBe(false);
  expect(screen.getByText("Disconnected")).toBeTruthy();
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
  expect(authorizationTab.location.replace).not.toHaveBeenCalled();
  expect(authorizationTab.close).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("shows a profile access failure in the Instagram picker and keeps existing accounts", async () => {
  const message = "Zernio cannot access this workspace's profile. Check that the backend API key belongs to the Zernio team with your connected accounts.";
  const { api } = createApi({ "GET /accounts": () => [connectedAccount], "GET /oauth/instagram/url": () => apiFailure(409, message) });
  renderWorkspace(<Accountss />, api, "/accounts");
  await screen.findByText("@test");
  fireEvent.click(screen.getByRole("button", { name: "Connect Account" }));
  const picker = within(screen.getByRole("dialog"));
  fireEvent.click(picker.getByRole("button", { name: /Instagram/ }));
  expect((await picker.findByRole("alert")).textContent).toBe(message);
  expect(screen.getByText("@test")).toBeTruthy();
  expect(authorizationTab.location.replace).not.toHaveBeenCalled();
  expect(authorizationTab.close).toHaveBeenCalledTimes(1);
});

it("reports a denied provider callback even when the redirect contains the completion flag", async () => {
  const { api, requests } = createApi({ "GET /accounts": () => [] });
  renderWorkspace(<Accountss />, api, "/accounts?connection=complete&error=access_denied");
  await screen.findByText("The account connection was not completed. Please try again.");
  expect(requests.some(request => request.path === "/oauth/sync")).toBe(false);
});

it("tells the user how to recover when reconnect returns an account mismatch", async () => {
  const { api, requests } = createApi({ "GET /accounts": () => [connectedAccount] });
  renderWorkspace(<Accountss />, api, "/accounts?connection=complete&error=reconnect_account_mismatch");
  await screen.findByText(/You signed in to a different social account/);
  expect(requests.some(request => request.path === "/oauth/sync")).toBe(false);
});
