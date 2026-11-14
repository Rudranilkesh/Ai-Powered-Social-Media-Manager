import { PlusIcon } from "lucide-react";
import { useState } from "react";
import { dummyAccountsData } from "../assets/assets";
import AccountList from "../components/AccountList";
import PlatformPickerModel from "../components/PlatformPickerModel";

const Accountss = () => {
  // Demo data until the backend account endpoint is available.
  const [accounts, setAccounts] = useState(dummyAccountsData);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [showPlatformPicker, setShowPlatformPicker] = useState(false);

  const handleConnect = async (platformId: string) => {
    setConnecting(platformId);
    setTimeout(() => {
      setConnecting(null);
      setAccounts((prev) => [
        ...prev,
        {
          ...dummyAccountsData[0],
          _id: crypto.randomUUID(),
          platform: platformId,
          status: "connected",
        },
      ]);
      setShowPlatformPicker(false);
    }, 1000);
  };

  const handleDisconnect = async (accountId: string) => {
    setAccounts((currentAccounts) => currentAccounts.filter((a) => a._id !== accountId));
  };

return (
  <section aria-labelledby="connected-accounts-heading" className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h2
          id="connected-accounts-heading"
          className="text-xl font-semibold text-ink"
        >
          Connected Accounts
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          {accounts.filter((a) => a.status === "connected").length} accounts connected
        </p>
      </div>

      <button
        type="button"
        onClick={() => setShowPlatformPicker(true)}
        disabled={connecting !== null}
        aria-expanded={showPlatformPicker}
        aria-haspopup="dialog"
        aria-controls="platform-picker"
        className="flex min-h-11 items-center gap-2 rounded-full bg-brand px-5 py-2 text-sm font-medium text-on-brand disabled:cursor-not-allowed disabled:opacity-60"
      >
        <PlusIcon aria-hidden="true" className="size-4" />
        Connect Account
      </button>
    </div>

    {showPlatformPicker && (
      <div id="platform-picker">
        <PlatformPickerModel
          connectedIds={accounts
            .filter((account) => account.status === "connected")
            .map((account) => account.platform)}
          connecting={connecting}
          onClose={() => setShowPlatformPicker(false)}
          onConnect={handleConnect}
        />
      </div>
    )}

    {/* Connected accounts list */}
    <AccountList accounts={accounts} onDisconnect={handleDisconnect} />
  </section>
);
};

export default Accountss;
