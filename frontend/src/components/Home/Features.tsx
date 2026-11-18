import { CalendarDaysIcon, Wand2Icon, Share2Icon, ZapIcon, BarChart3Icon, ImageIcon, HistoryIcon } from "lucide-react";

const features = [
    {
        icon: CalendarDaysIcon,
        title: "Smart Scheduling",
        description: "Queue posts across all platforms with a single click. Set it once and let us handle the rest.",
        color: "bg-surface-soft text-brand",
    },
    {
        icon: Wand2Icon,
        title: "AI Content Generator",
        description: "Generate on-brand captions and stunning images with our built-in AI. Never stare at a blank page again.",
        color: "bg-surface-soft text-brand",
    },

    {
        icon: BarChart3Icon,
        title: "Activity Dashboard",
        description: "Get a bird's eye view of confirmed publications, queued posts, and recent workspace activity in one place.",
        color: "bg-surface-soft text-brand",
    },
    {
        icon: Share2Icon,
        title: "Multi-Platform",
        description: "Connect Twitter, LinkedIn, Facebook, and Instagram. Post everywhere from one unified workspace.",
        color: "bg-surface-soft text-brand",
    },
    {
        icon: ImageIcon,
        title: "Media Uploads",
        description: "Attach an image or video, preview the full media, and keep it with your scheduled post.",
        color: "bg-surface-soft text-brand",
    },
    {
        icon: HistoryIcon,
        title: "Saved Generations",
        description: "Return to your saved AI captions and images, edit a caption, and schedule it for connected platforms.",
        color: "bg-surface-soft text-brand",
    },
];

export default function Features() {
    return (
        <section id="features" className="py-24 bg-canvas">
            <div className="max-w-6xl mx-auto px-4 sm:px-6">
                <div className="text-center mb-16">
                    <div className="mb-6 inline-flex items-center gap-1.5 bg-brand/10 border border-brand/15 text-brand text-[11px] font-medium tracking-[0.06em] uppercase px-3.5 py-1.5 rounded-full">
                        <ZapIcon className="size-3" />
                        Everything you need
                    </div>
                    <h2 className="font-serif text-4xl sm:text-5xl font-medium leading-tight text-ink">
                        Automate your entire
                        <br />
                        <span className="text-brand italic">social media workflow</span>
                    </h2>
                    <p className="mt-5 text-ink-muted max-w-xl mx-auto leading-relaxed">From content creation to scheduling — SocialSync AI handles it all so you can focus on what matters most.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {features.map((f) => (
                        <div key={f.title} className="bg-surface rounded-2xl border border-line p-6 hover:border-line hover:shadow-md hover:shadow-ink/5 group">
                            <div className={`size-10 rounded-xl flex items-center justify-center mb-4 ${f.color}`}>
                                <f.icon className="size-5" />
                            </div>
                            <h3 className=" text-ink mb-2">{f.title}</h3>
                            <p className="text-sm text-ink-muted/90 leading-relaxed">{f.description}</p>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}
