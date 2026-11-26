import { useState } from "react";
import { PlusIcon, RefreshCwIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { usePosts } from "../api/queries";
import { apiErrorMessage } from "../api/errors";
import ContentCalendar from "../components/ContentCalendar";
import DataStatus from "../components/DataStatus";
import PostQueuePanel from "../components/PostQueuePanel";

export default function Scheduler() {
  const posts = usePosts();
  const [view, setView] = useState<"queue" | "calendar">("queue");

  return <div className="mx-auto max-w-5xl space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div role="group" aria-label="Scheduler view" className="flex flex-wrap gap-2">
        {([["queue", "Queue"], ["calendar", "Weekly calendar"]] as const).map(([id, label]) => <button key={id} type="button"
          aria-pressed={view === id} onClick={() => setView(id)}
          className={"min-h-10 rounded-full border border-line px-4 py-2 text-sm focus-visible:outline-2 focus-visible:outline-brand " + (view === id ? "bg-brand text-on-brand" : "bg-surface text-ink")}>{label}</button>)}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={posts.isFetching} onClick={() => { void posts.refetch(); }}
          className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm text-ink-muted focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-60">
          <RefreshCwIcon aria-hidden="true" className={"size-4 " + (posts.isFetching ? "animate-spin motion-reduce:animate-none" : "")} />Refresh queue
        </button>
        <Link to="/compose" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-brand px-4 text-sm font-medium text-on-brand hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
          <PlusIcon aria-hidden="true" className="size-4" />New post
        </Link>
      </div>
    </div>
    {posts.isPending && <DataStatus label="Loading saved posts..." />}
    {posts.isError && <DataStatus error={apiErrorMessage(posts.error)} onRetry={() => { void posts.refetch(); }} />}
    {posts.data && (view === "calendar" ? <ContentCalendar posts={posts.data} /> : <>
      <PostQueuePanel title="Upcoming" posts={posts.data.filter(post => post.status === "scheduled" || post.status === "publishing").sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime())} />
      <PostQueuePanel title="Published" posts={posts.data.filter(post => post.status === "published").sort((a, b) => new Date(b.publishedAt ?? b.updatedAt ?? b.scheduledFor).getTime() - new Date(a.publishedAt ?? a.updatedAt ?? a.scheduledFor).getTime())} />
      <PostQueuePanel title="Needs attention" posts={posts.data.filter(post => post.status === "failed")} />
    </>)}
  </div>;
}
