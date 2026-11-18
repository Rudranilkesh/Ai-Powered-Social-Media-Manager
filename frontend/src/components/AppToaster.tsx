import { XIcon } from "lucide-react";
import toast, { Toaster, ToastBar } from "react-hot-toast";

export default function AppToaster() {
    return <Toaster
        position="top-right"
        toastOptions={{
            className: "app-toast",
            duration: 4000,
            style: {
                background: "var(--color-surface)",
                color: "var(--color-ink)",
                border: "1px solid var(--color-line)",
                borderRadius: "1rem",
                padding: "0.75rem 1rem",
                maxWidth: "min(24rem, calc(100vw - 2rem))",
                fontFamily: "var(--font-sans)",
                fontSize: "0.875rem",
                boxShadow: "0 4px 16px rgb(59 31 29 / 8%)",
            },
            ariaProps: { role: "status", "aria-live": "polite" },
            success: { iconTheme: { primary: "var(--toast-success)", secondary: "var(--color-surface)" } },
            error: {
                duration: 6000,
                iconTheme: { primary: "var(--toast-error)", secondary: "var(--color-surface)" },
            },
            loading: { duration: Infinity, iconTheme: { primary: "var(--color-brand)", secondary: "var(--color-line)" } },
        }}
    >
        {notification => <ToastBar toast={{
            ...notification,
            ariaProps: notification.type === "error" ? { role: "alert", "aria-live": "assertive" } : notification.ariaProps,
        }}>
            {({ icon, message }) => <>
                {icon}
                {message}
                <button
                    type="button"
                    aria-label="Dismiss notification"
                    onClick={() => toast.dismiss(notification.id)}
                    className="ml-2 flex size-8 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-canvas hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                    <XIcon aria-hidden="true" className="size-4" />
                </button>
            </>}
        </ToastBar>}
    </Toaster>;
}
