import { CalendarDaysIcon, SendIcon } from "lucide-react";
import { PLATFORMS } from "../assets/assets";

export interface SchedulerPost {
  _id: string;
  content: string;
  platforms: string[];
  status: string;
  scheduledFor: string;
  publishedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  mediaType?: string;
  mediaUrl?: string;
}

export interface SchedulerContext {
  posts: SchedulerPost[];
  addScheduledPost: (post: SchedulerPost) => void;
}

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

export default function PostQueuePanel({ title, posts }: {
  title: "Upcoming" | "Published";
  posts: SchedulerPost[];
}) {
  const isPublished = title === "Published";
  const HeadingIcon = isPublished ? SendIcon : CalendarDaysIcon;
  const headingId = `${title.toLowerCase()}-posts-heading`;

  return (
    <section aria-labelledby={headingId} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-4">
        <h3 id={headingId} className="flex items-center gap-2 text-sm font-medium text-slate-900">
          <HeadingIcon aria-hidden="true" className="size-4 text-slate-500" />
          {title}
        </h3>
        <span aria-live="polite" aria-atomic="true" className="flex min-w-5 items-center justify-center rounded-full bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">
          {posts.length}<span className="sr-only"> {title.toLowerCase()} posts</span>
        </span>
      </header>

      {posts.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-slate-500">No {title.toLowerCase()} posts yet.</p>
      ) : (
        <ul aria-label={`${title} posts`} tabIndex={0} className="max-h-96 divide-y divide-slate-100 overflow-y-auto focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-red-500">
          {posts.map((post) => {
            const timestamp = isPublished ? post.publishedAt ?? post.updatedAt ?? post.scheduledFor : post.scheduledFor;
            const date = new Date(timestamp);
            const validDate = !Number.isNaN(date.getTime());

            return (
              <li key={post._id} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-500">
                    {post.platforms.map((platformId) => {
                      const platform = PLATFORMS.find((item) => item.id === platformId);
                      const PlatformIcon = platform?.icon;
                      return (
                        <span key={platformId} title={platform?.name ?? platformId}>
                          {PlatformIcon ? (
                            <><PlatformIcon aria-hidden="true" className="size-4" /><span className="sr-only">{platform?.name}</span></>
                          ) : <span className="text-xs">{platformId}</span>}
                        </span>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    {!isPublished && post.mediaType && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium capitalize text-slate-600">{post.mediaType}</span>
                    )}
                    <time dateTime={validDate ? date.toISOString() : undefined}>
                      {validDate ? dateFormatter.format(date) : "Date unavailable"}
                    </time>
                    {isPublished && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">Published</span>}
                  </div>
                </div>
                <p className="mt-2 line-clamp-2 break-words whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{post.content}</p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
