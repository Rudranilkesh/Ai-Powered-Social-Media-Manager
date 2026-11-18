import { Link } from "react-router-dom";
import { PLATFORMS } from "../assets/assets";
import type { Account } from "../api/types";
import { canonicalPlatform, isConnectedAccount } from "../api/types";

export default function PlatformSelector({ accounts, selected, onToggle, disabled = false }: {
    accounts: Account[]; selected: string[]; onToggle: (id: string) => void; disabled?: boolean;
}) {
    const available = new Set(accounts.filter(isConnectedAccount).map(account => canonicalPlatform(account.platform)));
    return <div className="space-y-3">
        <div role="group" aria-label="Post platforms" className="flex flex-wrap gap-2">
            {PLATFORMS.map(platform => {
                const active = selected.includes(platform.id);
                const connected = available.has(platform.id);
                return <button key={platform.id} type="button" aria-label={platform.name} aria-pressed={active} disabled={disabled || (!connected && !active)}
                    title={connected ? platform.name : `Connect ${platform.name} before publishing`}
                    onClick={() => onToggle(platform.id)}
                    className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-40 ${active ? "border-brand bg-surface-soft text-brand" : "border-line bg-surface text-ink-muted hover:border-brand/40"}`}>
                    <platform.icon aria-hidden="true" className="size-4" /><span>{platform.name}</span>
                </button>;
            })}
        </div>
        {available.size === 0 ? <p className="text-sm text-ink-muted"><Link to="/accounts" className="font-medium text-brand underline">Connect a social account</Link> before scheduling.</p> : <p className="text-xs text-ink-muted">Publishes to your connected accounts on the selected platforms.</p>}
    </div>;
}
