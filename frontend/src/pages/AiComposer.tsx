import { useEffect, useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { ArrowRightIcon, ImageIcon, Loader2Icon, SparklesIcon } from "lucide-react";
import { dummyGenerationData } from "../assets/assets";
import RecentGenerations from "../components/RecentGenerations";
import type { Generation } from "../components/RecentGenerations";
import GenerationScheduleDialog from "../components/GenerationScheduleDialog";
import type { SchedulerContext } from "../components/PostQueuePanel";


const AiComposer = () => {

  const [prompt, setPrompt] = useState("");
  const [tone, setTone] = useState("Professional");
  const [generateimage, setGenerateImage] = useState(true);
  const [loading, setLoading] = useState(false);
  const generationTimer = useRef<number | null>(null);
  const [generations, setGenerations] = useState<Generation[]>(() => [...dummyGenerationData]);

  //Scheduling state
  const [activeScheduler, setActiveScheduler] = useState<Generation | null>(null);
  const [scheduleNotice, setScheduleNotice] = useState("");
  const { addScheduledPost } = useOutletContext<SchedulerContext>();

  useEffect(() => {
    return () => {
      if (generationTimer.current !== null) window.clearTimeout(generationTimer.current);
    };
  }, []);

  const handleGenerate = () => {
    if (loading || generationTimer.current !== null || !prompt.trim()) return;
    const idea = prompt.trim();
    setLoading(true);
    // Demo result and sample image until the generation API is connected.
    generationTimer.current = window.setTimeout(() => {
      const result: Generation = {
        _id: crypto.randomUUID(),
        prompt: idea,
        content: `Demo ${tone.toLowerCase()} post: ${idea}`,
        tone,
        createdAt: new Date().toISOString(),
        ...(generateimage ? { mediaUrl: dummyGenerationData[0]?.mediaUrl } : {}),
      };
      setGenerations((current) => [result, ...current]);
      setLoading(false);
      generationTimer.current = null;
    }, 2000);
  };

  const tones = ["Professional", "Creative","Funny","Minimalist","Excited"];

  return (
    <div className="max-w-4xl mx-auto space-y-12 pb-20 animate-in fade-in duration-700">
      {/* Input section */}
      <div className="space-y-6 text-center mt-20">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">What should we create today?</h1>
          <p className="text-sm text-ink-muted">Turn your idea into a post. Start with the message you want to share.</p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-line bg-surface text-left shadow-sm transition-colors duration-200 focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10 motion-reduce:transition-none">
          <div className="flex items-center justify-between gap-4 px-5 pt-5">
            <label htmlFor="ai-composer-prompt" className="flex items-center gap-2 text-sm font-medium text-ink">
              <SparklesIcon aria-hidden="true" className="size-4 text-brand" />
              Your idea
            </label>
            <span className="shrink-0 text-xs tabular-nums text-ink-muted">
              {prompt.length} {prompt.length === 1 ? "character" : "characters"}
            </span>
          </div>
          <textarea
            id="ai-composer-prompt"
            aria-describedby="ai-composer-prompt-hint"
            rows={4}
            placeholder="e.g. Announce our new eco-friendly coffee beans to people who love a great morning brew."
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="block min-h-40 w-full resize-y border-0 bg-transparent px-5 pb-5 pt-3 text-base leading-7 text-ink placeholder:text-ink-muted focus:outline-none"
          />
          <div className="flex flex-col gap-3 border-t border-line bg-canvas/50 px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
            <p id="ai-composer-prompt-hint" className="min-w-0 text-xs leading-5 text-ink-muted">Add your audience, tone, or key details.</p>
            <div className="flex w-full flex-wrap items-center justify-end gap-2 lg:w-auto lg:shrink-0">
              <button
                type="button"
                role="switch"
                aria-label="Include an AI-generated image"
                aria-checked={generateimage}
                onClick={() => setGenerateImage((current) => !current)}
                className="inline-flex min-h-11 shrink-0 items-center gap-3 rounded-xl border border-line bg-white px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none"
              >
                <ImageIcon aria-hidden="true" className="size-4 text-ink-muted" />
                <span>AI image</span>
                <span aria-hidden="true" className={"inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 motion-reduce:transition-none " + (generateimage ? "bg-brand" : "bg-slate-300")}>
                  <span className={"block size-4 rounded-full bg-white shadow-sm transition-transform duration-200 motion-reduce:transition-none " + (generateimage ? "translate-x-4" : "translate-x-0")} />
                </span>
              </button>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={loading || !prompt.trim()}
                aria-busy={loading}
                className="inline-flex min-h-11 min-w-36 items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-on-brand shadow-sm transition-colors enabled:hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none"
              >
                {loading ? (
                  <><Loader2Icon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /><span>Generating...</span></>
                ) : (
                  <><span>Generate</span><ArrowRightIcon aria-hidden="true" className="size-4" /></>
                )}
              </button>
            </div>
          </div>
        </div>


        {/* Writing tone */}
        <div role="group" aria-label="Writing tone" className="flex flex-wrap justify-center gap-2">
          {tones.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tone === t}
              onClick={() => setTone(t)}
              className={"min-h-9 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none " + (tone === t
                ? "border-brand bg-brand text-on-brand shadow-sm hover:border-brand-hover hover:bg-brand-hover"
                : "border-line bg-surface text-ink-muted hover:border-brand/40 hover:bg-surface-soft hover:text-brand")}
            >
              {t}
            </button>
          ))}
        </div>

      </div>

      {/*AI Generated Posts */}
      {scheduleNotice && <p role="status" className="rounded-xl border border-line bg-surface-soft px-4 py-3 text-sm text-ink">
        {scheduleNotice} <Link to="/scheduler" className="font-semibold text-brand underline underline-offset-4">View queue</Link>
      </p>}
      <RecentGenerations generations={generations} onSchedule={(generation) => {
        setScheduleNotice("");
        setActiveScheduler(generation);
      }} />

      {/*Scheduler Model*/}
      {activeScheduler && <GenerationScheduleDialog
        key={activeScheduler._id}
        generation={activeScheduler}
        onClose={() => setActiveScheduler(null)}
        onScheduled={(post) => {
          addScheduledPost(post);
          setActiveScheduler(null);
          setScheduleNotice("Post added to Upcoming.");
        }}
      />}

    </div>
  )
}

export default AiComposer
