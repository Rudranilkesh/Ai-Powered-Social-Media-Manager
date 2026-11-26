import { Link } from "react-router-dom";
import { apiErrorMessage } from "../api/errors";
import type { useAccounts } from "../api/queries";
import { canonicalPlatform, contentLimit } from "../api/types";
import type { Account, DraftTarget } from "../api/types";
import { PLATFORMS } from "../assets/assets";
import DataStatus from "./DataStatus";

export default function DraftDestinations({ accounts, available, targets, caption, mediaUrl, disabled, onChange }: {
    accounts: Pick<ReturnType<typeof useAccounts>, "isPending" | "isError" | "isSuccess" | "error" | "refetch">;
    available: Account[];
    targets: DraftTarget[];
    caption: string;
    mediaUrl?: string;
    disabled: boolean;
    onChange: (targets: DraftTarget[]) => void;
}) {
    const missing = targets.filter(target => !available.some(account => account._id === target.accountId));

    return <fieldset disabled={disabled} className="min-w-0 space-y-4">
        <legend className="sr-only">Publishing accounts</legend>
        {available.length > 0 && <p className="text-sm text-ink-muted">Select where this post should publish. {targets.length > 0 && `${targets.length} selected.`}</p>}
        {accounts.isPending && <DataStatus label="Loading connected accounts..." />}
        {accounts.isError && <DataStatus error={apiErrorMessage(accounts.error)} onRetry={() => void accounts.refetch()} />}
        {accounts.isSuccess && !available.length && <p className="text-sm text-ink-muted"><Link to="/accounts" className="font-medium text-brand underline">Connect an account</Link> to select a destination.</p>}
        <div className="grid gap-2 sm:grid-cols-2">
            {available.map(account => {
                const selected = targets.some(target => target.accountId === account._id);
                const platform = PLATFORMS.find(item => item.id === canonicalPlatform(account.platform));
                return <label key={account._id} className={`flex min-h-14 min-w-0 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm focus-within:outline-2 focus-within:outline-brand ${selected ? "border-brand/40 bg-surface-soft" : "border-line bg-canvas hover:bg-surface-soft"}`}>
                    <input type="checkbox" className="size-4 shrink-0 accent-brand" checked={selected} disabled={!selected && targets.length >= 8}
                        onChange={() => onChange(selected ? targets.filter(target => target.accountId !== account._id) : [...targets, { accountId: account._id }])} />
                    {platform && <platform.icon aria-hidden="true" className="size-4 shrink-0 text-brand" />}
                    <span className="min-w-0"><span className="block font-medium">{platform?.name ?? account.platform}</span><span className="block break-words text-xs text-ink-muted">{account.handle}</span></span>
                </label>;
            })}
        </div>
        {targets.length >= 8 && <p className="text-xs text-ink-muted">You can select up to 8 accounts per draft.</p>}
        {accounts.isSuccess && missing.map(target => <div key={target.accountId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-negative/20 bg-surface-soft px-3 py-2 text-sm">
            <span className="text-negative">A selected account is unavailable.</span>
            <button type="button" className="min-h-11 rounded-lg px-2 font-medium text-brand underline focus-visible:outline-2 focus-visible:outline-brand" onClick={() => onChange(targets.filter(item => item.accountId !== target.accountId))}>Remove destination</button>
        </div>)}
        {available.filter(account => targets.some(target => target.accountId === account._id)).map(account => {
            const target = targets.find(item => item.accountId === account._id)!;
            const copy = target.contentOverride?.trim() || caption.trim();
            const limit = contentLimit([account.platform]);
            const overLimit = copy.length > limit;
            const platform = canonicalPlatform(account.platform);
            const name = PLATFORMS.find(item => item.id === platform)?.name ?? platform;
            return <div key={account._id} className="space-y-2 rounded-xl border border-line bg-canvas p-3 sm:p-4">
                <label htmlFor={`caption-${account._id}`} className="block break-words text-sm font-medium">{name} caption for {account.handle}</label>
                <textarea id={`caption-${account._id}`} value={target.contentOverride ?? ""} placeholder="Uses the main caption" rows={3}
                    aria-describedby={`caption-limit-${account._id}`} aria-invalid={overLimit} maxLength={12000} className="w-full resize-y rounded-lg border border-line bg-surface p-3 text-sm focus-visible:outline-2 focus-visible:outline-brand aria-invalid:border-negative"
                    onChange={event => onChange(targets.map(item => item.accountId === account._id ? { ...item, contentOverride: event.target.value } : item))} />
                <p id={`caption-limit-${account._id}`} className={`text-xs ${overLimit ? "text-negative" : "text-ink-muted"}`}>{copy.length}/{limit} characters{overLimit ? ` · Remove ${copy.length - limit} to schedule.` : ""}</p>
                {platform === "instagram" && !mediaUrl && <p className="text-xs text-negative">Instagram requires an image or video.</p>}
                <details className="rounded-lg bg-surface p-3 text-sm">
                    <summary className="cursor-pointer break-words rounded px-1 py-1.5 font-medium focus-visible:outline-2 focus-visible:outline-brand">Preview for {account.handle}</summary>
                    <p className="mt-2 whitespace-pre-wrap break-words text-ink">{copy || "Your caption will appear here."}</p>
                    {mediaUrl && <p className="mt-2 text-xs text-ink-muted">Includes the selected media shown above.</p>}
                </details>
            </div>;
        })}
    </fieldset>;
}
