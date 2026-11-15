import { Link } from "react-router-dom";
import { ArrowRightIcon } from "lucide-react";
import { useAuth } from "@clerk/react";

export default function Navbar() {
    const { isLoaded, isSignedIn } = useAuth();

    return (
        <nav className="sticky top-0 z-50 bg-surface/80 backdrop-blur-lg border-b border-line">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
                <Link to="/" onClick={() => scrollTo(0, 0)} className="flex items-center gap-2 ">
                    <img src="/socialsync-logo.svg" alt="SocialSync AI logo" className="size-7" />
                    <span className="text-xl lg:text-2xl font-medium font-serif text-ink">SocialSync AI</span>
                </Link>
                <div className="hidden md:flex items-center gap-8 text-sm text-ink-muted">
                    <a href="#features" className="hover:text-ink">
                        Features
                    </a>
                    <a href="#how-it-works" className="hover:text-ink">
                        How it works
                    </a>
                    <a href="#pricing" className="hover:text-ink">
                        Pricing
                    </a>
                </div>

                {!isLoaded ? (
                    <span role="status" className="inline-flex min-h-9 items-center text-sm text-ink-muted">Loading account...</span>
                ) : isSignedIn ? (
                    <Link to="/dashboard" className="flex items-center gap-1.5 text-sm font-medium bg-brand hover:bg-brand-hover text-on-brand px-4 py-2 rounded-full shadow-sm hover:shadow-brand/20 hover:shadow-md">
                        Go to Dashboard <ArrowRightIcon className="size-3.5" />
                    </Link>
                ) : (
                    <div className="flex items-center gap-3">
                        <Link to="/login" className="text-sm text-ink-muted hover:text-ink hidden sm:block">
                            Sign In
                        </Link>
                        <Link to="/signup" className="flex items-center gap-1.5 text-sm bg-brand hover:bg-brand-hover text-on-brand px-4 py-2 rounded-full shadow-sm hover:shadow-brand/20 hover:shadow-md">
                            Get Started <ArrowRightIcon className="size-3.5" />
                        </Link>
                    </div>
                )}
            </div>
        </nav>
    );
}
