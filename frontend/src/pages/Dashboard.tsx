import {
  ActivityIcon,
  ClockIcon,
  CheckCircleIcon,
  Share2Icon,
} from "lucide-react";

type Post = {
  id: string;
  status: "draft" | "scheduled" | "published" | "failed";
};

type Account = {
  id: string;
  status: "connected" | "disconnected";
};

type Activity = {
  id: string;
  type: "scheduled" | "published" | "connected";
  title: string;
  description: string;
  createdAt: string;
};

// Demo fixtures only. Replace with backend responses when available.
const dummyPostsData: Post[] = [
  { id: "post-1", status: "scheduled" },
  { id: "post-2", status: "published" },
  { id: "post-3", status: "draft" },
];

const dummyAccountsData: Account[] = [
  { id: "account-1", status: "connected" },
];

const dummyActivityData: Activity[] = [
  {
    id: "activity-3",
    type: "scheduled",
    title: "Post scheduled",
    description: "Your weekly update was added to the publishing schedule.",
    createdAt: "2026-11-01T10:30:00+05:30",
  },
  {
    id: "activity-2",
    type: "published",
    title: "Post published",
    description: "Your product introduction was successfully published.",
    createdAt: "2026-11-01T09:15:00+05:30",
  },
  {
    id: "activity-1",
    type: "connected",
    title: "Account connected",
    description: "A demo social profile was connected to your workspace.",
    createdAt: "2026-11-01T08:00:00+05:30",
  },
];

const activityIcons = {
  scheduled: ClockIcon,
  published: CheckCircleIcon,
  connected: Share2Icon,
};

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

export default function Dashboard() {
  const stats = {
    scheduled: dummyPostsData.filter((post) => post.status === "scheduled")
      .length,
    published: dummyPostsData.filter((post) => post.status === "published")
      .length,
    connectedAccounts: dummyAccountsData.filter(
      (account) => account.status === "connected",
    ).length,
  };

  const activities = [...dummyActivityData].sort(
    (a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  const statCards = [
    {
      label: "Scheduled Posts",
      value: stats.scheduled,
      icon: ClockIcon,
      description: "Posts planned for publishing",
    },
    {
      label: "Published Posts",
      value: stats.published,
      icon: CheckCircleIcon,
      description: "Successfully published posts",
    },
    {
      label: "Connected Accounts",
      value: stats.connectedAccounts,
      icon: Share2Icon,
      description: "Your connected social profiles",
    },
  ];

  return (
    <section aria-labelledby="dashboard-heading" className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2
            id="dashboard-heading"
            className="text-2xl font-semibold text-ink"
          >
            Welcome back!
          </h2>
          <p className="mt-2 text-sm text-ink-muted">
            Here’s an overview of your social media activity.
          </p>
        </div>

        <p
          id="stats-notice"
          className="rounded-full border border-line bg-surface-soft px-3 py-2 text-xs font-medium text-brand"
        >
          Demo data · Not connected to live activity
        </p>
      </div>

      <dl
        aria-describedby="stats-notice"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        {statCards.map(({ label, value, icon: Icon, description }) => (
          <div
            key={label}
            className="min-w-0 rounded-2xl border border-line bg-surface p-6"
          >
            <dt className="flex items-center justify-between gap-4">
              <span className="text-sm font-medium text-ink-muted">
                {label}
              </span>
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface-soft text-brand">
                <Icon
                  aria-hidden="true"
                  className="size-6"
                  strokeWidth={1.75}
                />
              </span>
            </dt>

            <dd className="mt-4">
              <span className="block text-3xl font-semibold tracking-tight text-ink tabular-nums">
                {value}
              </span>
              <span className="mt-2 block text-sm text-ink-muted">
                {description}
              </span>
            </dd>
          </div>
        ))}
      </dl>

      <section
        aria-labelledby="recent-activity-heading"
        aria-describedby="stats-notice"
        className="overflow-hidden rounded-2xl border border-line bg-surface"
      >
        <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4">
          <h2
            id="recent-activity-heading"
            className="text-sm font-medium text-ink"
          >
            Recent Activity
          </h2>
          <span className="shrink-0 text-xs text-ink-muted">
            {activities.length} {activities.length === 1 ? "event" : "events"}
          </span>
        </div>

        {activities.length === 0 ? (
          <div className="flex min-h-52 flex-col items-center justify-center px-6 py-10 text-center">
            <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-canvas text-ink-muted">
              <ActivityIcon
                aria-hidden="true"
                className="size-6"
                strokeWidth={1.5}
              />
            </div>
            <p className="text-sm font-medium text-ink">No activity yet</p>
            <p className="mt-2 max-w-sm text-xs leading-relaxed text-ink-muted">
              Connect accounts and schedule posts to see events here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {activities.map((activity) => {
              const Icon = activityIcons[activity.type];

              return (
                <li
                  key={activity.id}
                  className="flex items-start gap-4 px-4 py-5 sm:px-6"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-soft text-brand">
                    <Icon
                      aria-hidden="true"
                      className="size-5"
                      strokeWidth={1.75}
                    />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                      <h3 className="text-sm font-medium text-ink">
                        {activity.title}
                      </h3>
                      <time
                        dateTime={activity.createdAt}
                        className="shrink-0 text-xs text-ink-muted"
                      >
                        {dateFormatter.format(new Date(activity.createdAt))}
                      </time>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-ink-muted">
                      {activity.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </section>
  );
}