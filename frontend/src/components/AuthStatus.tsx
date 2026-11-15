import { LoaderCircleIcon } from "lucide-react";

export default function AuthStatus({ title = "Loading your account...", description, error = false, onRetry }: {
  title?: string;
  description?: string;
  error?: boolean;
  onRetry?: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-4 text-ink">
      <div role={error ? "alert" : "status"} className="w-full max-w-md rounded-2xl border border-line bg-surface p-8 text-center">
        {!error && <LoaderCircleIcon aria-hidden="true" className="mx-auto mb-4 size-6 animate-spin text-brand motion-reduce:animate-none" />}
        <h1 className="text-lg font-semibold">{title}</h1>
        {description && <p className="mt-2 text-sm leading-relaxed text-ink-muted">{description}</p>}
        {error && onRetry && <button type="button" onClick={onRetry} className="mt-5 min-h-11 rounded-full bg-brand px-5 py-2.5 text-sm font-medium text-on-brand transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none">Reload sign-in</button>}
      </div>
    </div>
  );
}
