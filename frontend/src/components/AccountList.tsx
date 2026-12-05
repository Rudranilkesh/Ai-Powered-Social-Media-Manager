import { AlertCircleIcon, CheckCircleIcon, PlusIcon, UnplugIcon } from "lucide-react";
import { PLATFORMS } from "../assets/assets";
import { canonicalPlatform } from "../api/types";
import type { Account } from "../api/types";

interface AccountListProps {
    accounts: Account[];
    onDisconnect: (accountId: string) => Promise<void>
    disconnectingId?: string;
    connecting: string | null;
    onReconnect: (account: Account) => Promise<void>;
}

const AccountList = ({ accounts, onDisconnect, disconnectingId, connecting, onReconnect }: AccountListProps) => {
    const handleDisconnect = async (accountId: string) => {
        const confirm = window.confirm("Are you sure you want to disconnect this account?")
        if (!confirm) return;
        await onDisconnect(accountId)
    }

    if (accounts.length === 0) {
        return (
            <div className="bg-white rounded-2xl border-2 border-dashed border-slate-200 flex flex-col items-center justify-center py-20 px-6">
                <div className="size-14 bg-slate-50 rounded-2xl flex items-center justify-center mb-4 border border-slate-100">
                    <PlusIcon className="size-6 text-slate-500 opacity-50" />
                </div>
                <p className="text-slate-700 text-lg">No accounts connected</p>
                <p className="text-sm text-slate-400 mt-1 max-w-xs text-center">Connect your first social platform to start scheduling and automating your content.</p>
            </div>
        )
    }

    return (
        <div className="space-y-3">
            {accounts.map((account) => {
                const meta = PLATFORMS.find((p) => p.id === canonicalPlatform(account.platform));
                if (!meta) return null;

                return (
                    <div key={account._id} className="group bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center gap-4 hover:border-slate-300 transition-all">
                        <div className="size-12 bg-slate-50 rounded-xl flex items-center justify-center shrink-0">
                            <meta.icon className="size-6 text-slate-500" />
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="text-slate-900 truncate">{account.handle}</div>
                            <div className="text-sm text-slate-500 mt-0.5">
                                {meta.name}
                            </div>
                            {meta.id === "instagram" && account.status === "disconnected" &&
                                <p className="mt-1 text-xs text-ink-muted">Sign in with this Instagram username when reconnecting.</p>}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                            {account.status === 'connected' ? (
                                <>
                                    <CheckCircleIcon className="size-4 text-emerald-500"/>
                                <span className="text-sm text-emerald-600">Connected</span>    
                                </>
                            ):(
                                <>
                                <AlertCircleIcon className="size-4 text-amber-500"/>
                                <span className="text-xs text-amber-600">Disconnected</span>
                                </>
                            )}

                        </div>
                        <button type="button" aria-label={`Reconnect ${meta.name} account ${account.handle}`}
                            disabled={Boolean(connecting || disconnectingId)} aria-busy={connecting === account._id}
                            onClick={() => { void onReconnect(account); }}
                            className="min-h-10 rounded-full border border-line bg-surface px-3 text-sm font-medium text-brand hover:bg-surface-soft focus-visible:outline-2 disabled:opacity-60">
                            {connecting === account._id ? "Opening..." : "Reconnect"}
                        </button>
                        <button
                        type="button" aria-label={`Disconnect ${meta.name} account ${account.handle}`}
                        disabled={Boolean(disconnectingId || connecting)} aria-busy={disconnectingId === account._id}
                        onClick={()=> handleDisconnect(account._id)} title="Disconnect account" className="ml-2 p-1.5 rounded-lg text-slate-300 group-hover:text-red-500 transition-all">
                            <UnplugIcon className="size-4"/>
                        </button>

                    </div>
                )
            })}
        </div>
    )
}


export default AccountList
