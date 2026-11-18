import { Link } from "react-router-dom";
import { useAuthContext } from "../../context/auth-context";
import { useDashboard } from "../../api/queries";
import DataStatus from "../DataStatus";
import { apiErrorMessage } from "../../api/errors";
import { ArrowRightIcon, DotIcon } from "lucide-react";

export default function Hero() {
    const { user } = useAuthContext();
    const dashboard = useDashboard();
    const stats = dashboard.data?.stats;
    return (
        <section className="relative overflow-hidden">
            {/* Subtle grid */}
            <div className="absolute inset-0 bg-[linear-gradient(color-mix(in_srgb,var(--color-line)_50%,transparent)_1px,transparent_1px),linear-gradient(90deg,color-mix(in_srgb,var(--color-line)_50%,transparent)_1px,transparent_1px)] bg-size-[56px_56px] pointer-events-none" />

            {/* Brand glow */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[560px] bg-[radial-gradient(ellipse_at_center,color-mix(in_srgb,var(--color-brand)_8%,transparent)_0%,transparent_70%)] pointer-events-none" />

            <div className="relative max-w-6xl mx-auto px-5 sm:px-8 pt-20 pb-12 text-center">
                {/* Badge */}
                <div className="inline-flex items-center gap-2 bg-surface-soft border border-line text-brand text-sm px-3.5 py-1.5 rounded-full mb-8">
                    <span className="size-1.5 bg-brand rounded-full" />
                    AI-Powered Social Media Automation
                </div>

                {/* Headline */}
                <h1 className="font-serif text-5xl sm:text-6xl md:text-7xl xl:text-8xl text-ink">
                    Schedule smarter.
                    <br />
                    <span className="text-brand italic">Grow faster.</span>
                </h1>

                {/* Subheadline */}
                <p className="mt-7 text-ink-muted max-w-2xl mx-auto">Create captions with AI, add media, and schedule posts to your connected social accounts. Follow your queue and confirmed publications in SocialSync AI.</p>

                {/* CTAs */}
                <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
                    <Link to={user ? "/dashboard" : "/signup"} className="bg-brand text-on-brand rounded-full font-medium hover:bg-brand-hover hover:shadow-[0_8px_24px_color-mix(in_srgb,var(--color-brand)_35%,transparent)] inline-flex items-center gap-2 text-[15px] px-8 py-3.5 w-full sm:w-auto justify-center transition-all">
                        {user ? "Open dashboard" : "Start for free"} <ArrowRightIcon className="size-4" />
                    </Link>
                    <a href="#how-it-works" className="bg-transparent text-ink border-[1.5px] border-line rounded-full font-medium hover:bg-brand/5 hover:border-brand/20 inline-flex items-center gap-2 text-[15px] px-8 py-3.5 w-full sm:w-auto backdrop-blur justify-center transition-all">
                        See how it works
                    </a>
                </div>

                <p className="mt-5 text-xs text-ink-muted">Free development access · No credit card required</p>
            </div>

            {/* Live workspace summary */}
            <div className="relative max-w-5xl mx-auto px-5 sm:px-8 pb-0">
                <div className="rounded-t-2xl overflow-hidden border border-line border-b-0">
                    {/* Browser chrome */}
                    <div className="flex items-center gap-2 px-4 py-3" style={{ background: "var(--color-line)", borderBottom: "1px solid var(--color-line)" }}>
                        <div className="w-3 h-3 rounded-full bg-negative" />
                        <div className="w-3 h-3 rounded-full bg-caution" />
                        <div className="w-3 h-3 rounded-full bg-positive" />
                        <div className="flex-1 mx-4 rounded-md h-5 max-w-xs bg-surface/80" />
                    </div>

                    {/* Workspace content */}
                    <div className="p-6" style={{ background: "var(--color-canvas)" }}>
                        {/* Stat row */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
                            {[
                                { val: stats?.scheduled ?? "—", label: "Upcoming" },
                                { val: stats?.published ?? "—", label: "Published" },
                                { val: stats?.connectedAccounts ?? "—", label: "Accounts" },
                                { val: stats?.generations ?? "—", label: "Generations" },
                            ].map((s) => (
                                <div key={s.label} className="rounded-xl p-4 bg-surface" style={{ border: "1px solid var(--color-line)" }}>
                                    <div className="text-2xl font-bold text-ink tabular-nums">{s.val}</div>
                                    <div className="text-xs text-ink-muted mt-1">{s.label}</div>
                                </div>
                            ))}
                        </div>

                        {/* Activity list */}
                        <div className="rounded-xl p-4 space-y-3 bg-surface" style={{ border: "1px solid var(--color-line)" }}>
                            <div className="text-[10px] font-semibold text-ink-muted uppercase tracking-widest mb-3">Recent Activity</div>
                            {!user ? <p className="text-sm text-ink-muted"><Link to="/login" className="text-brand underline underline-offset-4">Sign in</Link> to see your live workspace. Your data is visible only to you.</p> : <>
                                {dashboard.isPending && <DataStatus label="Loading your workspace..." />}
                                {dashboard.isError && <DataStatus error={apiErrorMessage(dashboard.error)} onRetry={() => { void dashboard.refetch(); }} />}
                                {dashboard.data?.activities.slice(0, 3).map(item => <div key={item._id} className="flex items-start gap-3 text-left">
                                    <DotIcon aria-hidden="true" className="size-5 shrink-0 text-brand" /><span className="flex-1 text-sm text-ink-muted">{item.description}</span><time dateTime={item.createdAt} className="text-xs text-ink-muted">{new Date(item.createdAt).toLocaleDateString()}</time>
                                </div>)}
                                {dashboard.data?.activities.length === 0 && <p className="text-sm text-ink-muted">Your activity will appear after you connect an account, generate content, or schedule a post.</p>}
                            </>}
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
