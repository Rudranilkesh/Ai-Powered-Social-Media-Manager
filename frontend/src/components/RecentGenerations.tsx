import { HistoryIcon, WandSparklesIcon } from "lucide-react";
import { Link } from "react-router-dom";

import type { Generation } from "../api/types";
export type { Generation } from "../api/types";

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

export default function RecentGenerations({ generations, onSchedule }: {
  generations: Generation[];
  onSchedule: (generation: Generation) => void;
}) {
  return (
    <section aria-labelledby="recent-generations-heading" className="space-y-6 border-t border-line pt-12">
      <header className="flex items-center justify-between gap-4">
        <h2 id="recent-generations-heading" className="flex items-center gap-2 text-xl font-medium text-ink">
          <HistoryIcon aria-hidden="true" className="size-5 text-ink-muted" />
          Recent Generations
        </h2>
        <span aria-live="polite" aria-atomic="true" className="shrink-0 rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium tabular-nums text-ink-muted">
          {generations.length} total
        </span>
      </header>

      {generations.length === 0 ? (
        <div className="space-y-3 px-6 py-20 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-surface text-ink-muted/50">
            <WandSparklesIcon aria-hidden="true" className="size-6" />
          </div>
          <p className="text-sm leading-relaxed text-ink-muted">
            No content generated yet. Try generating some content using the AI.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {generations.map((gen) => {
            const date = new Date(gen.createdAt);
            const validDate = !Number.isNaN(date.getTime());

            return (
              <article key={gen._id} className="flex h-full flex-col gap-4 overflow-hidden rounded-2xl border border-line bg-surface p-5 transition-colors hover:border-brand/40 motion-reduce:transition-none">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <time dateTime={validDate ? date.toISOString() : undefined} title={validDate ? date.toLocaleString() : undefined} className="text-xs text-ink-muted">
                    {validDate ? dateFormatter.format(date) : "Date unavailable"}
                  </time>
                  <span className="max-w-full truncate rounded-md bg-surface-soft px-2 py-0.5 text-xs font-medium text-brand">
                    {gen.tone || "Default"}
                  </span>
                </div>

                <p className="line-clamp-3 flex-1 break-words text-sm leading-relaxed text-ink-muted">{gen.content}</p>

                {gen.mediaUrl && (
                  <div className="aspect-video overflow-hidden rounded-xl border border-line bg-canvas">
                    <img
                      src={gen.mediaUrl}
                      alt={gen.prompt ? "AI-generated image for: " + gen.prompt : "AI-generated illustration for this post"}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-contain"
                    />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => onSchedule(gen)}
                  aria-label={`Schedule post created ${validDate ? dateFormatter.format(date) : "on an unknown date"}`}
                  className="mt-auto min-h-10 w-full rounded-lg border border-transparent bg-canvas px-4 py-2 text-sm font-medium text-ink-muted transition-colors hover:border-brand/20 hover:bg-surface-soft hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none"
                >
                  Schedule Post
                </button>
                <Link to={`/compose?generation=${encodeURIComponent(gen._id)}`} className="rounded-lg px-4 py-2 text-center text-sm font-medium text-brand hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-brand">Save as draft</Link>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
