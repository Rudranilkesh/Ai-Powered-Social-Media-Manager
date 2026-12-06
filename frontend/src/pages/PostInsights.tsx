import { BarChart3Icon, CalendarDaysIcon, ChevronRightIcon, CircleAlertIcon, CircleCheckIcon, ClockIcon, ExternalLinkIcon, FileTextIcon, RefreshCwIcon, SearchIcon } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useRef, useState } from "react";
import { PLATFORMS } from "../assets/assets";
import { apiErrorMessage } from "../api/errors";
import { platformMetrics, publishedPlatforms, usePostInsights } from "../api/postInsights";
import type { InsightRow } from "../api/postInsights";
import { usePosts } from "../api/queries";
import { canonicalPlatform } from "../api/types";
import type { Post } from "../api/types";
import DataStatus from "../components/DataStatus";
import PlatformFilter from "../components/PlatformFilter";

const platformLabel = (id: string) => PLATFORMS.find(item => item.id === id)?.name ?? id;
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const numberFormat = new Intl.NumberFormat();
const dateLabel = (value?: string) => value && Number.isFinite(Date.parse(value)) ? dateFormat.format(new Date(value)) : "Date unavailable";
const publicationDate = (post: Post) => post.publishedAt ?? post.scheduledFor;
const insightStates: Record<InsightRow["status"], { label: string; message?: string }> = {
    synced: { label: "Metrics available" },
    pending: { label: "Sync pending", message: "The latest counts are still syncing. Use Check for updates later." },
    unavailable: { label: "Metrics unavailable", message: "The platform hasn’t supplied metrics for this publication." },
    disconnected: { label: "Reconnect account", message: "Reconnect the publishing account to restore analytics access." },
    access_required: { label: "Access required", message: "Check that your Zernio plan and account permissions include analytics." },
    rate_limited: { label: "Rate limited", message: "The analytics provider is limiting requests. Try again later." },
    error: { label: "Analytics error", message: "The analytics provider couldn’t load this post’s insights. Try again later." },
    publish_failed: { label: "Publishing failed", message: "This account has no counts because the post didn’t publish." },
    not_published: { label: "Not published", message: "Metrics are available after this destination publishes and syncs. Check Scheduler for the publishing status." },
};

function destinationPlatforms(post: Post) {
    return [...new Set([...publishedPlatforms(post), ...(post.destinations ?? []).map(target => target.platform)])];
}

