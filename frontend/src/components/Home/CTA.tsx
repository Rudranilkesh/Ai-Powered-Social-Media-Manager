import { Link } from "react-router-dom";
import { ArrowRightIcon } from "lucide-react";

export default function CTA() {
    return (
        <section className="py-20" style={{ background: "var(--color-surface)" }}>
            <div className="max-w-6xl mx-auto px-5 sm:px-8">
                <div
                    className="relative rounded-3xl overflow-hidden p-14 sm:p-20 text-center"
                    style={{
                        background: "linear-gradient(145deg, var(--color-surface-soft) 0%, var(--color-canvas) 100%)",
                        border: "1.5px solid var(--color-line)",
                    }}
                >
                    {/* Glow blobs */}
                    <div className="absolute top-0 right-0 w-96 h-96 rounded-full pointer-events-none" style={{ background: "radial-gradient(circle, color-mix(in srgb, var(--color-brand) 10%, transparent) 0%, transparent 70%)" }} />
                    <div className="absolute bottom-0 left-0 w-72 h-72 rounded-full pointer-events-none" style={{ background: "radial-gradient(circle, color-mix(in srgb, var(--color-brand) 6%, transparent) 0%, transparent 70%)" }} />

                    <div className="relative">
                        <div className="mb-6 inline-flex items-center gap-1.5 bg-brand/10 border border-brand/15 text-brand text-[11px] font-medium tracking-[0.06em] uppercase px-3.5 py-1.5 rounded-full">Ready to grow?</div>
                        <h2 className="font-serif text-4xl sm:text-5xl md:text-6xl leading-tight font-medium text-ink">
                            Automate your social
                            <br />
                            <span className="text-brand italic">media today</span>
                        </h2>
                        <p className="mt-6 text-ink-muted max-w-lg mx-auto  text-lg">Join thousands of creators and marketers who trust SocialSync AI to grow their audience on autopilot.</p>

                        <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-3">
                            <Link to="/signup" className="bg-brand text-on-brand rounded-full font-semibold hover:bg-brand-hover hover:shadow-[0_8px_24px_color-mix(in_srgb,var(--color-brand)_35%,transparent)] inline-flex items-center gap-2 text-[15px] px-10 py-4 w-full sm:w-auto justify-center">
                                Get Started Free <ArrowRightIcon className="size-4" />
                            </Link>
                            <a href="#pricing" className="bg-transparent text-ink border-[1.5px] border-line rounded-full font-medium hover:bg-brand/5 hover:border-brand/20 inline-flex items-center gap-2 text-[15px] px-10 py-4 w-full sm:w-auto justify-center">
                                View Pricing
                            </a>
                        </div>

                        <p className="mt-6 text-xs text-ink-muted">No credit card required · Cancel anytime</p>
                    </div>
                </div>
            </div>
        </section>
    );
}
