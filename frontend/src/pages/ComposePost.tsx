import { useEffect, useRef, useState } from "react";
import { CalendarIcon, FileTextIcon, PlusIcon } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import DataStatus from "../components/DataStatus";
import ComposePostForm from "../components/ComposePostForm";
import DraftEditor from "../components/DraftEditor";
import { apiErrorMessage } from "../api/errors";
import { useCreateDraft } from "../api/postWorkflow";
import { usePosts } from "../api/queries";

const createClass = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-medium text-on-brand hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60";
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export default function ComposePost() {
    const [params, setParams] = useSearchParams();
    const posts = usePosts();
    const create = useCreateDraft();
    const [reloaded, setReloaded] = useState({ id: "", version: 0 });
    const active = useRef(false);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
    const drafts = (posts.data ?? []).filter(post => post.status === "draft")
        .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
    const selectedId = params.get("draft");
    const generationId = params.get("generation");
    const selected = drafts.find(item => item._id === selectedId);

    async function copyGeneration() {
        if (!generationId) return;
        try {
            const draft = await create.mutateAsync({ generationId });
            if (active.current) setParams({ draft: draft._id });
        } catch { /* The form renders the request error. */ }
    }

    async function reloadDraft(id: string) {
        await posts.refetch({ throwOnError: true });
        if (active.current) setReloaded(previous => ({ id, version: previous.version + 1 }));
    }

    return <div className="mx-auto w-full max-w-[96rem] space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row-reverse sm:items-start">
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                {(selectedId || generationId) && <Link to="/compose" className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-medium text-brand hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-brand"><PlusIcon aria-hidden="true" className="size-4" />New post</Link>}
                <Link to="/scheduler" className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-medium text-brand hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-brand"><CalendarIcon aria-hidden="true" className="size-4" />View Scheduler</Link>
            </div>
            <details className="min-w-0 flex-1 rounded-xl border border-line bg-surface">
                <summary className="cursor-pointer rounded-xl px-4 py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-brand">Saved drafts{drafts.length > 0 && <span className="ml-2 text-xs text-ink-muted">({drafts.length})</span>}</summary>
                {posts.isPending && <div className="p-3"><DataStatus label="Loading saved drafts..." /></div>}
                {posts.isError && <div className="p-3"><DataStatus error={apiErrorMessage(posts.error)} onRetry={() => void posts.refetch()} /></div>}
                {posts.data && !drafts.length && <p className="px-4 pb-4 text-sm text-ink-muted">No saved drafts yet.</p>}
                {drafts.length > 0 && <ul className="max-h-52 space-y-1 overflow-y-auto px-3 pb-3">
                    {drafts.map(draft => <li key={draft._id}>
                        <Link to={`/compose?draft=${encodeURIComponent(draft._id)}`} aria-current={draft._id === selectedId ? "page" : undefined}
                            className={`flex min-h-12 items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-brand ${draft._id === selectedId ? "bg-surface-soft text-brand" : "text-ink"}`}>
                            <FileTextIcon aria-hidden="true" className="size-4 shrink-0 text-ink-muted" />
                            <span className="min-w-0"><span className="block truncate font-medium">{draft.content.trim() || "Untitled draft"}</span>
                                {draft.updatedAt && Number.isFinite(Date.parse(draft.updatedAt)) && <time dateTime={draft.updatedAt} className="block text-xs text-ink-muted">{dateFormat.format(new Date(draft.updatedAt))}</time>}
                            </span>
                        </Link>
                    </li>)}
                </ul>}
            </details>
        </div>
        {selected ? <DraftEditor key={`${selected._id}:${reloaded.id === selected._id ? reloaded.version : 0}`} draft={selected} onReload={() => reloadDraft(selected._id)} />
            : selectedId ? (posts.isPending || posts.isError
                ? <DataStatus label="Loading draft..." error={posts.isError ? apiErrorMessage(posts.error) : undefined} onRetry={() => void posts.refetch()} />
                : <section className="space-y-2 rounded-2xl border border-line bg-surface p-6"><h2 className="text-lg font-semibold">Draft unavailable</h2><p className="text-sm text-ink-muted">Open another saved draft or check Scheduler if this post was already scheduled.</p></section>)
            : generationId ? <section aria-labelledby="saved-caption-heading" className="space-y-3 rounded-2xl border border-line bg-surface p-6">
                <h2 id="saved-caption-heading" className="text-lg font-semibold">Use a saved caption</h2>
                <p className="text-sm text-ink-muted">Copy the caption and its attachment into a draft you can edit.</p>
                <button type="button" disabled={create.isPending} onClick={() => void copyGeneration()} className={createClass}>{create.isPending ? "Copying..." : "Use saved caption"}</button>
                {create.isError && <p role="alert" className="text-sm text-negative">{apiErrorMessage(create.error, "Unable to create a draft.")}</p>}
            </section>
            : <ComposePostForm onSaved={draft => setParams({ draft: draft._id })} />}
    </div>;
}
