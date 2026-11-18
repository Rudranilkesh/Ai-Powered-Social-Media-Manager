import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeftIcon, CreditCardIcon } from "lucide-react";
import { useAuthContext } from "../context/auth-context";
import { plans } from "../config/plans";

export default function Billing() {
    const { user } = useAuthContext();
    const [search] = useSearchParams();
    const selected = plans.find(plan => plan.id === search.get("plan")) ?? plans[0];
    return <main className="min-h-screen bg-canvas px-5 py-10 text-ink sm:px-8">
        <div className="mx-auto max-w-5xl space-y-8">
            <Link to={user ? "/dashboard" : "/"} className="inline-flex min-h-11 items-center gap-2 text-sm text-brand hover:underline"><ArrowLeftIcon aria-hidden="true" className="size-4" />{user ? "Back to workspace" : "Back to home"}</Link>
            <header><p className="mb-2 text-sm font-semibold text-brand">SocialSync AI</p><h1 className="font-serif text-4xl">Plans &amp; billing</h1><p className="mt-3 max-w-2xl text-ink-muted">Billing preview. No payments, trials, or subscription changes are processed here.</p></header>
            <section aria-labelledby="current-access" className="rounded-2xl border border-line bg-surface p-6">
                <h2 id="current-access" className="text-lg font-semibold">Current access</h2>
                <p className="mt-2 text-sm text-ink-muted">{user ? user.email + " · " : ""}Development access is free. External AI and social platform usage limits still apply.</p>
            </section>
            <div role="group" aria-label="Preview a plan" className="grid gap-4 md:grid-cols-3">
                {plans.map(plan => <Link key={plan.id} to={`/billing?plan=${plan.id}`} aria-current={plan.id === selected.id ? "true" : undefined} className={`rounded-2xl border bg-surface p-6 transition-colors hover:border-brand focus-visible:outline-brand ${plan.id === selected.id ? "border-brand ring-1 ring-brand" : "border-line"}`}>
                    <h2 className="font-semibold">{plan.name}</h2><p className="mt-2 text-2xl font-semibold">{plan.price}<span className="text-sm font-normal text-ink-muted">{plan.period}</span></p><p className="mt-2 text-sm text-ink-muted">{plan.description}</p>
                </Link>)}
            </div>
            <section aria-labelledby="plan-preview" className="rounded-2xl border border-line bg-surface p-6">
                <div className="flex items-center gap-3"><CreditCardIcon aria-hidden="true" className="size-5 text-brand" /><h2 id="plan-preview" className="text-lg font-semibold">{selected.name} preview</h2></div>
                <ul className="my-5 list-inside list-disc space-y-2 text-sm text-ink-muted">{selected.features.map(feature => <li key={feature}>{feature}</li>)}</ul>
                {selected.id === "starter" ? <Link to={user ? "/dashboard" : "/signup"} className="inline-flex min-h-11 items-center rounded-full bg-brand px-6 text-sm font-semibold text-on-brand hover:bg-brand-hover">{user ? "Open workspace" : "Create a free account"}</Link> : <>
                    <button type="button" disabled className="min-h-11 rounded-full bg-surface-soft px-6 text-sm font-semibold text-ink-muted disabled:cursor-not-allowed">Checkout unavailable</button>
                    <p className="mt-3 text-sm text-ink-muted">A payment provider and confirmed plan limits are needed before this plan can be enabled. Your current access is unchanged.</p>
                </>}
            </section>
        </div>
    </main>;
}
