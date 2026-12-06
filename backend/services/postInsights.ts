import { getRequiredEnv } from "../config/env.js";
import { readMetaPostInsights, usesMetaInsights } from "./metaPostInsights.js";
import type { InstagramAuthorization } from "./metaPostInsights.js";

export const insightMetrics = ["views", "likes", "impressions", "reach", "comments", "shares", "reposts"] as const;
type Metric = typeof insightMetrics[number];
type InsightStatus = "synced" | "pending" | "unavailable" | "disconnected" | "access_required" | "rate_limited" | "error"
    | "publish_failed" | "not_published";

export interface InsightTarget {
    id: string;
    platform: string;
    handle?: string;
    providerPostId?: string;
    accountId?: string;
    url?: string;
}

export interface InsightRow extends Omit<InsightTarget, "providerPostId" | "accountId"> {
    status: InsightStatus;
    metrics?: Partial<Record<Metric, number>>;
    updatedAt?: string;
}

const domains: Record<string, string[]> = {
    instagram: ["instagram.com"], linkedin: ["linkedin.com"],
    facebook: ["facebook.com", "fb.watch"], twitter: ["x.com", "twitter.com"],
};

function postLink(platform: string, value: unknown) {
    if (typeof value !== "string") return undefined;
    try {
        const url = new URL(value);
        if (url.protocol === "https:" && !url.username && !url.password &&
            domains[platform]?.some(domain => url.hostname === domain || url.hostname.endsWith("." + domain))) return url.href;
    } catch { /* Ignore an invalid provider link. */ }
}

