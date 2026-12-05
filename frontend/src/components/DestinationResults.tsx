import { useState } from "react";
import { Link } from "react-router-dom";
import { PLATFORMS } from "../assets/assets";
import { apiErrorMessage } from "../api/errors";
import { useRetryDestination } from "../api/postWorkflow";
import type { PostDestination } from "../api/types";

const labels: Record<PostDestination["status"], string> = {
    queued: "Queued", submitting: "Sending", publishing: "Publishing", published: "Published", failed: "Failed", unconfirmed: "Check outcome",
};

function publishedLink(value: string | undefined) {
    if (!value) return undefined;
    try {
        const url = new URL(value);
        if (url.protocol === "https:" && !url.username && !url.password) return url.href;
    } catch { return undefined; }
}

export default function DestinationResults({ postId, destinations }: { postId: string; destinations: PostDestination[] }) {
    const retry = useRetryDestination();
    const [error, setError] = useState("");
    async function queueRetry(destinationId: string) {
        setError("");
        try { await retry.mutateAsync({ id: postId, destinationId }); }
        catch (failure) { setError(apiErrorMessage(failure)); }
    }
    return <div className="space-y-2 border-t border-line pt-3">
        <h4 className="text-xs font-medium text-ink-muted">Publishing by account</h4>
        <ul className="space-y-2">{destinations.map(destination => {
            const platform = PLATFORMS.find(item => item.id === destination.platform)?.name ?? destination.platform;
            const url = publishedLink(destination.platformPostUrl);
            return <li key={destination._id} className="space-y-1 rounded-lg border border-line bg-canvas p-3">
                <p className="flex flex-wrap justify-between gap-2 text-sm"><span className="break-words text-ink">{destination.handle} · {platform}</span><span className={destination.status === "published" ? "text-positive" : "text-ink-muted"}>{labels[destination.status]}</span></p>
                {destination.error && <p className="text-xs text-negative">{destination.error}</p>}
                {destination.status === "failed" && destination.error === "Reconnect this social account before retrying." &&
                    <Link to="/accounts" className="mr-3 text-xs font-medium text-brand underline">Reconnect in Accounts</Link>}
                {url && destination.status === "published" && <a href={url} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-brand underline">View published post</a>}
                {destination.status === "failed" && <button type="button" disabled={retry.isPending} aria-label={`Retry ${destination.handle} on ${platform}`} className="text-xs font-medium text-brand underline disabled:opacity-60" onClick={() => { void queueRetry(destination._id); }}>{retry.isPending && retry.variables?.destinationId === destination._id ? "Queueing retry..." : "Retry"}</button>}
            </li>;
        })}</ul>
        {error && <p role="alert" className="text-sm text-negative">{error}</p>}
    </div>;
}
