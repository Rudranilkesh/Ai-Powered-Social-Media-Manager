import { Link } from "react-router-dom";
import { ArrowRightIcon, DotIcon } from "lucide-react";

export default function Hero() {
    return (
        <section className="relative overflow-hidden">
            {/* Subtle grid */}
            <div className="absolute inset-0 bg-[linear-gradient(color-mix(in_srgb,var(--color-line)_50%,transparent)_1px,transparent_1px),linear-gradient(90deg,color-mix(in_srgb,var(--color-line)_50%,transparent)_1px,transparent_1px)] bg-size-[56px_56px] pointer-events-none" />

            {/* Red soft glow */}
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
                <p className="mt-7 text-ink-muted max-w-2xl mx-auto">SocialSync AI lets you create, schedule, and auto-engage across all your social platforms — powered by AI that writes your captions and replies for you.</p>

                {/* CTAs */}
                <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
                    <Link to="/signup" className="bg-brand text-on-brand rounded-full font-medium hover:bg-brand-hover hover:shadow-[0_8px_24px_color-mix(in_srgb,var(--color-brand)_35%,transparent)] inline-flex items-center gap-2 text-[15px] px-8 py-3.5 w-full sm:w-auto justify-center transition-all">
                        Start for free <ArrowRightIcon className="size-4" />
                    </Link>
                    <a href="#how-it-works" className="bg-transparent text-ink border-[1.5px] border-line rounded-full font-medium hover:bg-brand/5 hover:border-brand/20 inline-flex items-center gap-2 text-[15px] px-8 py-3.5 w-full sm:w-auto backdrop-blur justify-center transition-all">
                        See how it works
                    </a>
                </div>

                <p className="mt-5 text-xs text-ink-muted">No credit card required · Free forever plan available</p>
            </div>

            {/* Dashboard mockup */}
            <div className="relative max-w-5xl mx-auto px-5 sm:px-8 pb-0">
                <div className="rounded-t-2xl overflow-hidden border border-line border-b-0">
                    {/* Browser chrome */}
                    <div className="flex items-center gap-2 px-4 py-3" style={{ background: "var(--color-line)", borderBottom: "1px solid var(--color-line)" }}>
                        <div className="w-3 h-3 rounded-full bg-negative" />
                        <div className="w-3 h-3 rounded-full bg-caution" />
                        <div className="w-3 h-3 rounded-full bg-positive" />
                        <div className="flex-1 mx-4 rounded-md h-5 max-w-xs bg-surface/80" />
                    </div>

                    {/* Mock content */}
                    <div className="p-6" style={{ background: "var(--color-canvas)" }}>
                        {/* Stat row */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
                            {[
                                { val: "12", label: "Scheduled" },
                                { val: "48", label: "Published" },
                                { val: "4", label: "Accounts" },
                                { val: "3", label: "AI Rules" },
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
                            {[
                                { text: "Post published to LinkedIn & Twitter", time: "2m ago" },
                                { text: "AI replied to 3 comments", time: "15m ago" },
                                { text: "New post scheduled for tomorrow 9am", time: "1h ago" },
                            ].map((item) => (
                                <div key={item.text} className="flex items-center gap-3">
                                    <DotIcon className="size-5 text-ink-muted" />
                                    <span className="text-sm text-ink-muted flex-1">{item.text}</span>
                                    <span className="text-xs text-ink-muted shrink-0">{item.time}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
