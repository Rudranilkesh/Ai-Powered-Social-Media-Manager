import { useEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { ArrowRightIcon, LoaderCircleIcon, XIcon } from "lucide-react";
import { PLATFORMS } from "../assets/assets";
import PostQueuePanel from "../components/PostQueuePanel";
import type { SchedulerContext, SchedulerPost } from "../components/PostQueuePanel";


const Scheduler = () => {
  const { posts, addScheduledPost } = useOutletContext<SchedulerContext>();
  const [content, setContent] = useState("");
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [mediaFile,setMediaFile] = useState<File | null>(null);
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState("");
  const [scheduleError, setScheduleError] = useState("");
  const [loading, setLoading] = useState(false);
  const scheduleTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!mediaPreviewUrl) return;
    return () => URL.revokeObjectURL(mediaPreviewUrl);
  }, [mediaPreviewUrl]);

  useEffect(() => {
    return () => {
      if (scheduleTimer.current !== null) window.clearTimeout(scheduleTimer.current);
    };
  }, []);

  const scheduled = posts.filter((p)=>p.status === "scheduled")
  const published = posts.filter((p)=>p.status === "published")


  const togglePlatform = (id: string) => setSelectedPlatforms((prev) => (prev.includes(id)? prev.filter((p) => p !== id) : [...prev, id]));


  const handleSchedule = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loading || scheduleTimer.current !== null) return;
    if (!content.trim()) {
      setScheduleError("Write some content before scheduling your post.");
      return;
    }
    if (content.length > 280) {
      setScheduleError("Keep your post within 280 characters.");
      return;
    }
    if (selectedPlatforms.length === 0) {
      setScheduleError("Choose at least one platform.");
      return;
    }
    const scheduledFor = new Date(`${scheduledDate}T${scheduledTime}`);
    if (!scheduledDate || !scheduledTime || Number.isNaN(scheduledFor.getTime()) || scheduledFor.getTime() <= Date.now()) {
      setScheduleError("Choose a date and time in the future.");
      return;
    }
    setScheduleError("");
    const now = new Date().toISOString();
    const post: SchedulerPost = {
      _id: crypto.randomUUID(),
      content: content.trim(),
      platforms: [...selectedPlatforms],
      status: "scheduled",
      scheduledFor: scheduledFor.toISOString(),
      createdAt: now,
      updatedAt: now,
      ...(mediaFile ? { mediaType: mediaFile.type.startsWith("image/") ? "image" : "video" } : {}),
    };
    setLoading(true);
    scheduleTimer.current = window.setTimeout(() => {
      addScheduledPost(post);
      setLoading(false);
      scheduleTimer.current = null;
    }, 1000);
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6 h-full">
      {/*Compose panels*/}
      <div className="w-full lg:w-[460px] shrink-0">
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center gap-2 mb-6">
            <h2 className="text-lg text-slate-700"> Compose Post</h2>
          </div>

          <form className="space-y-5" onSubmit={handleSchedule}>
            {/*platforms*/}
            <div>
              <label className="block text-xs text-slate-500 uppercase mb-2">Platforms</label>
              <div className="flex flex-wrap gap-3">
                {PLATFORMS.map((p)=>{
                  const active = selectedPlatforms.includes(p.id);
                  return (
                    <button key={p.id} type="button" onClick={()=> togglePlatform(p.id)} className={`flex items-center gap-1.5 p-3 rounded-md border
transition-all duration-150 ${active? "bg-red-50 border-red-300 text-red-500 scale-103": "border-slate-200 text-slate-500 hover:border-slate-300"}`}>
                      <p.icon className="size-4.5" />
                    </button>
                  )
                })}
              </div>
            </div>

            {/*Content*/}
                <div>
                  <label className="block text-xs text-slate-500 uppercase mb-2">Content</label>
                  <textarea required rows={5} placeholder="what do you want to share today?" className="w-full px-5 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-slate-900 text-sm placeholder-slate-400 outline-none resize-none" value={content} onChange={(e)=>setContent(e.target.value)}/>
                <div className={`text-right text-xs mt-1 font-medium ${content.length > 270 ? "text-red-500" : "text-slate-400"}`}>
                  {content.length}/280
                </div>
                </div>
            {/*media upload*/}
            <div>
              <span className="block text-xs text-slate-500 uppercase mb-2">Media (optional)</span>
              {mediaFile && mediaPreviewUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                  {mediaFile.type.startsWith("image/") ? (
                    <img src={mediaPreviewUrl} alt={`Preview of ${mediaFile.name}`} className="w-full h-40 object-contain" />
                  ) : (
                    <video src={mediaPreviewUrl} aria-label={`Preview of ${mediaFile.name}`} className="w-full h-40 object-contain" controls />
                  )}
                  <button
                    type="button"
                    aria-label="Remove media"
                    onClick={() => {
                      setMediaFile(null);
                      setMediaPreviewUrl(null);
                    }}
                    className="absolute top-2 right-2 size-7 bg-slate-900/60 hover:bg-slate-900/80 text-white rounded-full flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500"
                  >
                    <XIcon aria-hidden="true" className="size-3.5" />
                  </button>
                </div>
              ) : (
                <label className="flex min-h-28 items-center justify-center rounded-xl border border-dashed border-red-200 bg-white px-4 py-6 text-center text-sm text-slate-600 cursor-pointer hover:bg-red-50/50 transition-colors focus-within:ring-2 focus-within:ring-red-400 focus-within:ring-offset-2">
                  <span>Click to upload image or video</span>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    aria-label="Upload image or video"
                    aria-describedby={mediaError ? "scheduler-media-error" : undefined}
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
                        setMediaError("Please choose an image or video file.");
                        event.target.value = "";
                        return;
                      }
                      setMediaError("");
                      setMediaFile(file);
                      setMediaPreviewUrl(URL.createObjectURL(file));
                    }}
                  />
                </label>
              )}
              {mediaError && <p id="scheduler-media-error" role="alert" className="mt-2 text-xs text-red-600">{mediaError}</p>}
            </div>

            {/*Date & time*/}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="scheduled-date" className="block text-xs text-slate-500 uppercase mb-2">Date</label>
                  <input
                    id="scheduled-date"
                    type="date" required
                    aria-label="Select date"
                    className="block min-h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-red-300 focus:ring-2 focus:ring-red-100 [color-scheme:light]" value={scheduledDate} onChange={(e)=>setScheduledDate(e.target.value)}
                  />
              </div>
              <div>
                <label htmlFor="scheduled-time" className="block text-xs text-slate-500 uppercase mb-2">Time</label>
                <input id="scheduled-time" type="time" required aria-label="Select time" className="block min-h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-red-300 focus:ring-2 focus:ring-red-100 [color-scheme:light]" value={scheduledTime} onChange={(e)=>setScheduledTime(e.target.value)}/>
              </div>
            </div>

            {/*Submit*/}
            {scheduleError && <p role="alert" className="text-sm font-medium text-red-600">{scheduleError}</p>}
            <button
              type="submit"
              disabled={loading || !content.trim() || content.length > 280 || selectedPlatforms.length === 0}
              aria-busy={loading}
              className="group flex min-h-10 w-full items-center justify-center gap-2 rounded-md border border-red-700 bg-red-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm motion-safe:transition-all motion-safe:duration-200 enabled:hover:bg-red-700 enabled:hover:shadow-md motion-safe:enabled:hover:-translate-y-0.5 enabled:active:shadow-sm motion-safe:enabled:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading && <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin" />}
              {loading ? "Scheduling..." : "Schedule Post"}
              {!loading && <ArrowRightIcon aria-hidden="true" className="size-4 motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-enabled:group-hover:translate-x-1" />}
            </button>
          </form>
        </div>

      </div>

      {/*queue panels*/}

      <div className="min-w-0 flex-1 flex flex-col gap-6">
        {/* Upcoming posts */}
        <PostQueuePanel title="Upcoming" posts={scheduled} />

        {/* Published posts */}
        <PostQueuePanel title="Published" posts={published} />
      </div>
    </div>
  )
}

export default Scheduler
