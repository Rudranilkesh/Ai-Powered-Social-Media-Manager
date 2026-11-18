import { LoaderCircleIcon } from "lucide-react";

export default function DataStatus({ error, onRetry, label = "Loading..." }: { error?: string; onRetry?: () => void; label?: string }) {
    return <div role={error ? "alert" : "status"} className="rounded-2xl border border-line bg-surface px-5 py-6 text-center text-sm text-ink-muted">
        {!error && <LoaderCircleIcon aria-hidden="true" className="mx-auto mb-3 size-5 animate-spin text-brand motion-reduce:animate-none" />}
        <p>{error ?? label}</p>
        {error && onRetry && <button type="button" onClick={onRetry} className="mt-4 min-h-10 rounded-full bg-brand px-5 py-2 text-on-brand hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Try again</button>}
    </div>;
}
