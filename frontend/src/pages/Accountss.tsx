import { PlusIcon, RefreshCwIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { PLATFORMS } from "../assets/assets";
import AccountList from "../components/AccountList";
import PlatformPickerModel from "../components/PlatformPickerModel";
import DataStatus from "../components/DataStatus";
import { useAuthContext } from "../context/auth-context";
import { useAccounts } from "../api/queries";
import { apiErrorMessage } from "../api/errors";
import { canonicalPlatform, isConnectedAccount } from "../api/types";
import type { Account } from "../api/types";
import { startOAuth } from "../api/navigation";

type CallbackAccount = { platform: (typeof PLATFORMS)[number]; accountId: string | null };

export default function Accountss() {
  const { api, user } = useAuthContext();
  const client = useQueryClient();
  const accounts = useAccounts();
  const [showPicker, setShowPicker] = useState(false);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [connectionError, setConnectionError] = useState("");
  const connection = useRef<AbortController | null>(null);
  const syncChannel = useRef<BroadcastChannel | null>(null);
  const callbackHandled = useRef(false);
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const userId = user?._id;
  const refreshAccounts = useCallback(async () => {
    await client.cancelQueries({ queryKey: [userId, "accounts"] });
    await client.invalidateQueries({ queryKey: [userId, "accounts"] });
    void client.invalidateQueries({ queryKey: [userId, "dashboard"] });
    void client.invalidateQueries({ queryKey: [userId, "post-insights"] });
  }, [client, userId]);

  useEffect(() => {
    if (!userId || typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(`socialsync-accounts-${userId}`);
    syncChannel.current = channel;
    channel.onmessage = event => {
      if (event.data === "accounts-synced") void refreshAccounts();
    };
    return () => {
      syncChannel.current = null;
      channel.close();
    };
  }, [refreshAccounts, userId]);

  const sync = useMutation({
    mutationFn: async () => (await api.get<Account[]>("/oauth/sync")).data,
    onSuccess: async () => {
      syncChannel.current?.postMessage("accounts-synced");
      await refreshAccounts();
    },
  });
  const { mutateAsync: syncAccounts } = sync;
  const handleSync = useCallback(async (expected?: CallbackAccount) => {
    const id = toast.loading("Syncing social accounts...", { id: "sync-accounts" });
    try {
      const verified = await syncAccounts();
      if (!expected) {
        toast.success("Social accounts synchronized.", { id });
        return;
      }
      const account = verified.find(item => canonicalPlatform(item.platform) === expected.platform.id &&
        (!expected.accountId || item.zernioAccountId === expected.accountId));
      if (!account) {
        toast.error(`Zernio did not return an account for ${expected.platform.name} in this workspace. Try connecting again.`, { id });
      } else if (!isConnectedAccount(account)) {
        toast.error(`Your ${expected.platform.name} account needs to be reconnected.`, { id });
      } else {
        toast.success(`${expected.platform.name} is connected.`, { id });
      }
    } catch (error) {
      toast.error(apiErrorMessage(error, "Unable to sync social accounts. Please try again."), { id });
    }
  }, [syncAccounts]);
  useEffect(() => () => connection.current?.abort(), []);
  useEffect(() => {
    if (callbackHandled.current) return;
    if (search.has("error")) {
      callbackHandled.current = true;
      navigate("/accounts", { replace: true });
      const error = search.get("error");
      const mismatch = error === "reconnect_account_mismatch" || error === "account_mismatch";
      toast.error(mismatch
        ? "You signed in to a different social account. Select Reconnect again and sign in with the username shown in Accounts."
        : "The account connection was not completed. Please try again.", { id: "connect-account" });
    } else if (search.get("connection") === "complete") {
      callbackHandled.current = true;
      const platform = PLATFORMS.find(item => item.id === (search.get("connectPlatform") ?? search.get("connected")));
      navigate("/accounts", { replace: true });
      void handleSync(platform ? { platform, accountId: search.get("accountId") } : undefined);
    }
  }, [handleSync, navigate, search]);

  const closePicker = () => {
    connection.current?.abort(); connection.current = null;
    setConnecting(null); setConnectionError(""); setShowPicker(false);
  };
  const handleConnect = async (platform: string, accountId?: string) => {
    if (connection.current) return;
    const showError = (message: string) => {
      if (accountId) toast.error(message, { id: "connect-account" });
      else setConnectionError(message);
    };
    // Open during the click so browsers allow the new tab. Detach its opener before navigation.
    const tab = window.open("about:blank", "_blank");
    if (!tab) {
      showError("Your browser blocked the authorization tab. Allow pop-ups for SocialSync AI and try again.");
      return;
    }
    tab.opener = null;
    const controller = new AbortController(); connection.current = controller;
    controller.signal.addEventListener("abort", () => tab.close(), { once: true });
    setConnecting(accountId ?? platform); setConnectionError("");
    let navigated = false;
    try {
      const { data } = await api.get<{ url: string }>(`/oauth/${platform}/url`, { signal: controller.signal, params: accountId ? { accountId } : undefined });
      if (!controller.signal.aborted && !tab.closed) {
        startOAuth(data.url, tab);
        navigated = true;
        setShowPicker(false);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        showError(apiErrorMessage(error, "Unable to start this connection. Please try again."));
      }
    } finally {
      if (!navigated && !tab.closed) tab.close();
      if (connection.current === controller) { connection.current = null; setConnecting(null); }
    }
  };
  const disconnect = useMutation({
    mutationFn: async (id: string) => { await api.delete(`/accounts/${id}`); return id; },
    onSuccess: async id => {
      await client.cancelQueries({ queryKey: [user?._id, "accounts"] });
      client.setQueryData<Account[]>([user?._id, "accounts"], current => current?.filter(account => account._id !== id));
      await client.invalidateQueries({ queryKey: [user?._id, "accounts"] });
      void client.invalidateQueries({ queryKey: [user?._id, "dashboard"] });
    },
  });
  const handleDisconnect = async (id: string) => {
    try {
      await disconnect.mutateAsync(id);
      toast.success("Social account disconnected.", { id: "disconnect-account" });
    } catch (error) { toast.error(apiErrorMessage(error, "Unable to disconnect the account. Please try again."), { id: "disconnect-account" }); }
  };
  const records = (accounts.data ?? []).filter(account => Boolean(account.zernioAccountId?.trim()));
  return <section aria-labelledby="connected-accounts-heading" className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><h2 id="connected-accounts-heading" className="text-xl font-semibold text-ink">Connected Accounts</h2><p className="mt-1 text-sm text-ink-muted">{accounts.data ? `${records.filter(isConnectedAccount).length} accounts connected` : "Manage your social profiles"}</p></div>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => { void handleSync(); }} disabled={sync.isPending} className="flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm text-ink-muted disabled:opacity-60"><RefreshCwIcon aria-hidden="true" className={`size-4 ${sync.isPending ? "animate-spin motion-reduce:animate-none" : ""}`} />{sync.isPending ? "Syncing..." : "Sync accounts"}</button>
        <button type="button" onClick={() => setShowPicker(true)} disabled={connecting !== null} aria-haspopup="dialog" aria-expanded={showPicker} className="flex min-h-11 items-center gap-2 rounded-full bg-brand px-5 text-sm font-medium text-on-brand hover:bg-brand-hover disabled:opacity-60"><PlusIcon aria-hidden="true" className="size-4" />Connect Account</button>
      </div>
    </div>
    {accounts.isPending && <DataStatus label="Loading your social accounts..." />}
    {accounts.isError && <DataStatus error={apiErrorMessage(accounts.error)} onRetry={() => { void accounts.refetch(); }} />}
    {sync.isError && <DataStatus error={apiErrorMessage(sync.error, "Unable to sync your provider connections. Your saved accounts are shown below.")} onRetry={() => { void handleSync(); }} />}
    {accounts.data && <AccountList accounts={records} onDisconnect={handleDisconnect} disconnectingId={disconnect.isPending ? disconnect.variables : undefined}
      connecting={connecting} onReconnect={(account) => handleConnect(canonicalPlatform(account.platform), account._id)} />}
    {showPicker && <PlatformPickerModel connectedIds={records.filter(isConnectedAccount).map(account => account.platform)} connecting={connecting} error={connectionError} onClose={closePicker} onConnect={handleConnect} />}
    <p className="text-xs leading-relaxed text-ink-muted">Authorization opens in a new tab. Only verified accounts can publish posts. Supported platforms: {PLATFORMS.map(platform => platform.name).join(", ")}.</p>
  </section>;
}
