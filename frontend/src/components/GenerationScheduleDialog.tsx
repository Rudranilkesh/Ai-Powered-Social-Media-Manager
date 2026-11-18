import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ArrowRightIcon, LoaderCircleIcon, XIcon } from "lucide-react";
import toast from "react-hot-toast";
import type { Generation, Post } from "../api/types";
import { canonicalPlatform, contentLimit, isConnectedAccount } from "../api/types";
import { useAccounts, useSchedulePost } from "../api/queries";
import { apiErrorMessage } from "../api/errors";
import DataStatus from "./DataStatus";
import PlatformSelector from "./PlatformSelector";

export default function GenerationScheduleDialog({ generation, onClose, onScheduled }: {
  generation: Generation; onClose: () => void; onScheduled: (post: Post) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const mounted = useRef(false);
  const accounts = useAccounts();
  const schedule = useSchedulePost();
  const [content, setContent] = useState(generation.content);
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [error, setError] = useState("");
  const busy = schedule.isPending;
  const limit = contentLimit(platforms);
  useEffect(() => {
    const element = dialog.current; mounted.current = true; element?.showModal();
    return () => { mounted.current = false; element?.close(); };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const available = new Set((accounts.data ?? []).filter(isConnectedAccount).map(account => canonicalPlatform(account.platform)));
    const scheduledFor = new Date(`${date}T${time}`);
    if (!platforms.length || !platforms.every(platform => available.has(platform))) { setError("Choose at least one connected platform."); return; }
    if (!date || !time || Number.isNaN(scheduledFor.getTime()) || scheduledFor.getTime() <= Date.now()) { setError("Choose a date and time in the future."); return; }
    if (!content.trim() || content.trim().length > limit) { setError(`Provide post content between 1 and ${limit} characters for the selected platforms.`); return; }
    if (platforms.includes("instagram") && !generation.mediaUrl) { setError("Instagram posts require an image. Choose a generation with an image or upload media in Scheduler."); return; }
    submitting.current = true; setError("");
    try {
      const post = await schedule.mutateAsync({
        content: content.trim(), platforms, scheduledFor: scheduledFor.toISOString(),
        ...(generation.mediaUrl ? { mediaUrl: generation.mediaUrl, mediaType: generation.mediaType ?? "image" } : {}),
      });
      if (mounted.current) { toast.success("Post scheduled and saved.", { id: "schedule-post" }); onScheduled(post); }
    } catch (failure) {
      if (mounted.current) setError(apiErrorMessage(failure, "Unable to confirm scheduling. Check the queue before trying again."));
    } finally { submitting.current = false; }
  }
  const fieldClass = "min-h-11 min-w-0 w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 disabled:opacity-60 [color-scheme:light]";
  return <dialog ref={dialog} aria-labelledby="schedule-generation-heading" aria-describedby="schedule-generation-description"
    onCancel={event => { if (busy) event.preventDefault(); else onClose(); }}
    onClick={event => { if (event.target === event.currentTarget && !busy) onClose(); }}
    className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-ink/40 backdrop:backdrop-blur-sm">
    <header className="flex items-center justify-between gap-4 border-b border-line px-6 py-4"><h2 id="schedule-generation-heading" className="text-lg font-semibold">Schedule generated post</h2><button type="button" disabled={busy} onClick={onClose} aria-label="Close scheduling dialog" className="flex size-9 items-center justify-center rounded-full text-ink-muted hover:bg-canvas disabled:opacity-60"><XIcon aria-hidden="true" className="size-4" /></button></header>
    <form onSubmit={submit} className="space-y-5 p-6">
      <p id="schedule-generation-description" className="text-sm text-ink-muted">Edit your post, choose connected platforms, and set a publishing time.</p>
      {accounts.isPending ? <DataStatus label="Loading connected accounts..." /> : accounts.isError ? <DataStatus error={apiErrorMessage(accounts.error)} onRetry={() => { void accounts.refetch(); }} /> :
        <PlatformSelector accounts={accounts.data ?? []} selected={platforms} disabled={busy} onToggle={id => { setPlatforms(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]); setError(""); }} />}
      <div><label htmlFor="generation-content" className="mb-2 block text-xs uppercase text-ink-muted">Post content</label><textarea id="generation-content" rows={5} required disabled={busy} value={content} onChange={event => { setContent(event.target.value); setError(""); }} className={fieldClass} /><p className={`mt-1 text-right text-xs ${content.trim().length > limit ? "text-negative" : "text-ink-muted"}`}>{content.trim().length}/{limit}</p></div>
      {generation.mediaUrl && <img src={generation.mediaUrl} alt="Generated image for this post" className="max-h-64 w-full rounded-xl border border-line bg-canvas object-contain" />}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div><label htmlFor="generation-schedule-date" className="mb-2 block text-xs uppercase text-ink-muted">Date</label><input id="generation-schedule-date" type="date" required disabled={busy} value={date} onChange={event => { setDate(event.target.value); setError(""); }} className={fieldClass} /></div>
        <div><label htmlFor="generation-schedule-time" className="mb-2 block text-xs uppercase text-ink-muted">Time</label><input id="generation-schedule-time" type="time" required disabled={busy} value={time} onChange={event => { setTime(event.target.value); setError(""); }} className={fieldClass} /></div>
      </div>
      <p className="text-xs text-ink-muted">Times use your browser's timezone ({Intl.DateTimeFormat().resolvedOptions().timeZone}).</p>
      {error && <p role="alert" className="text-sm text-negative">{error}</p>}
      <button type="submit" disabled={busy || !platforms.length || accounts.isError || accounts.isPending} aria-busy={busy} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-medium text-on-brand hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60">
        {busy ? <><LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin" />Scheduling...</> : <>Schedule Post<ArrowRightIcon aria-hidden="true" className="size-4" /></>}
      </button>
    </form>
  </dialog>;
}
