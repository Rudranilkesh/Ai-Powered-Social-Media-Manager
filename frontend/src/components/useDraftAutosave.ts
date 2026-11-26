import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { isAxiosError } from "axios";
import { apiErrorMessage } from "../api/errors";
import type { DraftFields } from "../api/postWorkflow";
import { useUpdateDraft } from "../api/postWorkflow";
import type { Post } from "../api/types";

export function useDraftAutosave(draft: Post) {
    const { mutateAsync } = useUpdateDraft();
    const initial: DraftFields = { content: draft.content, mediaId: draft.mediaId, targets: draft.draftTargets ?? [], scheduledFor: draft.scheduledFor || null };
    const [fields, setFields] = useState<DraftFields>(initial);
    const [status, setStatus] = useState("Saved");
    const [error, setError] = useState("");
    const [conflict, setConflict] = useState(false);
    const current = useRef(initial);
    const lastSaved = useRef(initial);
    const revision = useRef(draft.draftRevision ?? 0);
    const running = useRef<Promise<number> | null>(null);
    const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const mounted = useRef(false);
    const saveConflict = useRef(false);

    const flush = useCallback((): Promise<number> => {
        clearTimeout(timeout.current);
        if (running.current) return running.current;
        if (lastSaved.current === current.current) return Promise.resolve(revision.current);
        const save = async () => {
            if (mounted.current) { setStatus("Saving..."); setError(""); }
            while (lastSaved.current !== current.current) {
                const snapshot = current.current;
                const saved = await mutateAsync({ id: draft._id, revision: revision.current, fields: snapshot });
                revision.current = saved.draftRevision ?? revision.current + 1;
                lastSaved.current = snapshot;
            }
            if (mounted.current) setStatus("Saved");
            return revision.current;
        };
        running.current = save().catch((failure: unknown) => {
            saveConflict.current = isAxiosError(failure) && failure.response?.status === 409;
            if (mounted.current) {
                setStatus("Unsaved");
                setError(apiErrorMessage(failure, "Unable to save this draft. Try again."));
                setConflict(saveConflict.current);
            } else toast.error("Your latest draft changes could not be saved.");
            throw failure;
        }).finally(() => { running.current = null; });
        return running.current;
    }, [draft._id, mutateAsync]);

    useEffect(() => {
        mounted.current = true;
        function beforeUnload(event: BeforeUnloadEvent) {
            if (current.current !== lastSaved.current) event.preventDefault();
        }
        window.addEventListener("beforeunload", beforeUnload);
        return () => {
            mounted.current = false;
            window.removeEventListener("beforeunload", beforeUnload);
            clearTimeout(timeout.current);
            if (current.current !== lastSaved.current && !running.current && !saveConflict.current) {
                void flush().catch(() => {});
            }
        };
    }, [flush]);

    function change(next: Partial<DraftFields>) {
        const updated = { ...current.current, ...next };
        current.current = updated;
        setFields(updated);
        setStatus("Unsaved");
        if (saveConflict.current) return;
        setError("");
        clearTimeout(timeout.current);
        timeout.current = setTimeout(() => { void flush().catch(() => {}); }, 650);
    }

    return { fields, change, flush, status, error, conflict };
}
