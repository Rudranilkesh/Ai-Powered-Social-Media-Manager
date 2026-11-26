import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosInstance } from "axios";
import { isAxiosError } from "axios";
import { useAuthContext } from "../context/auth-context";
import type { DraftTarget, MediaOption, Post, PostRecord } from "./types";
import { normalizePost } from "./types";

export interface DraftFields {
    content: string;
    mediaId?: string | null;
    targets?: DraftTarget[];
    scheduledFor?: string | null;
}

function usePostMutation<T>(request: (api: AxiosInstance, input: T) => Promise<{ data: PostRecord }>) {
    const { api, user } = useAuthContext();
    const client = useQueryClient();
    const key = [user?._id, "posts"];
    return useMutation({
        mutationFn: async (input: T) => normalizePost((await request(api, input)).data),
        onSuccess: async post => {
            await client.cancelQueries({ queryKey: key });
            const needsRefresh = client.getQueryData(key) === undefined;
            client.setQueryData<Post[]>(key, previous => [post, ...(previous ?? []).filter(item => item._id !== post._id)]);
            if (needsRefresh) void client.invalidateQueries({ queryKey: key });
            void client.invalidateQueries({ queryKey: [user?._id, "dashboard"] });
        },
        onError: async failure => {
            if (isAxiosError(failure) && failure.response?.status === 409) await client.invalidateQueries({ queryKey: key });
        },
    });
}

export function useCreateDraft() {
    return usePostMutation((api, input: Partial<DraftFields> & { generationId?: string }) => api.post<PostRecord>("/posts/drafts", input));
}

export function useUpdateDraft() {
    return usePostMutation((api, input: { id: string; revision: number; fields: DraftFields }) =>
        api.patch<PostRecord>(`/posts/drafts/${encodeURIComponent(input.id)}`, { ...input.fields, revision: input.revision }));
}

export function useScheduleDraft() {
    return usePostMutation((api, input: { id: string; revision: number; scheduledFor: string }) =>
        api.post<PostRecord>(`/posts/drafts/${encodeURIComponent(input.id)}/schedule`, { revision: input.revision, scheduledFor: input.scheduledFor }));
}

export function useReschedulePost() {
    return usePostMutation((api, input: { id: string; scheduledFor: string; previousScheduledFor: string }) =>
        api.patch<PostRecord>(`/posts/${encodeURIComponent(input.id)}/schedule`, {
            scheduledFor: input.scheduledFor, previousScheduledFor: input.previousScheduledFor,
        }));
}

export function useRetryDestination() {
    return usePostMutation((api, input: { id: string; destinationId: string }) =>
        api.post<PostRecord>(`/posts/${encodeURIComponent(input.id)}/destinations/${encodeURIComponent(input.destinationId)}/retry`));
}

export function useMediaLibrary() {
    const { api, user } = useAuthContext();
    return useQuery({
        queryKey: [user?._id, "post-media"], enabled: Boolean(user),
        queryFn: async ({ signal }) => (await api.get<MediaOption[]>("/posts/media", { signal })).data,
    });
}

export function useUploadPostMedia() {
    const { api, user } = useAuthContext();
    const client = useQueryClient();
    return useMutation({
        mutationFn: async (file: File) => {
            const form = new FormData();
            form.set("media", file);
            return (await api.post<MediaOption>("/posts/media", form)).data;
        },
        onSuccess: option => {
            client.setQueryData<MediaOption[]>([user?._id, "post-media"], previous =>
                [option, ...(previous ?? []).filter(item => item.id !== option.id)]);
            void client.invalidateQueries({ queryKey: [user?._id, "post-media"] });
        },
    });
}
