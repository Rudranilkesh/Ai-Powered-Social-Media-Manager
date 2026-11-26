import { useState } from "react";
import { UploadIcon, XIcon } from "lucide-react";
import { apiErrorMessage } from "../api/errors";
import { useMediaLibrary } from "../api/postWorkflow";
import type { MediaOption } from "../api/types";
import DataStatus from "./DataStatus";

type Attachment = Pick<MediaOption, "mediaUrl" | "mediaType"> & { name?: string };

export default function DraftMedia({ media, mediaId, disabled, uploading, onAttach, onUpload }: {
    media?: Attachment;
    mediaId?: string | null;
    disabled: boolean;
    uploading: boolean;
    onAttach: (media?: MediaOption) => void;
    onUpload: (file: File) => Promise<void>;
}) {
    const library = useMediaLibrary();
    const [uploadError, setUploadError] = useState("");
    const [failedPreview, setFailedPreview] = useState<string>();
    const currentOption = library.data?.find(item => item.id === mediaId);

    async function uploadFile(file: File) {
        setUploadError("");
        if (!file.size || file.size > 10 * 1024 * 1024 || !/^(image|video)\//.test(file.type)) {
            setUploadError("Choose an image or video up to 10 MB."); return;
        }
        try { await onUpload(file); }
        catch (failure) { setUploadError(apiErrorMessage(failure, "Unable to upload the file.")); }
    }

    return <fieldset aria-labelledby="draft-media-heading" disabled={disabled || uploading} className="min-w-0 space-y-3">
        <p id="draft-media-heading" className="text-sm font-medium">Media <span className="font-normal text-ink-muted">(optional)</span></p>
        {media ? <div className="min-w-0 rounded-xl border border-line bg-canvas">
            <div className="aspect-video max-h-72 overflow-hidden rounded-t-xl p-2">
                {failedPreview === media.mediaUrl ? <p className="px-2 py-3 text-sm text-ink-muted">Preview unavailable. Choose another file if this media has been removed.</p>
                    : media.mediaType === "video" ? <video controls preload="metadata" aria-label="Draft attachment preview" src={media.mediaUrl} onError={() => setFailedPreview(media.mediaUrl)} className="block h-full w-full object-contain" />
                    : <img src={media.mediaUrl} alt="Draft attachment preview" onError={() => setFailedPreview(media.mediaUrl)} className="block h-full w-full object-contain" />}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-xl border-t border-line bg-surface px-3 py-2">
                <span className="min-w-0 text-sm text-ink-muted [overflow-wrap:anywhere]">{media.name ?? currentOption?.name ?? "Attached media"}</span>
                <button type="button" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-brand hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-brand" onClick={() => { setUploadError(""); setFailedPreview(undefined); onAttach(); }}><XIcon aria-hidden="true" className="size-4" />Remove attachment</button>
            </div>
        </div> : null}
        <label className={"flex cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-medium text-brand hover:bg-surface-soft focus-within:outline-2 focus-within:outline-brand " + (media ? "min-h-11 border border-line bg-surface" : "min-h-20 border border-dashed border-brand/35 bg-canvas")}>
            <UploadIcon aria-hidden="true" className="size-4 shrink-0" />{uploading ? "Uploading..." : media ? "Replace media" : "Upload image or video"}
            <input type="file" aria-label="Upload draft media" className="sr-only" accept="image/*,video/*" onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = "";
                setFailedPreview(undefined);
                if (file) void uploadFile(file);
            }} />
        </label>
        <p className="text-xs text-ink-muted">Up to 10 MB. Uploads stay in your media library.</p>
        <div className="min-w-0 space-y-2">
            <label htmlFor="draft-media" className="block text-sm text-ink-muted">Choose saved media</label>
            <select id="draft-media" disabled={library.isPending || (!library.data?.length && !mediaId)}
                className="min-h-11 w-full min-w-0 rounded-xl border border-line bg-canvas px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-60"
                value={mediaId ?? ""} onChange={event => {
                    setUploadError(""); setFailedPreview(undefined);
                    onAttach(library.data?.find(item => item.id === event.target.value));
                }}>
                <option value="">{library.isPending ? "Loading library..." : library.isError && !library.data ? "Library unavailable" : library.data?.length ? "No media selected" : "Your library is empty"}</option>
                {mediaId && !currentOption && <option value={mediaId}>Current attachment</option>}
                {library.data?.map(item => <option key={item.id} value={item.id}>{item.name}{item.createdAt ? ` · ${new Date(item.createdAt).toLocaleDateString()}` : ""}</option>)}
            </select>
        </div>
        {library.isError && <DataStatus error={apiErrorMessage(library.error, "Unable to load the media library.")} onRetry={() => void library.refetch()} />}
        {uploading && <p role="status" className="text-sm text-ink-muted">Saving your media to the library...</p>}
        {uploadError && <p role="alert" className="text-sm text-negative">{uploadError}</p>}
    </fieldset>;
}
