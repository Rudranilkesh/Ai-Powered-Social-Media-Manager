import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuthContext } from "../context/auth-context";
import type { Account, DashboardData, Generation, Post, PostRecord, ScheduleInput } from "./types";
import { normalizePost, canonicalPlatform } from "./types";
import { GENERATION_STREAM_TYPE, readGenerationResponse } from "./generationStream";
import type { GenerationProgress } from "./generationStream";

export function useAccounts() {
    const { api, user } = useAuthContext();
    return useQuery({ queryKey: [user?._id, "accounts"], enabled: Boolean(user),
        queryFn: async ({ signal }) => (await api.get<Account[]>("/accounts", { signal })).data.map(account => ({ ...account, platform: canonicalPlatform(account.platform) })) });
}

export function usePosts() {
    const { api, user } = useAuthContext();
    return useQuery({ queryKey: [user?._id, "posts"], enabled: Boolean(user), refetchInterval: 30000,
        queryFn: async ({ signal }) => (await api.get<PostRecord[]>("/posts", { signal })).data.map(normalizePost) });
}

export function useGenerations() {
    const { api, user } = useAuthContext();
    return useQuery({ queryKey: [user?._id, "generations"], enabled: Boolean(user),
        queryFn: async ({ signal }) => (await api.get<Generation[]>("/posts/generations", { signal })).data });
}

export function useDashboard() {
    const { api, user } = useAuthContext();
    return useQuery({ queryKey: [user?._id, "dashboard"], enabled: Boolean(user), refetchInterval: 30000,
        queryFn: async ({ signal }) => (await api.get<DashboardData>("/dashboard", { signal })).data });
}

export function useSchedulePost() {
    const { api, user } = useAuthContext();
    const client = useQueryClient();
    return useMutation({
        mutationFn: async (input: ScheduleInput) => {
            let body: ScheduleInput | FormData = input;
            if (input.media) {
                body = new FormData();
                body.set("content", input.content);
                body.set("platforms", JSON.stringify(input.platforms));
                body.set("scheduledFor", input.scheduledFor);
                body.set("media", input.media);
            }
            return normalizePost((await api.post<PostRecord>("/posts", body)).data);
        },
        onSuccess: async (post) => {
            await client.cancelQueries({ queryKey: [user?._id, "posts"] });
            client.setQueryData<Post[]>([user?._id, "posts"], current => current ? [post, ...current.filter(item => item._id !== post._id)] : current);
            await client.invalidateQueries({ queryKey: [user?._id, "posts"] });
            void client.invalidateQueries({ queryKey: [user?._id, "dashboard"] });
        },
    });
}

export function useGeneratePost() {
    const { api, user } = useAuthContext();
    const client = useQueryClient();
    return useMutation({
        mutationFn: async ({ signal, onProgress, ...input }: { prompt: string; tone: string; generateImage: boolean; signal: AbortSignal; onProgress: (event: GenerationProgress) => void }) => {
            const response = await api.post<Generation | ReadableStream<Uint8Array>>("/posts/generate", input, {
                headers: { Accept: GENERATION_STREAM_TYPE }, responseType: "stream", signal, timeout: 240000,
            });
            return readGenerationResponse(response.data, String(response.headers["content-type"] ?? ""), onProgress);
        },
        onSuccess: async generation => {
            await client.cancelQueries({ queryKey: [user?._id, "generations"] });
            client.setQueryData<Generation[]>([user?._id, "generations"], current => current ? [generation, ...current.filter(item => item._id !== generation._id)] : current);
            void client.invalidateQueries({ queryKey: [user?._id, "generations"] });
            void client.invalidateQueries({ queryKey: [user?._id, "dashboard"] });
        },
    });
}
