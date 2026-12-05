import { useEffect, useRef, useState } from "react";
import { ArrowRightIcon, LoaderCircleIcon, XIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { apiErrorMessage } from "../api/errors";
import { isoDateTime } from "../api/postTime";
import { useCreateDraft, useUploadPostMedia } from "../api/postWorkflow";
import { useAccounts, useSchedulePost } from "../api/queries";
import { contentLimit, isConnectedAccount } from "../api/types";
import type { Post } from "../api/types";
import DataStatus from "./DataStatus";
import PlatformSelector from "./PlatformSelector";

const fieldClass = "block min-h-11 w-full min-w-0 rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 disabled:opacity-60 [color-scheme:light]";
const labelClass = "mb-2 block text-xs font-medium uppercase tracking-wide text-ink-muted";

export default function ComposePostForm({ onSaved }: { onSaved: (post: Post) => void }) {
    const accounts = useAccounts();
    const schedule = useSchedulePost();
    const createDraft = useCreateDraft();
    const upload = useUploadPostMedia();
    const navigate = useNavigate();
    const submitting = useRef(false);
    const mounted = useRef(false);
    const pendingToast = useRef<string | null>(null);
    const savedUpload = useRef<{ file: File; id: string } | null>(null);
    const [operation, setOperation] = useState<"save" | "schedule" | null>(null);
    const [content, setContent] = useState("");
    const [platforms, setPlatforms] = useState<string[]>([]);
    const [date, setDate] = useState("");
    const [time, setTime] = useState("");
    const [attachment, setAttachment] = useState<{ file: File; preview: string } | null>(null);
    const [mediaError, setMediaError] = useState("");
    const [error, setError] = useState("");
    const limit = contentLimit(platforms);
    const busy = operation !== null;
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            if (pendingToast.current) toast.dismiss(pendingToast.current);
        };
    }, []);
    useEffect(() => () => { if (attachment) URL.revokeObjectURL(attachment.preview); }, [attachment]);

    function chooseFile(file?: File) {
        if (!file) return;
        if (!file.size || file.size > 10 * 1024 * 1024 || !/^(image|video)\//.test(file.type)) {
            setMediaError("Choose an image or video up to 10 MB.");
            return;
        }
        savedUpload.current = null;
        setError("");
        setMediaError("");
        setAttachment({ file, preview: URL.createObjectURL(file) });
    }

    async function submit(action: "save" | "schedule") {
        if (submitting.current) return;
        const caption = content.trim();
        const selectedAccounts = (accounts.data ?? []).filter(account => isConnectedAccount(account) && platforms.includes(account.platform));
        const scheduledFor = date && time ? isoDateTime(`${date}T${time}`) : null;
        const file = attachment?.file;
        if (action === "schedule") {
            if (!caption) { setError("Write some content before scheduling your post."); return; }
            if (caption.length > limit) { setError(`Keep this post within ${limit} characters for the selected platforms.`); return; }
            if (!platforms.length || !platforms.every(platform => selectedAccounts.some(account => account.platform === platform)) || accounts.isError) {
                setError("Choose connected platforms before scheduling."); return;
            }
            if (!scheduledFor || Date.parse(scheduledFor) <= Date.now()) { setError("Choose a date and time in the future."); return; }
            if (platforms.includes("instagram") && !file) { setError("Instagram posts require an image or video."); return; }
        } else {
            if (!caption && !file) return;
            if (selectedAccounts.length > 8) { setError("A draft can include up to 8 publishing accounts. Select fewer platforms to save this draft."); return; }
        }

        submitting.current = true;
        setOperation(action);
        setError("");
        const notification = toast.loading(action === "schedule" ? "Scheduling your post..." : "Saving your draft...", { id: "compose-post" });
        pendingToast.current = notification;
        try {
            if (action === "schedule" && scheduledFor) {
                await schedule.mutateAsync({ content: caption, platforms, scheduledFor, ...(file ? { media: file } : {}) });
                if (!mounted.current) return;
                toast.success("Post scheduled and saved.", { id: notification });
                pendingToast.current = null;
                navigate("/scheduler");
            } else {
                let mediaId: string | undefined;
                if (file) {
                    mediaId = savedUpload.current?.file === file ? savedUpload.current.id : (await upload.mutateAsync(file)).id;
                    savedUpload.current = { file, id: mediaId };
                }
                const draft = await createDraft.mutateAsync({
                    content, mediaId, scheduledFor, targets: selectedAccounts.map(account => ({ accountId: account._id })),
                });
                if (!mounted.current) return;
                toast.success("Draft saved for later.", { id: notification });
                pendingToast.current = null;
                onSaved(draft);
            }
        } catch (failure) {
            if (!mounted.current) return;
            const message = apiErrorMessage(failure, action === "schedule"
                ? "Unable to confirm scheduling. Check Scheduler before trying again."
                : "Unable to save your draft. Your edits are still here.");
            setError(message);
            toast.error(message, { id: notification });
            pendingToast.current = null;
        } finally {
            submitting.current = false;
            if (mounted.current) setOperation(null);
        }
    }

    return <section aria-labelledby="compose-post-heading" className="min-w-0 rounded-2xl border border-line bg-surface p-4 sm:p-6">
        <h2 id="compose-post-heading" className="mb-6 text-lg font-semibold text-ink">Write your post</h2>
        <form onSubmit={event => { event.preventDefault(); void submit("schedule"); }} className="space-y-5">
            <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <div className="min-w-0 space-y-5">
                    <fieldset className="min-w-0">
                        <legend className={labelClass}>Platforms</legend>
                        {accounts.isPending ? <DataStatus label="Loading connected accounts..." /> : accounts.isError
                            ? <DataStatus error={apiErrorMessage(accounts.error)} onRetry={() => { void accounts.refetch(); }} />
                            : <PlatformSelector accounts={accounts.data ?? []} selected={platforms} disabled={busy} onToggle={id => {
                                setPlatforms(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
                                setError("");
                            }} />}
                    </fieldset>
                    <div>
                        <label htmlFor="post-content" className={labelClass}>Content</label>
                        <textarea id="post-content" required rows={5} maxLength={12000} disabled={busy} aria-describedby="post-content-limit"
                            placeholder="What do you want to share today?" value={content} onChange={event => { setContent(event.target.value); setError(""); }}
                            className="block w-full resize-y rounded-2xl border border-line bg-canvas px-4 py-4 text-sm leading-relaxed text-ink focus:outline-2 focus:outline-brand disabled:opacity-60" />
                        <p id="post-content-limit" className={`mt-2 text-right text-xs tabular-nums ${content.trim().length > limit ? "text-negative" : "text-ink-muted"}`}>
                            {content.trim().length}/{limit}{content.trim().length > limit && " · Shorten the caption before scheduling."}
                        </p>
                    </div>
                </div>
                <div className="@container min-w-0 space-y-5 border-t border-line pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
                    <div>
                        <p className={labelClass}>Media (optional)</p>
                        {attachment ? <div className="rounded-xl border border-line bg-canvas">
                            <div className="flex max-h-72 min-w-0 justify-center p-2">
                                {attachment.file.type.startsWith("image/")
                                    ? <img src={attachment.preview} alt={`Preview of ${attachment.file.name}`} className="max-h-68 min-w-0 max-w-full object-contain" />
                                    : <video src={attachment.preview} controls aria-label={`Preview of ${attachment.file.name}`} className="max-h-68 min-w-0 max-w-full object-contain" />}
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-xl border-t border-line bg-surface px-3 py-2">
                                <span className="min-w-0 text-sm text-ink-muted [overflow-wrap:anywhere]">{attachment.file.name}</span>
                                <button type="button" disabled={busy} onClick={() => { setAttachment(null); savedUpload.current = null; setError(""); }}
                                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-brand hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-60"><XIcon aria-hidden="true" className="size-4" />Remove media</button>
                            </div>
                        </div> : <label className="flex min-h-28 cursor-pointer items-center justify-center rounded-xl border border-dashed border-line bg-canvas/30 px-4 py-6 text-center text-sm text-ink-muted hover:bg-surface-soft focus-within:ring-2 focus-within:ring-brand">
                            <span>Click to upload an image or video</span>
                            <input type="file" accept="image/*,video/*" aria-label="Upload image or video" disabled={busy} className="sr-only" onChange={event => {
                                chooseFile(event.target.files?.[0]); event.target.value = "";
                            }} />
                        </label>}
                        {mediaError && <p role="alert" className="mt-2 text-sm text-negative">{mediaError}</p>}
                        <p className="mt-2 text-xs text-ink-muted">Images and videos up to 10 MB. Instagram requires media.</p>
                    </div>
                    <div className="grid grid-cols-1 gap-3 @xs:grid-cols-2">
                        <div><label htmlFor="scheduled-date" className={labelClass}>Date</label><input id="scheduled-date" aria-label="Select date" type="date" required disabled={busy} value={date} onChange={event => { setDate(event.target.value); setError(""); }} className={fieldClass} /></div>
                        <div><label htmlFor="scheduled-time" className={labelClass}>Time</label><input id="scheduled-time" aria-label="Select time" type="time" required disabled={busy} value={time} onChange={event => { setTime(event.target.value); setError(""); }} className={fieldClass} /></div>
                    </div>
                    <p className="text-xs text-ink-muted">Publishing time uses {timezone}.</p>
                </div>
            </div>
            {error && <p role="alert" className="text-sm text-negative">{error}</p>}
            <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-4">
                <button type="button" disabled={busy || (!content.trim() && !attachment)} onClick={() => void submit("save")}
                    className="min-h-11 rounded-xl border border-line px-4 py-2 text-sm font-medium text-brand hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-60">{operation === "save" ? "Saving draft..." : "Save draft"}</button>
                <button type="submit" disabled={busy || !content.trim() || content.trim().length > limit || !platforms.length || accounts.isPending || accounts.isError}
                    aria-busy={operation === "schedule"} className="group inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-on-brand enabled:hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60 sm:flex-none">
                    {operation === "schedule" ? <><LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />Scheduling...</>
                        : <>Schedule Post<ArrowRightIcon aria-hidden="true" className="size-4" /></>}
                </button>
            </div>
        </form>
    </section>;
}
