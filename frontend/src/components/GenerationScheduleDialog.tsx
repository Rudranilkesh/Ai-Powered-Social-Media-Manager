import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ArrowRightIcon, XIcon } from "lucide-react";
import { PLATFORMS } from "../assets/assets";
import type { Generation } from "./RecentGenerations";
import type { SchedulerPost } from "./PostQueuePanel";

export default function GenerationScheduleDialog({ generation, onClose, onScheduled }: {
  generation: Generation;
  onClose: () => void;
  onScheduled: (post: SchedulerPost) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const handleSchedule = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (selectedPlatforms.length === 0) {
      setError("Choose at least one platform.");
      return;
    }
    const scheduledFor = new Date(`${scheduledDate}T${scheduledTime}`);
    if (!scheduledDate || !scheduledTime || Number.isNaN(scheduledFor.getTime()) || scheduledFor.getTime() <= Date.now()) {
      setError("Choose a date and time in the future.");
      return;
    }
    if (!generation.content.trim()) {
      setError("This generation has no content to schedule.");
      return;
    }
    if (selectedPlatforms.includes("twitter") && generation.content.length > 280) {
      setError("Twitter / X posts must be 280 characters or fewer.");
      return;
    }

    const now = new Date().toISOString();
    onScheduled({
      _id: crypto.randomUUID(),
      content: generation.content,
      platforms: [...selectedPlatforms],
      status: "scheduled",
      scheduledFor: scheduledFor.toISOString(),
      createdAt: now,
      updatedAt: now,
      ...(generation.mediaUrl ? { mediaUrl: generation.mediaUrl, mediaType: "image" } : {}),
    });
  };

  const fieldClass = "min-h-11 min-w-0 w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="schedule-generation-heading"
      aria-describedby="schedule-generation-description"
      onCancel={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-slate-900/40 backdrop:backdrop-blur-sm"
    >
      <header className="flex items-start justify-between gap-4 border-b border-line p-5">
        <div>
          <h2 id="schedule-generation-heading" className="text-lg font-semibold">Schedule Post</h2>
          <p id="schedule-generation-description" className="mt-1 text-sm text-ink-muted">Choose where and when to share this post.</p>
        </div>
        <button type="button" autoFocus aria-label="Close scheduling dialog" onClick={onClose} className="flex size-9 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-brand">
          <XIcon aria-hidden="true" className="size-4" />
        </button>
      </header>

      <form onSubmit={handleSchedule} className="space-y-5 p-5">
        <div className="space-y-3 rounded-xl border border-line bg-canvas p-3">
          <p className="max-h-32 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed text-ink-muted">{generation.content}</p>
          {generation.mediaUrl && <img src={generation.mediaUrl} alt="Image attached to this post" className="max-h-48 w-full rounded-lg object-contain" />}
        </div>

        <fieldset>
          <legend className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-muted">Platforms</legend>
          <div className="flex flex-wrap gap-2">
            {PLATFORMS.map((platform) => {
              const active = selectedPlatforms.includes(platform.id);
              return (
                <button key={platform.id} type="button" aria-pressed={active}
                  onClick={() => {
                    setSelectedPlatforms((current) => current.includes(platform.id) ? current.filter((id) => id !== platform.id) : [...current, platform.id]);
                    setError("");
                  }}
                  className={"inline-flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none " + (active ? "border-brand bg-surface-soft text-brand" : "border-line text-ink-muted hover:border-brand/40 hover:bg-canvas")}
                >
                  <platform.icon aria-hidden="true" className="size-4" />
                  {platform.name}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor="generation-schedule-date" className="mb-2 block text-xs font-medium uppercase tracking-wide text-ink-muted">Date</label>
            <input id="generation-schedule-date" type="date" required value={scheduledDate} onChange={(event) => { setScheduledDate(event.target.value); setError(""); }} className={fieldClass} />
          </div>
          <div className="min-w-0">
            <label htmlFor="generation-schedule-time" className="mb-2 block text-xs font-medium uppercase tracking-wide text-ink-muted">Time</label>
            <input id="generation-schedule-time" type="time" required value={scheduledTime} onChange={(event) => { setScheduledTime(event.target.value); setError(""); }} className={fieldClass} />
          </div>
        </div>
        <p className="text-xs text-ink-muted">Uses your local time. Demo posts are kept until you refresh the page.</p>
        {error && <p role="alert" className="text-sm font-medium text-brand">{error}</p>}
        <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-4">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-line px-4 py-2 text-sm font-medium text-ink-muted hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Cancel</button>
          <button type="submit" className="group inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 py-2 text-sm font-semibold text-on-brand shadow-sm transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none">
            Schedule Post
            <ArrowRightIcon aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
          </button>
        </div>
      </form>
    </dialog>
  );
}
