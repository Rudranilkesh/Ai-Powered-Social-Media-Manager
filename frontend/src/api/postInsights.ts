import { useQuery } from "@tanstack/react-query";
import { useAuthContext } from "../context/auth-context";
import { canonicalPlatform } from "./types";
import type { Post } from "./types";

export const metrics = [
    ["views", "Views"], ["likes", "Likes"], ["impressions", "Impressions"],
    ["reach", "Reach"], ["comments", "Comments"], ["shares", "Shares"],
] as const;

export interface InsightRow {
    id: string;
    platform: string;
    handle?: string;
    url?: string;
    status: "synced" | "pending" | "unavailable" | "disconnected" | "access_required" | "rate_limited" | "error"
        | "publish_failed" | "not_published";
    metrics?: Partial<Record<typeof metrics[number][0], number>>;
    updatedAt?: string;
}

export function publishedPlatforms(post: Post) {
    const destinations = post.destinations ?? [];
    return [...new Set((destinations.length
        ? destinations.filter(target => target.status === "published").map(target => target.platform)
        : post.status === "published" ? post.platforms : []).map(canonicalPlatform))];
}

export function usePostInsights(postId: string | undefined) {
    const { user, api } = useAuthContext();
    return useQuery({
        queryKey: [user?._id, "post-insights", postId],
        enabled: Boolean(user && postId),
        queryFn: async ({ signal }) => (await api.get<{ postId: string; rows: InsightRow[]; checkedAt?: string }>(
            `/posts/${encodeURIComponent(postId!)}/insights`, { signal, params: { refresh: true } },
        )).data,
        staleTime: 0,
        refetchOnWindowFocus: true,
    });
}