function record(value: unknown): Record<string, unknown> {
    return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

function normalizeRow(target: InsightTarget, entry: Record<string, unknown>, pending: boolean, video: boolean): InsightRow {
    const row: InsightRow = {
        id: target.id, platform: target.platform, handle: target.handle,
        url: postLink(target.platform, entry.platformPostUrl) ?? postLink(target.platform, target.url),
        status: pending ? "pending" : "unavailable",
    };
    if (entry.errorCode === "permission_missing") return { ...row, status: "disconnected" };
    if (entry.status === "failed" || entry.syncStatus === "unavailable") return { ...row, status: "unavailable" };
    if (entry.syncStatus === "pending") return { ...row, status: "pending" };
    if (entry.syncStatus !== "synced") return row;

    const analytics = record(entry.analytics);
    const metrics: Partial<Record<Metric, number>> = {};
    for (const key of insightMetrics) {
        if (key === "views" && target.platform === "linkedin" && !video) continue;
        const value = analytics[key];
        if (typeof value === "number" && Number.isFinite(value) && value >= 0) metrics[key] = value;
    }
    const updatedAt = analytics.lastUpdated ?? entry.lastUpdated;
    return {
        ...row, status: Object.keys(metrics).length ? "synced" : "unavailable", metrics,
        updatedAt: typeof updatedAt === "string" && Number.isFinite(Date.parse(updatedAt)) ? updatedAt : undefined,
    };
}

async function requestAnalytics(postId: string, platform: string, accountId?: string) {
    const url = new URL("https://zernio.com/api/v1/analytics");
    url.search = new URLSearchParams({ postId, platform, ...(accountId ? { accountId } : {}) }).toString();
    try {
        const response = await fetchZernio(url);
        if (!response.ok) {
            await response.body?.cancel();
            const states: Record<number, InsightStatus> = {
                401: "access_required", 402: "access_required", 403: "access_required",
                404: "unavailable", 424: "unavailable", 429: "rate_limited",
            };
            return { status: states[response.status] ?? "error" } as const;
        }
        const body = record(await response.json());
        const entries = Array.isArray(body.platformAnalytics) ? body.platformAnalytics.map(record) : [];
        return { entries, pending: response.status === 202 || body.syncStatus === "pending" };
    } catch {
        return { status: "error" } as const;
    }
}

function fetchZernio(url: URL) {
    return fetch(url, {
        headers: { Authorization: `Bearer ${getRequiredEnv("ZERNIO_API_KEY")}` },
        signal: AbortSignal.timeout(8000), redirect: "error",
    });
}

type InstagramAuthorizations = ReadonlyMap<string, InstagramAuthorization>;

async function readMetaDestinations(targets: InsightTarget[], postId: string, video: boolean, instagramAuthorizations?: InstagramAuthorizations) {
    let entries: Record<string, unknown>[];
    try {
        const url = new URL(`https://zernio.com/api/v1/posts/${encodeURIComponent(postId)}`);
        const response = await fetchZernio(url);
        if (!response.ok) {
            await response.body?.cancel();
            const status = response.status === 429 ? "rate_limited" : response.status === 404 ? "unavailable" : "error";
            return targets.map(target => ({ ...normalizeRow(target, {}, false, video), status } satisfies InsightRow));
        }
        const post = record(record(await response.json()).post);
        entries = post._id === postId && Array.isArray(post.platforms) ? post.platforms.map(record) : [];
    } catch {
        return targets.map(target => ({ ...normalizeRow(target, {}, false, video), status: "error" } satisfies InsightRow));
    }

    return Promise.all(targets.map(target => {
        const entry = entries.find(item => item.platform === target.platform && item.status === "published" &&
            (typeof item.accountId === "string" ? item.accountId : record(item.accountId)._id) === target.accountId);
        const row = normalizeRow(target, entry ?? {}, false, video);
        return entry ? readMetaPostInsights(row, entry.platformPostId, instagramAuthorizations?.get(target.id)) : row;
    }));
}

async function readMatchedInsights(target: InsightTarget, entry: Record<string, unknown>, pending: boolean, video: boolean) {
    const row = normalizeRow(target, entry, pending, video);
    const urn = entry.platformPostId;
    // LinkedIn's direct endpoint can be newer than its cached analytics snapshot.
    if ((row.status !== "pending" && row.status !== "synced") || target.platform !== "linkedin" || !target.accountId ||
        typeof urn !== "string" || !/^urn:li:(ugcPost|share):\d+$/.test(urn)) return row;

    const url = new URL(`https://zernio.com/api/v1/accounts/${encodeURIComponent(target.accountId)}/linkedin-post-analytics`);
    url.searchParams.set("urn", urn);
    try {
        const response = await fetchZernio(url);
        if (response.status === 402 || response.status === 429) {
            await response.body?.cancel();
            return { ...row, status: response.status === 429 ? "rate_limited" : "access_required" } satisfies InsightRow;
        }
        if (response.status !== 200 && response.status !== 403) {
            await response.body?.cancel();
            return row;
        }
        const body = record(await response.json());
        if (response.status === 403 && body.code === "missing_scope") {
            return { ...row, status: "disconnected" } satisfies InsightRow;
        }
        if (response.status !== 200 || body.accountId !== target.accountId || body.postUrn !== urn ||
            body.platform !== target.platform) return row;

        const live = normalizeRow(target, { ...entry, analytics: body.analytics, lastUpdated: body.lastUpdated, syncStatus: "synced" }, false, video);
        return live.status === "synced" ? live : row;
    } catch {
        return row;
    }
}

export async function readDestinationInsights(target: InsightTarget, video: boolean, instagramAuthorizations?: InstagramAuthorizations): Promise<InsightRow> {
    const base = normalizeRow(target, {}, false, video);
    if (!target.providerPostId) return base;
    if (!target.accountId) return { ...base, status: "disconnected" };

    if (usesMetaInsights(target.platform)) {
        const [row] = await readMetaDestinations([target], target.providerPostId, video, instagramAuthorizations);
        return row ?? base;
    }

    const result = await requestAnalytics(target.providerPostId, target.platform, target.accountId);
    if (!result.entries) return { ...base, status: result.status };
    const entry = result.entries.find(item => item.accountId === target.accountId && item.platform === target.platform);
    return readMatchedInsights(target, entry ?? {}, result.pending, video);
}

export async function readLegacyInsights(platform: string, targets: InsightTarget[], video: boolean, instagramAuthorizations?: InstagramAuthorizations): Promise<InsightRow[]> {
    const base: InsightRow = { id: platform, platform, status: "unavailable" };
    const postId = targets[0]?.providerPostId;
    if (!postId) return [base];
    if (!targets.some(target => target.accountId)) return [{ ...base, status: "disconnected" }];

    if (usesMetaInsights(platform)) return readMetaDestinations(targets.filter(target => target.accountId), postId, video, instagramAuthorizations);

    const result = await requestAnalytics(postId, platform);
    if (!result.entries) return [{ ...base, status: result.status }];
    const matches = targets.flatMap(target => {
        const entry = result.entries.find(item => item.accountId === target.accountId && item.platform === platform);
        return entry && target.accountId ? [readMatchedInsights(target, entry, result.pending, video)] : [];
    });
    const rows = await Promise.all(matches);
    return rows.length ? rows : [{ ...base, status: result.pending ? "pending" : "unavailable" }];
}
