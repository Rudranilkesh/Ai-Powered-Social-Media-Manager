import { ActivityIcon, ClockIcon, CheckCircleIcon, Share2Icon, SparklesIcon, RefreshCwIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { useDashboard } from "../api/queries";
import { apiErrorMessage } from "../api/errors";
import { useAuthContext } from "../context/auth-context";
import DataStatus from "../components/DataStatus";

const labels: Record<string, string> = {
  POST_PUBLISHED: "Post published", POST_SCHEDULED: "Post scheduled", POST_FAILED: "Publishing failed",
  POST_GENERATED: "Post generated", ACCOUNT_CONNECTED: "Account connected", ACCOUNT_DISCONNECTED: "Account disconnected", AI_REPLY: "AI reply",
};
const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
};

export default function Dashboard() {
  const { user } = useAuthContext();
  const query = useDashboard();
  if (query.isPending) return <DataStatus label="Loading your dashboard..." />;
  if (!query.data) return <DataStatus error={apiErrorMessage(query.error)} onRetry={() => { void query.refetch(); }} />;
  const { stats, activities, firstPost } = query.data;
  const steps = firstPost ? [
    { label: "Connect an account", path: "/accounts", done: firstPost.connected },
    { label: "Create a draft", path: "/compose", done: firstPost.drafted },
    { label: "Schedule your first post", path: "/compose", done: firstPost.scheduled },
  ] : [];
  const cards = [
    { label: "Upcoming Posts", value: stats.scheduled, icon: ClockIcon, path: "/scheduler", description: "Posts waiting to publish" },
    { label: "Published Posts", value: stats.published, icon: CheckCircleIcon, path: "/insights", description: "Published to at least one account" },
    { label: "Connected Accounts", value: stats.connectedAccounts, icon: Share2Icon, path: "/accounts", description: "Connected social profiles" },
    { label: "AI Generations", value: stats.generations, icon: SparklesIcon, path: "/ai-composer", description: "Content saved to your workspace" },
  ];
  return <section aria-labelledby="dashboard-heading" className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 id="dashboard-heading" className="text-2xl font-semibold text-ink">Welcome back{user?.name ? `, ${user.name}` : ""}!</h2>
        <p className="mt-2 text-sm text-ink-muted">Here is your social media activity, saved in your workspace.</p>
      </div>
      <div className="flex flex-wrap gap-2">
      <Link to="/insights" className="inline-flex min-h-10 items-center rounded-full border border-line bg-surface px-4 text-sm font-medium text-brand focus-visible:outline-2">View post insights</Link>
      <button type="button" disabled={query.isFetching} onClick={() => { void query.refetch(); }} className="flex min-h-10 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm text-ink-muted hover:text-brand disabled:opacity-60">
        <RefreshCwIcon aria-hidden="true" className={`size-4 ${query.isFetching ? "animate-spin motion-reduce:animate-none" : ""}`} />
        {query.isFetching ? "Refreshing..." : "Refresh"}
      </button>
      </div>
    </div>
    {query.isError && <DataStatus error={apiErrorMessage(query.error, "Unable to refresh. Showing the last loaded dashboard.")} onRetry={() => { void query.refetch(); }} />}
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(({ label, value, icon: Icon, path, description }) => <div key={label} className="rounded-2xl border border-line bg-surface p-6">
        <dt className="flex items-center justify-between gap-3"><Link to={path} className="text-sm font-medium text-ink-muted hover:text-brand">{label}</Link><Icon aria-hidden="true" className="size-5 text-brand" /></dt>
        <dd className="mt-4"><span className="block text-3xl font-semibold tabular-nums text-ink">{value}</span><span className="mt-2 block text-sm text-ink-muted">{description}</span></dd>
      </div>)}
    </dl>
    {steps.some(step => !step.done) && <section aria-labelledby="first-post-heading" className="space-y-4 rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="first-post-heading" className="font-medium text-ink">Your first post</h2><span className="text-xs text-ink-muted">{steps.filter(step => step.done).length} of {steps.length} complete</span></div>
      <ol className="grid gap-2 sm:grid-cols-3">{steps.map((step, index) => <li key={step.label} className="min-w-0">
        <Link to={step.path} className="flex h-full min-h-11 items-center gap-3 rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-ink hover:border-brand focus-visible:outline-2 focus-visible:outline-brand">
          {step.done ? <CheckCircleIcon aria-hidden="true" className="size-5 shrink-0 text-positive" /> : <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center rounded-full border border-line text-xs text-ink-muted">{index + 1}</span>}
          <span>{step.label}<span className="sr-only">{step.done ? " (complete)" : " (pending)"}</span></span>
        </Link>
      </li>)}</ol>
    </section>}
    {stats.failed > 0 && <p role="status" className="rounded-xl border border-negative/20 bg-surface px-5 py-4 text-sm text-negative">{stats.failed} {stats.failed === 1 ? "post needs" : "posts need"} attention. <Link to="/scheduler" className="font-medium underline">Review failed posts</Link></p>}
    <section aria-labelledby="recent-activity-heading" className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4"><h2 id="recent-activity-heading" className="text-sm font-medium">Recent Activity</h2><span className="text-xs text-ink-muted">{activities.length} recent events</span></div>
      {activities.length === 0 ? <div className="space-y-3 px-6 py-12 text-center text-ink-muted"><ActivityIcon aria-hidden="true" className="mx-auto size-8 text-brand" /><p>No activity yet</p><p className="text-sm">Connect accounts, generate content, and schedule your first post.</p><Link to="/accounts" className="inline-block text-sm font-medium text-brand underline">Connect an account</Link></div> :
        <ul className="divide-y divide-line">{activities.map(activity => <li key={activity._id} className="flex items-start gap-4 px-5 py-5">
          <ActivityIcon aria-hidden="true" className="mt-1 size-5 shrink-0 text-brand" />
          <div className="min-w-0 flex-1"><div className="flex flex-wrap justify-between gap-2"><h3 className="text-sm font-medium">{labels[activity.actionType] ?? "Workspace activity"}</h3><time className="text-xs text-ink-muted" dateTime={activity.createdAt}>{formatDate(activity.createdAt)}</time></div><p className="mt-1 break-words text-sm text-ink-muted">{activity.description}</p></div>
        </li>)}</ul>}
    </section>
  </section>;
}
