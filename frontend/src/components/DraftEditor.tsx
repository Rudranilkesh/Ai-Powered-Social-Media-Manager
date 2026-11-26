import { useEffect, useRef, useState } from "react";
import { CalendarClockIcon, CheckIcon, ChevronDownIcon, ClockIcon } from "lucide-react";
import { isAxiosError } from "axios";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { apiErrorMessage } from "../api/errors";
import { useScheduleDraft, useUploadPostMedia } from "../api/postWorkflow";
import { isoDateTime, localDateTime } from "../api/postTime";
import { useAccounts } from "../api/queries";
import { canonicalPlatform, contentLimit, isConnectedAccount } from "../api/types";
import type { MediaOption, Post } from "../api/types";
import DraftDestinations from "./DraftDestinations";
import DraftMedia from "./DraftMedia";
import { useDraftAutosave } from "./useDraftAutosave";

const fieldClass = "w-full min-w-0 rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-brand";
const buttonClass = "min-h-11 rounded-xl border border-line px-3 py-2 text-sm font-medium text-brand hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-60";
const primaryButtonClass = "inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-on-brand hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60";

export default function DraftEditor({ draft, onReload }: { draft: Post; onReload: () => Promise<void> }) {
    const { fields, change, flush, status, error, conflict } = useDraftAutosave(draft);
    const accounts = useAccounts();
    const schedule = useScheduleDraft();
    const navigate = useNavigate();
    const active = useRef(false);
    const heading = useRef<HTMLHeadingElement>(null);
    const scheduling = useRef(false);
    const [busy, setBusy] = useState(false);
    const [savingDraft, setSavingDraft] = useState(false);
    const [showScheduling, setShowScheduling] = useState(false);
    const [reloading, setReloading] = useState(false);
    const [scheduleError, setScheduleError] = useState("");
    const [scheduleConflict, setScheduleConflict] = useState(false);
    const [reloadError, setReloadError] = useState("");
    const [date, setDate] = useState(localDateTime(draft.scheduledFor));
    const [now, setNow] = useState(Date.now);
    const { mutateAsync: upload, isPending: uploading } = useUploadPostMedia();
    const [media, setMedia] = useState<MediaOption | Pick<MediaOption, "mediaUrl" | "mediaType"> | undefined>(
        draft.mediaUrl && draft.mediaType ? { mediaUrl: draft.mediaUrl, mediaType: draft.mediaType } : undefined,
    );
    useEffect(() => {
        active.current = true;
        heading.current?.focus();
        const timer = window.setInterval(() => setNow(Date.now()), 30_000);
        return () => { active.current = false; window.clearInterval(timer); };
    }, []);

    function attach(option?: MediaOption) {
        setMedia(option);
        change({ mediaId: option?.id ?? null });
    }

    async function uploadFile(file: File) {
        const uploaded = await upload(file);
        if (active.current) attach(uploaded);
    }

    const targets = fields.targets ?? [];
    const available = (accounts.data ?? []).filter(isConnectedAccount);
    const selectedAccounts = targets.map(target => available.find(account => account._id === target.accountId));
    const accountIssue = accounts.isPending ? "Checking connected accounts..." : accounts.isError ? "Refresh your connected accounts."
        : !targets.length ? "Choose at least one connected account."
        : selectedAccounts.some(account => !account) ? "Remove or reconnect unavailable accounts."
        : targets.some((target, index) => {
            const account = selectedAccounts[index];
            return account && (target.contentOverride?.trim() || fields.content.trim()).length > contentLimit([account.platform]);
        }) ? "Shorten the captions that exceed a platform limit."
        : !media && selectedAccounts.some(account => account && canonicalPlatform(account.platform) === "instagram")
            ? "Add an image or video for Instagram." : "";
    const hasCaption = Boolean(fields.content.trim());
    const scheduledFor = isoDateTime(date);
    const dateReady = Boolean(scheduledFor && new Date(scheduledFor).getTime() > now);
    const requiresReload = conflict || scheduleConflict;
    const editorError = error || (scheduleConflict ? scheduleError : "");
    async function reloadSavedDraft() {
        setReloading(true);
        setReloadError("");
        try { await onReload(); }
        catch (failure) { setReloadError(apiErrorMessage(failure, "Unable to load the saved version. Try again.")); }
        finally { setReloading(false); }
    }

    async function saveDraft() {
        setSavingDraft(true);
        try {
            await flush();
            toast.success("Draft saved for later.", { id: `draft-saved-${draft._id}` });
        } catch { /* The autosave hook displays the error. */ }
        finally { setSavingDraft(false); }
    }

    async function submit() {
        if (scheduling.current || uploading || requiresReload || !hasCaption || accountIssue) return;
        if (!scheduledFor || new Date(scheduledFor).getTime() <= Date.now()) {
            setScheduleError("Choose a valid future date and time."); return;
        }
        scheduling.current = true;
        setBusy(true);
        setScheduleError("");
        try {
            const revision = await flush();
            await schedule.mutateAsync({ id: draft._id, revision, scheduledFor });
            toast.success("Post scheduled and saved.");
            if (active.current) navigate("/scheduler");
        } catch (failure) {
            setScheduleConflict(isAxiosError(failure) && failure.response?.status === 409);
            setScheduleError(apiErrorMessage(failure, "Unable to schedule this draft. Check your queue before trying again."));
        }
        finally { scheduling.current = false; setBusy(false); }
    }

    return <section aria-labelledby="draft-editor-heading" className="min-w-0 space-y-4">
        <header className="space-y-4 rounded-2xl border border-line bg-surface p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                    <h2 ref={heading} id="draft-editor-heading" tabIndex={-1} className="text-xl font-semibold">Edit draft</h2>
                    <p className="text-sm text-ink-muted">Save your post and come back to schedule it whenever you’re ready.</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <span role="status" className={"inline-flex items-center gap-1.5 text-xs font-medium " + (status === "Saved" ? "text-positive" : "text-ink-muted")}>
                        {status === "Saved" ? <CheckIcon aria-hidden="true" className="size-4" /> : <ClockIcon aria-hidden="true" className="size-4" />}
                        {status === "Saved" ? "All changes saved" : error ? "Changes not saved" : status === "Saving..." ? "Saving..." : "Autosave pending"}
                    </span>
                    <button type="button" className={primaryButtonClass} disabled={busy || uploading || savingDraft || requiresReload} onClick={() => void saveDraft()}>{savingDraft ? "Saving draft..." : "Save draft"}</button>
                </div>
            </div>
            {editorError && <div className="space-y-2 rounded-xl border border-negative/20 bg-surface-soft px-3 py-3 text-sm">
                <p role="alert" className="text-negative">{editorError}</p>
                {requiresReload && <>
                    <p className="text-ink-muted">Copy any edits you want to keep before loading the latest saved draft.</p>
                    <button type="button" className={buttonClass} disabled={reloading} onClick={() => void reloadSavedDraft()}>{reloading ? "Loading..." : "Load saved version"}</button>
                    {reloadError && <p role="alert" className="text-negative">{reloadError}</p>}
                </>}
            </div>}
        </header>
        <section aria-labelledby="draft-step-write" className="@container space-y-4 rounded-2xl border border-line bg-surface p-4 sm:p-6">
            <h3 id="draft-step-write" className="text-lg font-semibold">Post content</h3>
            <div className="grid min-w-0 items-start gap-6 @3xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <div className="min-w-0 space-y-4">
                    <div className="space-y-2">
                        <label htmlFor="draft-caption" className="block text-sm font-medium">Main caption</label>
                        <textarea id="draft-caption" placeholder="What would you like to share?" rows={6} maxLength={12000} disabled={busy} className={fieldClass + " block resize-y leading-relaxed"} value={fields.content} onChange={event => change({ content: event.target.value })} />
                    </div>
                </div>
                <DraftMedia media={media} mediaId={fields.mediaId} disabled={busy} uploading={uploading} onAttach={attach} onUpload={uploadFile} />
            </div>
        </section>
        <section aria-labelledby="draft-scheduling-heading" className="rounded-2xl border border-line bg-surface">
            <div className="flex flex-wrap items-start justify-between gap-4 p-4 sm:items-center sm:p-6">
                <div className="flex min-w-0 items-start gap-3">
                    <CalendarClockIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand" />
                    <div className="space-y-1">
                        <h3 id="draft-scheduling-heading" className="text-base font-semibold">Scheduling</h3>
                        <p className="text-sm text-ink-muted">Choose accounts and a publishing time when you’re ready.</p>
                    </div>
                </div>
                <button type="button" aria-expanded={showScheduling} aria-controls="draft-scheduling-fields" disabled={busy}
                    className={buttonClass + " inline-flex shrink-0 items-center gap-2"} onClick={() => setShowScheduling(open => !open)}>
                    {showScheduling ? "Hide scheduling" : "Set up scheduling"}<ChevronDownIcon aria-hidden="true" className={"size-4 " + (showScheduling ? "rotate-180" : "")} />
                </button>
            </div>
            <div id="draft-scheduling-fields" hidden={!showScheduling} className="border-t border-line">
                <div className="space-y-4 p-4 sm:p-6">
                    <h4 id="draft-step-accounts" className="text-sm font-semibold">Publishing accounts</h4>
                    <DraftDestinations accounts={accounts} available={available} targets={targets} caption={fields.content} mediaUrl={media?.mediaUrl} disabled={busy} onChange={next => change({ targets: next })} />
                    <div className="max-w-sm">
                        <label id="draft-step-schedule" htmlFor="draft-date" className="mb-1.5 block text-sm font-semibold">Publishing time</label>
                        <input id="draft-date" type="datetime-local" aria-describedby="draft-timezone" aria-invalid={Boolean(date && !dateReady)}
                            className={fieldClass + " min-h-11"} value={date} disabled={busy} onChange={event => {
                                setDate(event.target.value);
                                setNow(Date.now());
                                if (!scheduleConflict) setScheduleError("");
                                change({ scheduledFor: isoDateTime(event.target.value) });
                            }} />
                        <p id="draft-timezone" className="mt-1.5 text-xs text-ink-muted">Times are shown in {Intl.DateTimeFormat().resolvedOptions().timeZone}.</p>
                        {!dateReady && <p className={"mt-1.5 text-sm " + (date ? "text-negative" : "text-ink-muted")}>Choose a future date and time.</p>}
                    </div>
                    {scheduleError && !requiresReload && <p role="alert" className="text-sm text-negative">{scheduleError}</p>}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-2xl border-t border-line bg-canvas p-4 sm:px-6">
                    <p id="draft-schedule-summary" className="min-w-0 text-sm text-ink-muted">
                        {requiresReload ? "Load the saved draft to continue."
                            : uploading ? "Wait for the media upload to finish."
                            : !hasCaption ? "Add a main caption."
                            : accountIssue || (!dateReady ? "Set a publishing time." : `Ready to schedule for ${targets.length} ${targets.length === 1 ? "account" : "accounts"}.`)}
                    </p>
                    <button type="button" aria-describedby="draft-schedule-summary" className={primaryButtonClass}
                        disabled={busy || uploading || savingDraft || requiresReload || !hasCaption || Boolean(accountIssue) || !dateReady} onClick={() => void submit()}>{busy ? "Scheduling..." : "Schedule draft"}</button>
                </div>
            </div>
        </section>
    </section>;
}
