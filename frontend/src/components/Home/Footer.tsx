import { Link } from "react-router-dom";

const footerLinks = {
    Product: [
        { label: "Features", href: "#features" },
        { label: "How it works", href: "#how-it-works" },
        { label: "Pricing", href: "#pricing" },
    ],
};

export default function Footer() {
    return (
        <footer style={{ background: "var(--color-canvas)", borderTop: "1px solid var(--color-line)" }}>
            <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-12 mb-16">
                    {/* Brand */}
                    <div className="lg:col-span-2">
                        <Link to="/" onClick={() => scrollTo(0, 0)} className="inline-flex items-center gap-2 mb-5">
                            <img src="/socialsync-logo.svg" alt="SocialSync AI logo" className="size-6" />
                            <span className="font-medium font-serif text-xl text-ink">SocialSync AI</span>
                        </Link>
                        <p className="text-sm text-ink-muted leading-relaxed max-w-xs">The AI-powered social media scheduler that helps creators and teams grow faster with less effort.</p>
                    </div>

                    {/* Links */}
                    {Object.entries(footerLinks).map(([category, links]) => (
                        <div key={category}>
                            <div className="text-xs font-semibold uppercase tracking-widest mb-5 text-ink-muted">{category}</div>
                            <ul className="space-y-1">
                                {links.map((link) => (
                                    <li key={link.href}>
                                        <a href={link.href} className="text-sm text-ink-muted hover:text-ink">
                                            {link.label}
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>

                {/* Bottom bar */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-8" style={{ borderTop: "1px solid var(--color-line)" }}>
                    <p className="text-xs text-ink-muted">© {new Date().getFullYear()} SocialSync AI. All rights reserved.</p>
                    <div className="flex items-center gap-6">
                        <Link to="/login" className="text-xs text-ink-muted hover:text-ink-muted">
                            Sign In
                        </Link>
                    </div>
                </div>
            </div>
        </footer>
    );
}
