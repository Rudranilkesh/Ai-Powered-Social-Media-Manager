import { LoaderCircleIcon } from "lucide-react";

export default function AuthStatus({ title = "Loading your account...", description, error = false }: {
  title?: string;
  description?: string;
  error?: boolean;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-4 text-ink">
      <div role={error ? "alert" : "status"} className="w-full max-w-md rounded-2xl border border-line bg-surface p-8 text-center">
        {!error && <LoaderCircleIcon aria-hidden="true" className="mx-auto mb-4 size-6 animate-spin text-brand motion-reduce:animate-none" />}
        <h1 className="text-lg font-semibold">{title}</h1>
        {description && <p className="mt-2 text-sm leading-relaxed text-ink-muted">{description}</p>}
      </div>
    </div>
  );
}
