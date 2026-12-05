import { useQuery } from "@tanstack/react-query";
import { useAuthContext } from "../context/auth-context";
import { canonicalPlatform } from "./types";
import type { Post } from "./types";

type Metric = "views" | "likes" | "impressions" | "reach" | "comments" | "shares" | "reposts";
type MetricTile = readonly [key: Metric, label: string];

export const platformMetrics: Record<string, readonly MetricTile[]> = {
    linkedin: [
        ["impressions", "Impressions"], ["reach", "Reach"], ["likes", "Reactions"],
        ["comments", "Comments"], ["shares", "Reposts"],
    ],
    instagram: [
        ["views", "Views"], ["reach", "Reach"], ["likes", "Likes"],
        ["comments", "Comments"], ["shares", "Shares"], ["reposts", "Reposts"],
    ],
    facebook: [
        ["views", "Views"], ["reach", "Reach"], ["likes", "Reactions"],
        ["comments", "Comments"], ["shares", "Shares"],
    ],
    twitter: [
        ["impressions", "Impressions"], ["likes", "Likes"],
        ["comments", "Replies"], ["reposts", "Reposts"], ["shares", "Shares"],
    ],
};

export interface InsightRow {
    id: string;
    platform: string;
    handle?: string;
    url?: string;
    status: "synced" | "pending" | "unavailable" | "disconnected" | "access_required" | "rate_limited" | "error"
        | "publish_failed" | "not_published";
    metrics?: Partial<Record<Metric, number>>;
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
