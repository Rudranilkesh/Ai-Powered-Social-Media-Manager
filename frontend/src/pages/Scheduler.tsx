import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ArrowRightIcon, LoaderCircleIcon, RefreshCwIcon, XIcon } from "lucide-react";
import toast from "react-hot-toast";
import { useAccounts, usePosts, useSchedulePost } from "../api/queries";
import { apiErrorMessage } from "../api/errors";
import { canonicalPlatform, contentLimit, isConnectedAccount } from "../api/types";
import DataStatus from "../components/DataStatus";
import PlatformSelector from "../components/PlatformSelector";
import PostQueuePanel from "../components/PostQueuePanel";

export default function Scheduler() {
  const accounts = useAccounts();
  const posts = usePosts();
  const schedule = useSchedulePost();
  const submitting = useRef(false);
  const mounted = useRef(false);
  const pendingToast = useRef<string | null>(null);
  const [content, setContent] = useState("");
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState("");
  const [error, setError] = useState("");
  const limit = contentLimit(platforms);
  const busy = schedule.isPending;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; if (pendingToast.current) toast.dismiss(pendingToast.current); };
  }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const available = new Set((accounts.data ?? []).filter(isConnectedAccount).map(account => canonicalPlatform(account.platform)));
    const scheduledFor = new Date(`${date}T${time}`);
    if (!content.trim()) { setError("Write some content before scheduling your post."); return; }
    if (content.trim().length > limit) { setError(`Keep this post within ${limit} characters for the selected platforms.`); return; }
    if (!platforms.length || !platforms.every(platform => available.has(platform))) { setError("Choose connected platforms before scheduling."); return; }
    if (!date || !time || Number.isNaN(scheduledFor.getTime()) || scheduledFor.getTime() <= Date.now()) { setError("Choose a date and time in the future."); return; }
    if (platforms.includes("instagram") && !file) { setError("Instagram posts require an image or video."); return; }
    submitting.current = true; setError("");
    const notification = toast.loading("Scheduling your post...", { id: "schedule-post" }); pendingToast.current = notification;
    try {
      await schedule.mutateAsync({ content: content.trim(), platforms, scheduledFor: scheduledFor.toISOString(), ...(file ? { media: file } : {}) });
      if (mounted.current) {
        toast.success("Post scheduled and saved.", { id: notification });
        pendingToast.current = null; setContent(""); setFile(null); setPreview(null); setDate(""); setTime("");
      }
    } catch (failure) {
      if (mounted.current) {
        const message = apiErrorMessage(failure, "Unable to confirm scheduling. Check your queue before trying again.");
        setError(message); toast.error(message, { id: notification }); pendingToast.current = null;
      }
    } finally { submitting.current = false; }
  }

  const fieldClass = "block min-h-11 w-full min-w-0 rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 disabled:opacity-60 [color-scheme:light]";
  return <div className="flex flex-col gap-6 lg:flex-row">
    <section aria-labelledby="compose-post-heading" className="w-full shrink-0 rounded-2xl border border-line bg-surface p-6 lg:w-[460px]">
      <h2 id="compose-post-heading" className="mb-6 text-lg font-medium text-ink">Compose Post</h2>
      <form onSubmit={submit} className="space-y-5">
        <div><p className="mb-2 text-xs uppercase text-ink-muted">Platforms</p>
          {accounts.isPending ? <DataStatus label="Loading connected accounts..." /> : accounts.isError ? <DataStatus error={apiErrorMessage(accounts.error)} onRetry={() => { void accounts.refetch(); }} /> :
            <PlatformSelector accounts={accounts.data ?? []} selected={platforms} disabled={busy} onToggle={id => { setPlatforms(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]); setError(""); }} />}
        </div>
        <div><label htmlFor="post-content" className="mb-2 block text-xs uppercase text-ink-muted">Content</label>
          <textarea id="post-content" required rows={5} disabled={busy} placeholder="What do you want to share today?" value={content} onChange={event => { setContent(event.target.value); setError(""); }} className="w-full resize-y rounded-2xl border border-line bg-canvas px-5 py-4 text-sm leading-relaxed text-ink placeholder:text-ink-muted focus:outline-2 focus:outline-brand disabled:opacity-60" />
          <p className={`mt-1 text-right text-xs tabular-nums ${content.trim().length > limit ? "text-negative" : "text-ink-muted"}`}>{content.trim().length}/{limit}</p>
        </div>
        <div><p className="mb-2 text-xs uppercase text-ink-muted">Media (optional)</p>
          {file && preview ? <div className="relative overflow-hidden rounded-xl border border-line bg-canvas">
            {file.type.startsWith("image/") ? <img src={preview} alt={`Preview of ${file.name}`} className="max-h-80 w-full object-contain" /> : <video src={preview} controls aria-label={`Preview of ${file.name}`} className="max-h-80 w-full object-contain" />}
            <button type="button" aria-label="Remove media" disabled={busy} onClick={() => { setFile(null); setPreview(null); }} className="absolute right-2 top-2 flex size-8 items-center justify-center rounded-full bg-ink/75 text-on-brand disabled:opacity-60"><XIcon aria-hidden="true" className="size-4" /></button>
          </div> : <label className="flex min-h-28 cursor-pointer items-center justify-center rounded-xl border border-dashed border-line bg-canvas/30 px-4 py-6 text-center text-sm text-ink-muted hover:bg-surface-soft focus-within:ring-2 focus-within:ring-brand">
            <span>Click to upload an image or video</span><input type="file" accept="image/*,video/*" aria-label="Upload image or video" disabled={busy} className="sr-only" onChange={event => {
              const selected = event.target.files?.[0]; if (!selected) return;
              if ((!selected.type.startsWith("image/") && !selected.type.startsWith("video/")) || selected.size > 10 * 1024 * 1024) { setMediaError("Choose an image or video up to 10 MB."); event.target.value = ""; return; }
              setMediaError(""); setFile(selected); setPreview(URL.createObjectURL(selected));
            }} />
          </label>}
          {mediaError && <p role="alert" className="mt-2 text-sm text-negative">{mediaError}</p>}
          <p className="mt-2 text-xs text-ink-muted">Images and videos, up to 10 MB. Instagram requires media.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div><label htmlFor="scheduled-date" className="mb-2 block text-xs uppercase text-ink-muted">Date</label><input id="scheduled-date" aria-label="Select date" type="date" required disabled={busy} value={date} onChange={event => { setDate(event.target.value); setError(""); }} className={fieldClass} /></div>
          <div><label htmlFor="scheduled-time" className="mb-2 block text-xs uppercase text-ink-muted">Time</label><input id="scheduled-time" aria-label="Select time" type="time" required disabled={busy} value={time} onChange={event => { setTime(event.target.value); setError(""); }} className={fieldClass} /></div>
        </div>
        <p className="text-xs text-ink-muted">Times use your browser's timezone ({timezone}). Publishing is checked every minute.</p>
        {error && <p role="alert" className="text-sm text-negative">{error}</p>}
        <button type="submit" disabled={busy || !content.trim() || content.trim().length > limit || !platforms.length || accounts.isPending || accounts.isError} aria-busy={busy} className="group flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-medium text-on-brand transition-colors enabled:hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-60">
          {busy ? <><LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin" />Scheduling...</> : <>Schedule Post<ArrowRightIcon aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-1" /></>}
        </button>
      </form>
    </section>
    <div className="min-w-0 flex-1 space-y-6">
      <div className="flex justify-end"><button type="button" disabled={posts.isFetching} onClick={() => { void posts.refetch(); }} className="flex min-h-10 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm text-ink-muted"><RefreshCwIcon aria-hidden="true" className={`size-4 ${posts.isFetching ? "animate-spin" : ""}`} />Refresh queue</button></div>
      {posts.isPending && <DataStatus label="Loading saved posts..." />}
      {posts.isError && <DataStatus error={apiErrorMessage(posts.error)} onRetry={() => { void posts.refetch(); }} />}
      {posts.data && <>
        <PostQueuePanel title="Upcoming" posts={posts.data.filter(post => post.status === "scheduled" || post.status === "publishing").sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime())} />
        <PostQueuePanel title="Published" posts={posts.data.filter(post => post.status === "published").sort((a, b) => new Date(b.publishedAt ?? b.updatedAt ?? b.scheduledFor).getTime() - new Date(a.publishedAt ?? a.updatedAt ?? a.scheduledFor).getTime())} />
        <PostQueuePanel title="Needs attention" posts={posts.data.filter(post => post.status === "failed" || post.status === "draft")} />
      </>}
    </div>
  </div>;
}
