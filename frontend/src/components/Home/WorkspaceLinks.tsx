import { ArrowRightIcon, CalendarIcon, LinkIcon, SparklesIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuthContext } from "../../context/auth-context";

const tools = [
    { title: "Connect your accounts", description: "Authorize your social profiles and manage verified connections.", path: "/accounts", icon: LinkIcon },
    { title: "Create your next post", description: "Choose a writing tone, generate a caption, and keep the result in your history.", path: "/ai-composer", icon: SparklesIcon },
    { title: "Manage your queue", description: "Schedule a post, follow its progress, and see confirmed publications.", path: "/scheduler", icon: CalendarIcon },
];
export default function WorkspaceLinks() {
    const { user } = useAuthContext();
    return <section className="bg-canvas py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-14 text-center"><p className="mb-5 text-xs font-semibold uppercase tracking-widest text-brand">Your workspace</p><h2 className="font-serif text-4xl text-ink sm:text-5xl">From an idea <span className="italic text-brand">to a scheduled post</span></h2></div>
            <div className="grid gap-5 md:grid-cols-3">{tools.map(tool => <Link key={tool.path} to={user ? tool.path : "/signup"} className="rounded-2xl border border-line bg-surface p-6 text-ink transition-colors hover:border-brand/40 focus-visible:outline-brand">
                <tool.icon aria-hidden="true" className="mb-5 size-6 text-brand" /><h3 className="font-semibold">{tool.title}</h3><p className="mt-3 text-sm leading-relaxed text-ink-muted">{tool.description}</p><span className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-brand">{user ? "Open" : "Get started"}<ArrowRightIcon aria-hidden="true" className="size-4" /></span>
            </Link>)}</div>
        </div>
    </section>;
}
