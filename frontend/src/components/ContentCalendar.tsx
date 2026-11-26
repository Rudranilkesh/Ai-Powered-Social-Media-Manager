import { useState } from "react";
import type { FormEvent } from "react";
import { apiErrorMessage } from "../api/errors";
import { isoDateTime, localDateTime } from "../api/postTime";
import { useReschedulePost } from "../api/postWorkflow";
import type { Post } from "../api/types";

function shiftDay(date: Date, days: number) {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    return next;
}

function weekStart() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return shiftDay(today, -((today.getDay() + 6) % 7));
}

const control = "rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink hover:border-brand focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-60";

function RescheduleForm({ post, close }: { post: Post; close: () => void }) {
    const mutation = useReschedulePost();
    const [value, setValue] = useState(localDateTime(post.scheduledFor));
    const [error, setError] = useState("");

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const iso = isoDateTime(value);
        if (!iso || new Date(iso).getTime() <= Date.now()) { setError("Choose a date and time in the future."); return; }
        setError("");
        try {
            await mutation.mutateAsync({ id: post._id, scheduledFor: iso, previousScheduledFor: post.scheduledFor });
            close();
        } catch (failure) { setError(apiErrorMessage(failure)); }
    }

    return <form onSubmit={submit} className="space-y-3 rounded-xl border border-line bg-canvas p-4">
        <p className="line-clamp-2 text-sm text-ink">{post.content}</p>
        <label className="block text-sm text-ink">New date and time
            <input type="datetime-local" required disabled={mutation.isPending} value={value} onChange={event => setValue(event.target.value)} className={`${control} mt-1 block w-full sm:w-auto`} />
        </label>
        {error && <p role="alert" className="text-sm text-negative">{error}</p>}
        <div className="flex flex-wrap gap-2"><button type="submit" disabled={mutation.isPending} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-on-brand disabled:opacity-60">{mutation.isPending ? "Saving..." : "Save new time"}</button><button type="button" disabled={mutation.isPending} className={control} onClick={close}>Cancel</button></div>
    </form>;
}

export default function ContentCalendar({ posts }: { posts: Post[] }) {
    const [first, setFirst] = useState(weekStart);
    const [editing, setEditing] = useState<Post | null>(null);
    const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });
    const rangeFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });
    const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
    const upcoming = posts.filter(post => post.status === "scheduled" || post.status === "publishing")
        .sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime());

    return <section aria-labelledby="calendar-heading" className="space-y-4 rounded-2xl border border-line bg-surface p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
            <div><h2 id="calendar-heading" className="text-lg font-semibold text-ink">Weekly calendar</h2><p aria-live="polite" className="mt-1 text-sm text-ink-muted">{rangeFormat.formatRange(first, shiftDay(first, 6))}</p></div>
            <div className="flex flex-wrap gap-2"><button type="button" className={control} onClick={() => setFirst(day => shiftDay(day, -7))}>Previous week</button><button type="button" className={control} onClick={() => setFirst(weekStart())}>This week</button><button type="button" className={control} onClick={() => setFirst(day => shiftDay(day, 7))}>Next week</button></div>
        </div>
        <p className="text-xs text-ink-muted">Times are shown in {Intl.DateTimeFormat().resolvedOptions().timeZone}.</p>
        {editing && <RescheduleForm key={editing._id} post={editing} close={() => setEditing(null)} />}
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-7">
            {Array.from({ length: 7 }, (_, index) => shiftDay(first, index)).map(day => {
                const tomorrow = shiftDay(day, 1);
                const entries = upcoming.filter(post => { const date = new Date(post.scheduledFor); return date >= day && date < tomorrow; });
                return <section key={day.toISOString()} className="min-w-0 space-y-2 rounded-xl border border-line bg-canvas p-3">
                    <h3 className="text-sm font-medium text-ink">{dayFormat.format(day)}</h3>
                    {entries.length === 0 ? <p className="text-xs text-ink-muted">No posts</p> : <ul className="space-y-2">{entries.map(post => <li key={post._id} className="space-y-1 rounded-lg border border-line bg-surface p-2">
                        <time dateTime={post.scheduledFor} className="block text-xs font-medium text-ink">{timeFormat.format(new Date(post.scheduledFor))}</time>
                        <p className="line-clamp-3 break-words text-sm text-ink">{post.content}</p>
                        {post.status === "scheduled" && post.destinations?.length && new Date(post.scheduledFor).getTime() > Date.now()
                            ? <button type="button" className="text-sm font-medium text-brand underline" onClick={() => setEditing(post)}>Reschedule</button>
                            : <p className="text-xs text-ink-muted">{post.status === "publishing" ? "Publishing" : "Scheduled"}</p>}
                    </li>)}</ul>}
                </section>;
            })}
        </div>
    </section>;
}
