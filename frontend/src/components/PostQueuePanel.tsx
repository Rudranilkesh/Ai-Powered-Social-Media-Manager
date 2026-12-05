import { AlertCircleIcon, CalendarDaysIcon, SendIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { PLATFORMS } from "../assets/assets";
import type { Post } from "../api/types";
import DestinationResults from "./DestinationResults";
export type { Post as SchedulerPost } from "../api/types";

export default function PostQueuePanel({ title, posts }: { title: "Upcoming" | "Published" | "Needs attention"; posts: Post[] }) {
  const published = title === "Published";
  const HeadingIcon = published ? SendIcon : title === "Needs attention" ? AlertCircleIcon : CalendarDaysIcon;
  const headingId = title.toLowerCase().replaceAll(" ", "-") + "-posts-heading";
  return <section aria-labelledby={headingId} className="overflow-hidden rounded-2xl border border-line bg-surface">
    <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-4"><h3 id={headingId} className="flex items-center gap-2 text-sm font-medium text-ink"><HeadingIcon aria-hidden="true" className="size-4 text-ink-muted" />{title}</h3><span aria-live="polite" className="rounded-full bg-canvas px-2 py-0.5 text-xs tabular-nums text-ink-muted">{posts.length}<span className="sr-only"> {title.toLowerCase()} posts</span></span></header>
    {posts.length === 0 ? <p className="px-4 py-8 text-center text-sm text-ink-muted">{title === "Needs attention" ? "No posts need attention." : published ? "No fully published posts yet." : "No upcoming posts yet."}</p> :
      <ul aria-label={`${title} posts`} tabIndex={0} className="max-h-[36rem] divide-y divide-line overflow-y-auto focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-brand">
        {posts.map(post => {
          const date = new Date(published ? post.publishedAt ?? post.updatedAt ?? post.scheduledFor : post.scheduledFor);
          const valid = !Number.isNaN(date.getTime());
          const partiallyPublished = post.status === "failed" && post.destinations?.some(target => target.status === "published");
          const status = post.status === "publishing" ? "Publishing" : partiallyPublished ? "Partially published" : post.status === "failed" ? "Needs attention" : published ? "Published" : "Scheduled";
          return <li key={post._id} className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2 text-ink-muted">{post.platforms.map(id => {
                const platform = PLATFORMS.find(item => item.id === id);
                return <span key={id} title={platform?.name ?? id}>{platform ? <><platform.icon aria-hidden="true" className="size-4" /><span className="sr-only">{platform.name}</span></> : id}</span>;
              })}</div>
              <span className={`rounded-full px-2 py-0.5 text-xs ${post.status === "failed" ? "bg-negative/10 text-negative" : published ? "bg-positive/10 text-positive" : "bg-canvas text-ink-muted"}`}>{status}</span>
            </div>
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">{post.content}</p>
            {post.mediaUrl && <div className="overflow-hidden rounded-lg border border-line bg-canvas">{post.mediaType === "video" ? <video src={post.mediaUrl} controls preload="metadata" aria-label="Scheduled post video" className="max-h-60 w-full object-contain" /> : <img src={post.mediaUrl} alt="Post attachment" loading="lazy" className="max-h-60 w-full object-contain" />}</div>}
            <time dateTime={valid ? date.toISOString() : undefined} className="block text-xs text-ink-muted">{valid ? date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Date unavailable"}</time>
            {(published || post.destinations?.some(target => target.status === "published")) && <Link to={`/insights?post=${encodeURIComponent(post._id)}`} className="inline-block text-sm font-medium text-brand underline focus-visible:outline-2">View post insights</Link>}
            {post.publishError && <p className="text-xs leading-relaxed text-negative">{post.publishError}</p>}
            {!!post.destinations?.length && <DestinationResults postId={post._id} destinations={post.destinations} />}
          </li>;
        })}
      </ul>}
  </section>;
}
