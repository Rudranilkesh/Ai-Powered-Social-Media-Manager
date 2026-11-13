import { PlusIcon } from "lucide-react";

const Accountss = () => {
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
          0 accounts connected
        </p>
      </div>

      <button
        type="button"
        disabled
        title="Account connection is coming soon"
        className="flex min-h-11 items-center gap-2 rounded-full bg-brand px-5 py-2 text-sm font-medium text-on-brand disabled:cursor-not-allowed disabled:opacity-60"
      >
        <PlusIcon aria-hidden="true" className="size-4" />
        Connect Account
      </button>
    </div>

    <div className="rounded-2xl border border-line bg-surface px-6 py-12 text-center">
      <p className="text-sm font-medium text-ink">
        No connected accounts yet
      </p>
      <p className="mt-2 text-sm text-ink-muted">
        Account connections will appear here when this feature is available.
      </p>
    </div>
  </section>
);
};

export default Accountss;