function PublicationInsights({ row }: { row: InsightRow }) {
    const platform = PLATFORMS.find(item => item.id === row.platform);
    const platformId = canonicalPlatform(row.platform);
    const meta = platformId === "instagram" || platformId === "facebook";
    const state = meta && row.status === "access_required"
        ? { label: "Meta access required", message: `Check the Meta analytics authorization for this ${platformLabel(row.platform)} account.` }
        : insightStates[row.status];
    const metrics = platformMetrics[platformId] ?? [];
    const wideColumns = metrics.length === 6 ? "@3xl:grid-cols-6" : metrics.length === 5 ? "@3xl:grid-cols-5" : "@3xl:grid-cols-4";
    const StatusIcon = row.status === "synced" ? CircleCheckIcon : row.status === "pending" ? ClockIcon : CircleAlertIcon;
    const statusClass = row.status === "synced" ? "bg-positive/10 text-positive"
        : row.status === "pending" ? "bg-caution/10 text-caution"
        : row.status === "publish_failed" || row.status === "error" ? "bg-negative/10 text-negative" : "bg-canvas text-ink-muted";
    return <section aria-labelledby={`platform-${row.id}`} className="@container min-w-0 rounded-2xl border border-line bg-surface">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
                {platform && <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-soft text-brand">
                    <platform.icon aria-hidden="true" className="size-5" />
                </span>}
                <div className="min-w-0">
                    <h4 id={`platform-${row.id}`} className="font-semibold text-ink">{platformLabel(row.platform)}</h4>
                    {row.handle && <p className="wrap-anywhere text-xs text-ink-muted">{row.handle}</p>}
                </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${statusClass}`}>
                    <StatusIcon aria-hidden="true" className="size-3.5 shrink-0" />{state.label}
                </span>
                {row.url && <a href={row.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-brand hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-brand">
                    View on {platformLabel(row.platform)}<ExternalLinkIcon aria-hidden="true" className="size-3.5" />
                </a>}
            </div>
        </header>
        <div className="space-y-4 p-4 sm:px-6">
            <dl className={`grid grid-cols-2 gap-2 @sm:grid-cols-3 ${wideColumns}`}>
                {metrics.map(([key, label]) => <div key={key} className="min-w-0 rounded-xl border border-line bg-canvas px-3 py-3 @3xl:px-4">
                    <dt className="wrap-anywhere text-xs font-medium text-ink-muted">{label}</dt>
                    <dd className="mt-1 wrap-anywhere text-xl leading-7 font-semibold tabular-nums text-ink">{row.metrics?.[key] == null
                        ? row.status === "synced"
                            ? <span className="text-xs font-normal text-ink-muted">Unavailable</span>
                            : <><span aria-hidden="true" className="text-ink-muted">—</span><span className="sr-only">No count yet</span></>
                        : numberFormat.format(row.metrics[key])}</dd>
                </div>)}
            </dl>
            {state.message && <p className="rounded-lg bg-canvas px-3 py-2 text-sm leading-relaxed text-ink-muted">{state.message}{" "}
                {row.status === "disconnected" && <Link to="/accounts" className="font-medium text-brand underline">Go to Accounts</Link>}
                {row.status === "publish_failed" && <Link to="/scheduler" className="font-medium text-brand underline">Check publishing in Scheduler</Link>}
            </p>}
            {row.metrics && row.status !== "synced" && <p className="text-xs text-ink-muted">Showing the available counts.</p>}
            {row.updatedAt && <p className="flex items-center gap-2 text-xs text-ink-muted">
                <ClockIcon aria-hidden="true" className="size-3.5 shrink-0" />
                <span>Platform updated <time dateTime={row.updatedAt}>{dateLabel(row.updatedAt)}</time></span>
            </p>}
        </div>
    </section>;
}

export default function PostInsights() {
    const posts = usePosts();
    const [params, setParams] = useSearchParams();
    const [search, setSearch] = useState("");
    const [platform, setPlatform] = useState("");
    const searchInput = useRef<HTMLInputElement>(null);
    const publications = (posts.data ?? []).filter(post => publishedPlatforms(post).length)
        .sort((a, b) => publicationDate(b).localeCompare(publicationDate(a)));
    const filtered = publications.filter(post => (!platform || destinationPlatforms(post).includes(platform)) &&
        post.content.toLowerCase().includes(search.trim().toLowerCase()));
    const requested = params.get("post");
    const selected = requested ? filtered.find(post => post._id === requested) : filtered[0];
    const query = usePostInsights(selected?._id);
    const checkedAt = query.data?.checkedAt;
    const resetSelection = () => { if (requested) setParams({}, { replace: true }); };

    if (posts.isPending) return <DataStatus label="Loading published posts..." />;
    if (!posts.data) return <DataStatus error={apiErrorMessage(posts.error)} onRetry={() => void posts.refetch()} />;

    return <section className="mx-auto w-full max-w-[100rem] space-y-6" aria-labelledby="post-insights-heading">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
            <div>
                <h2 id="post-insights-heading" className="text-2xl font-semibold text-ink">Post performance</h2>
                <p className="mt-1 text-sm text-ink-muted">See how your published posts perform on each social account.</p>
            </div>
            <Link to="/scheduler" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium text-brand hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-brand">
                <CalendarDaysIcon aria-hidden="true" className="size-4" />View Scheduler
            </Link>
        </div>
        {posts.isError && <DataStatus error={apiErrorMessage(posts.error, "Unable to refresh published posts.")} onRetry={() => void posts.refetch()} />}
        {publications.length === 0 ? <div className="space-y-3 rounded-2xl border border-line bg-surface p-8 text-center">
            <BarChart3Icon aria-hidden="true" className="mx-auto size-7 text-brand" />
            <h3 className="font-semibold">No published posts yet</h3>
            <p className="text-sm text-ink-muted">Insights appear here after a post publishes.</p>
            <Link to="/compose" className="inline-block text-sm font-medium text-brand underline focus-visible:outline-2">Compose a post</Link>
        </div> : <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[19rem_minmax(0,1fr)] 2xl:grid-cols-[22rem_minmax(0,1fr)]">
            <section aria-labelledby="published-insights-posts" className="min-w-0 rounded-2xl border border-line bg-surface">
                <div className="space-y-3 border-b border-line p-4">
                    <div className="flex items-center justify-between gap-2 pb-1">
                        <h3 id="published-insights-posts" className="flex items-center gap-2 font-semibold">
                            <FileTextIcon aria-hidden="true" className="size-4 text-brand" />Published posts
                        </h3>
                        <span className="rounded-full bg-canvas px-2.5 py-1 text-xs font-medium tabular-nums text-ink-muted">{filtered.length}</span>
                    </div>
                    <div className="relative">
                        <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
                        <input ref={searchInput} type="search" aria-label="Search published posts" placeholder="Search captions" value={search}
                            onChange={event => { setSearch(event.target.value); resetSelection(); }}
                            className="min-h-11 w-full rounded-xl border border-line bg-canvas pr-3 pl-9 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand" />
                    </div>
                    <PlatformFilter value={platform} onChange={id => { setPlatform(id); resetSelection(); }} />
                </div>
                {filtered.length ? <ul className="max-h-128 space-y-1 overflow-y-auto p-2">
                    {filtered.map(post => <li key={post._id}>
                        <Link to={`/insights?post=${encodeURIComponent(post._id)}`} aria-current={selected?._id === post._id ? "true" : undefined}
                            className={`group flex min-w-0 items-start gap-2 rounded-xl border p-3 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-brand ${selected?._id === post._id ? "border-brand/20 bg-surface-soft" : "border-transparent hover:bg-canvas"}`}>
                            <span className="min-w-0 flex-1">
                                <span className="line-clamp-2 wrap-anywhere text-sm leading-relaxed font-medium text-ink">{post.content || "Published post"}</span>
                                <span className="mt-2 flex flex-wrap gap-1 text-xs text-ink-muted">
                                    {destinationPlatforms(post).map(id => <span key={id} className="rounded-md border border-line bg-surface px-2 py-0.5">{platformLabel(id)}</span>)}
                                </span>
                                <time className="mt-2 block text-xs text-ink-muted" dateTime={publicationDate(post)}>{dateLabel(publicationDate(post))}</time>
                            </span>
                            <ChevronRightIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-muted group-aria-[current=true]:text-brand" />
                        </Link>
                    </li>)}
                </ul> : <div className="space-y-2 p-4 text-sm">
                    <p className="text-ink-muted">No posts match these filters.</p>
                    <button type="button" onClick={() => {
                        setSearch("");
                        setPlatform("");
                        resetSelection();
                        searchInput.current?.focus();
                    }}
                        className="min-h-10 font-medium text-brand underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-brand">Clear filters</button>
                </div>}
            </section>
            <div className="min-w-0 space-y-4">
                {!selected ? <p className="rounded-2xl border border-line bg-surface p-4 text-sm text-ink-muted">{requested ? "This published post is unavailable. Choose another post from the list." : "Select a post to see its insights."}</p> : <>
                    <div className="@container rounded-2xl border border-line bg-surface">
                        <div className="flex flex-col items-start justify-between gap-4 border-b border-line p-4 sm:px-6 @sm:flex-row">
                            <div className="min-w-0 flex-1">
                                <h3 className="text-lg font-semibold">Performance by account</h3>
                                <p role="status" className="mt-1 text-xs leading-relaxed text-ink-muted">
                                    {checkedAt && <>Last checked <time dateTime={checkedAt}>{dateLabel(checkedAt)}</time></>}
                                </p>
                            </div>
                            <button type="button" disabled={query.isFetching} onClick={() => {
                                void posts.refetch({ cancelRefetch: false });
                                void query.refetch();
                            }}
                                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-medium text-on-brand hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-70">
                                <RefreshCwIcon aria-hidden="true" className={`size-4 shrink-0 ${query.isFetching ? "animate-spin motion-reduce:animate-none" : ""}`} />
                                {query.isFetching ? "Checking..." : "Check for updates"}
                            </button>
                        </div>
                        <div className="space-y-2 p-4 sm:px-6">
                            <p className="flex items-center gap-2 text-xs text-ink-muted">
                                <CalendarDaysIcon aria-hidden="true" className="size-3.5 shrink-0" />
                                <span>Published <time dateTime={publicationDate(selected)}>{dateLabel(publicationDate(selected))}</time></span>
                            </p>
                            <p className="line-clamp-4 max-w-[75ch] whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-ink">{selected.content}</p>
                        </div>
                    </div>
                    {query.isPending && <DataStatus label="Loading post insights..." />}
                    {query.isError && <DataStatus error={apiErrorMessage(query.error, "Unable to load post insights.")} onRetry={() => void query.refetch()} />}
                    {query.data && (query.data.rows.length
                        ? query.data.rows.map(row => <PublicationInsights key={row.id} row={row} />)
                        : <p className="text-sm text-ink-muted">No platform metrics are available for this post.</p>)}
                </>}
            </div>
        </div>}
    </section>;
}
