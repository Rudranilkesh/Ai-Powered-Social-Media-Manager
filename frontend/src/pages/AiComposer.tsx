import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangleIcon, ArrowRightIcon, ImageIcon, Loader2Icon, SparklesIcon } from "lucide-react";
import toast from "react-hot-toast";
import RecentGenerations from "../components/RecentGenerations";
import type { Generation } from "../components/RecentGenerations";
import GenerationScheduleDialog from "../components/GenerationScheduleDialog";
import { useGeneratePost, useGenerations } from "../api/queries";
import { apiErrorMessage } from "../api/errors";
import { GenerationStreamError } from "../api/generationStream";
import DataStatus from "../components/DataStatus";


const AiComposer = () => {

  const [prompt, setPrompt] = useState("");
  const [tone, setTone] = useState("Professional");
  const [generateimage, setGenerateImage] = useState(false);
  const generation = useGeneratePost();
  const history = useGenerations();
  const loading = generation.isPending;
  const request = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  const pendingToast = useRef<string | null>(null);
  const [generationError, setGenerationError] = useState("");
  const [captionPreview, setCaptionPreview] = useState<{ text: string; saved?: Generation } | null>(null);

  //Scheduling state
  const [activeScheduler, setActiveScheduler] = useState<Generation | null>(null);
  const [scheduleNotice, setScheduleNotice] = useState("");

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current?.abort();
      if (pendingToast.current) toast.dismiss(pendingToast.current);
    };
  }, []);

  const handleGenerate = async () => {
    if (request.current || !prompt.trim() || prompt.length > 2000) return;
    const controller = new AbortController();
    request.current = controller;
    setGenerationError("");
    setCaptionPreview(null);
    const notification = toast.loading("Generating your post...", { id: "generate-post" }); pendingToast.current = notification;
    let captionSaved = false;
    try {
      const result = await generation.mutateAsync({
        prompt: prompt.trim(), tone, generateImage: generateimage, signal: controller.signal,
        onProgress: event => {
          if (!mounted.current || controller.signal.aborted) return;
          if (event.type === "delta") {
            setCaptionPreview(current => ({ text: (current?.text ?? "") + event.text }));
          } else {
            captionSaved = true;
            setCaptionPreview({ text: event.generation.content, saved: event.generation });
            if (generateimage) toast.loading("Caption saved. Adding the image...", { id: notification });
          }
        },
      });
      if (mounted.current) {
        setCaptionPreview(null);
        if (result.imageWarning) toast("Post text saved. The optional image could not be generated or stored.", { id: notification, duration: 7000, icon: <AlertTriangleIcon aria-hidden="true" className="size-5 text-caution" /> });
        else toast.success("Post generated and saved.", { id: notification });
        pendingToast.current = null;
      }
    } catch (error) {
      if (mounted.current) {
        const message = captionSaved ? "Your caption is saved. Check Recent Generations for the latest image status."
          : error instanceof GenerationStreamError ? error.message : apiErrorMessage(error, "Unable to generate your post. Please try again.");
        setGenerationError(message); toast.error(message, { id: notification }); pendingToast.current = null;
        if (captionSaved) void history.refetch();
      }
    } finally { request.current = null; }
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
              {prompt.length}/2000 characters
            </span>
          </div>
          <textarea
            id="ai-composer-prompt"
            aria-describedby="ai-composer-prompt-hint"
            rows={4}
            maxLength={2000}
            disabled={loading}
            placeholder="e.g. Announce our new eco-friendly coffee beans to people who love a great morning brew."
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="block min-h-40 w-full resize-y border-0 bg-transparent px-5 pb-5 pt-3 text-base leading-7 text-ink placeholder:text-ink-muted focus:outline-none"
          />
          <div className="flex flex-col gap-3 border-t border-line bg-canvas/50 px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
            <p id="ai-composer-prompt-hint" className="min-w-0 text-xs leading-5 text-ink-muted">Add your audience and key details. Optional images use additional provider quota.</p>
            <div className="flex w-full flex-wrap items-center justify-end gap-2 lg:w-auto lg:shrink-0">
              <button
                type="button"
                role="switch"
                aria-label="Include an AI-generated image"
                aria-checked={generateimage}
                disabled={loading}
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
                  <><Loader2Icon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /><span>{captionPreview?.saved && generateimage ? "Adding image..." : "Generating..."}</span></>
                ) : (
                  <><span>Generate</span><ArrowRightIcon aria-hidden="true" className="size-4" /></>
                )}
              </button>
            </div>
          </div>
        </div>

        {generationError && <p role="alert" className="text-sm text-negative">{generationError}</p>}


        {/* Writing tone */}
        <div role="group" aria-label="Writing tone" className="flex flex-wrap justify-center gap-2">
          {tones.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tone === t}
              disabled={loading}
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

      {captionPreview?.text && <section aria-labelledby="caption-preview-heading" className="space-y-3 rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="caption-preview-heading" className="text-base font-semibold text-ink">Caption preview</h2>
          <p role="status" className="text-xs font-medium text-ink-muted">
            {captionPreview.saved ? (loading && generateimage ? "Caption saved. Adding image..." : "Caption saved") : loading ? "Writing caption..." : "Incomplete caption"}
          </p>
        </div>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">{captionPreview.text}</p>
        {captionPreview.saved && <Link to={`/compose?generation=${encodeURIComponent(captionPreview.saved._id)}`} className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-brand underline hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-brand">Save caption as draft</Link>}
      </section>}

      {/*AI Generated Posts */}
      {scheduleNotice && <p role="status" className="rounded-xl border border-line bg-surface-soft px-4 py-3 text-sm text-ink">
        {scheduleNotice} <Link to="/scheduler" className="font-semibold text-brand underline underline-offset-4">View queue</Link>
      </p>}
      {history.isPending && <DataStatus label="Loading your saved generations..." />}
      {history.isError && <DataStatus error={apiErrorMessage(history.error)} onRetry={() => { void history.refetch(); }} />}
      {history.data && <RecentGenerations generations={history.data} onSchedule={(generation) => {
        setScheduleNotice("");
        setActiveScheduler(generation);
      }} />}

      {/*Scheduler Model*/}
      {activeScheduler && <GenerationScheduleDialog
        key={activeScheduler._id}
        generation={activeScheduler}
        onClose={() => setActiveScheduler(null)}
        onScheduled={() => {
          setActiveScheduler(null);
          setScheduleNotice("Post scheduled and saved.");
        }}
      />}

    </div>
  )
}

export default AiComposer
