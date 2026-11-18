import { useState } from "react";
import type { FormEvent } from "react";
import axios from "axios";
import { useAuthContext } from "../context/auth-context";

export default function LinkAccount() {
    const { linkAccount, logout } = useAuthContext();
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        setBusy(true); setError("");
        try { await linkAccount(password); }
        catch (error) {
            setError(axios.isAxiosError(error) && error.response?.status === 429
                ? "Too many attempts. Please wait 15 minutes before trying again."
                : "Unable to link your account. Check your existing password and try again.");
        } finally { setPassword(""); setBusy(false); }
    }
    return <main className="flex min-h-screen items-center justify-center bg-canvas p-4 text-ink">
        <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-8">
            <h1 className="text-xl font-semibold">Keep your existing workspace</h1>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">An account already exists for your verified email. Enter its original SocialSync AI password once to link it to Clerk and keep your posts and accounts.</p>
            <form onSubmit={submit} className="mt-6 space-y-4">
                <label htmlFor="legacy-password" className="block text-sm font-medium">Existing account password</label>
                <input id="legacy-password" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} disabled={busy} className="min-h-11 w-full rounded-full border border-line bg-canvas px-4 text-ink focus:outline-2 focus:outline-brand" />
                {error && <p role="alert" className="text-sm text-negative">{error}</p>}
                <button disabled={busy} className="min-h-11 w-full rounded-full bg-brand px-5 py-2.5 text-sm font-medium text-on-brand hover:bg-brand-hover disabled:opacity-60">{busy ? "Linking account..." : "Link account"}</button>
            </form>
            <button type="button" disabled={busy} onClick={() => { void logout().catch(() => setError("Unable to sign out. Please try again.")); }} className="mt-4 min-h-11 w-full text-sm text-ink-muted hover:text-ink">Sign out</button>
        </div>
    </main>;
}
