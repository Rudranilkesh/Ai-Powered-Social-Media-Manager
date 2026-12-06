import type { InsightRow } from "./postInsights.js";

type Metrics = NonNullable<InsightRow["metrics"]>;
export interface InstagramAuthorization {
    accountId: string;
    accessToken: string;
}
type FetchStatus = "access_required" | "rate_limited" | "unavailable" | "error";
type GraphResult = { body: Record<string, unknown>; status?: never } | { body?: never; status: FetchStatus };
const graphVersion = "v27.0";
const instagramOrigin = "https://graph.instagram.com";
const facebookOrigin = "https://graph.facebook.com";

export function usesMetaInsights(platform: string) {
    return platform === "instagram" || platform === "facebook";
}

function record(value: unknown): Record<string, unknown> {
    return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

function id(value: unknown): string | undefined {
    return typeof value === "string" && /^\d+$/.test(value) ? value : undefined;
}

function count(value: unknown): number | undefined {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

async function graph(origin: string, path: string, token: string, params: Record<string, string>, signal: AbortSignal): Promise<GraphResult> {
    const url = new URL(`/${graphVersion}/${path}`, origin);
    url.search = new URLSearchParams(params).toString();
    try {
        const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal, redirect: "error" });
        const body = record(await response.json().catch(() => undefined));
        const code = record(body.error).code;
        if (response.status === 429 || [4, 17, 32, 613, 80001].includes(Number(code))) return { status: "rate_limited" };
        if (response.status === 401 || response.status === 403 || [10, 190, 200, 283].includes(Number(code))) {
            return { status: "access_required" };
        }
        if (response.status === 404 || code === 100) return { status: "unavailable" };
        if (!response.ok || body.error) return { status: "error" };
        return { body };
    } catch {
        return { status: "error" };
    }
}

function instagramShortcode(value: unknown) {
    if (typeof value !== "string") return undefined;
    try {
        const url = new URL(value);
        if (url.protocol !== "https:" || url.username || url.password ||
            !["www.instagram.com", "instagram.com"].includes(url.hostname)) return undefined;
        return /^\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)\/?$/.exec(url.pathname)?.[1];
    } catch {
        return undefined;
    }
}

function metricsFromInsights(body: Record<string, unknown>, allowed: Record<string, keyof Metrics>): Metrics {
    const metrics: Metrics = {};
    for (const item of Array.isArray(body.data) ? body.data : []) {
        const insight = record(item);
        const metric = typeof insight.name === "string" && Object.prototype.hasOwnProperty.call(allowed, insight.name)
            ? allowed[insight.name] : undefined;
        const values = Array.isArray(insight.values) ? insight.values : [];
        const value = count(record(insight.total_value).value) ?? count(record(values[0]).value);
        if (metric && value !== undefined) metrics[metric] = value;
    }
    return metrics;
}

function result(row: InsightRow, metrics: Metrics, status: InsightRow["status"] = "synced"): InsightRow {
    const available = Object.fromEntries(Object.entries(metrics).filter(([, value]) => value !== undefined));
    return Object.keys(available).length
        ? { ...row, status, metrics: available }
        : { ...row, status: status === "synced" ? "unavailable" : status };
}

async function instagram(row: InsightRow, nativeId: string | undefined, signal: AbortSignal, authorization?: InstagramAuthorization): Promise<InsightRow> {
    const token = authorization?.accessToken ?? process.env.META_INSTAGRAM_ACCESS_TOKEN?.trim();
    if (!token) return { ...row, status: "access_required" };
    const facebookLogin = Boolean(authorization) || process.env.META_INSTAGRAM_LOGIN === "facebook";
    const origin = facebookLogin ? facebookOrigin : instagramOrigin;
    const shortcode = instagramShortcode(row.url);
    const mediaId = id(nativeId);
    if (!shortcode && !mediaId) return row;

    const accountId = facebookLogin ? id(authorization?.accountId ?? process.env.META_INSTAGRAM_USER_ID?.trim()) : undefined;
    if (facebookLogin && !accountId) return { ...row, status: "access_required" };
    const account = await graph(origin, accountId ?? "me", token, {
        fields: facebookLogin ? "id,username" : "user_id,username",
    }, signal);
    if (!account.body) return { ...row, status: account.status };
    const owner = accountId ?? id(account.body.user_id);
    if (!owner || typeof account.body.username !== "string") return row;
    const expectedHandle = row.handle?.replace(/^@/, "").toLowerCase();
    if (!expectedHandle || account.body.username.toLowerCase() !== expectedHandle) return { ...row, status: "access_required" };

    // The copy published through Zernio can have a different ID for this Meta app.
    // Confirm it against the authenticated account's own media by exact permalink.
    let after: string | undefined;
    for (let page = 0; page < 3; page++) {
        const collection = await graph(origin, `${owner}/media`, token, {
            fields: "id,permalink,like_count,comments_count", limit: "50", ...(after ? { after } : {}),
        }, signal);
        if (!collection.body) return { ...row, status: collection.status };
        const media = (Array.isArray(collection.body.data) ? collection.body.data : []).map(record).find(item =>
            shortcode ? instagramShortcode(item.permalink) === shortcode : id(item.id) === mediaId);
        const matchedId = id(media?.id);
        if (media && matchedId) {
            const path = `${matchedId}/insights`;
            let insights = await graph(origin, path, token, { metric: "views,reach,shares" }, signal);
            if (insights.status === "unavailable") {
                insights = await graph(origin, path, token, { metric: "views,reach" }, signal);
            }
            const engagement = { likes: count(media.like_count), comments: count(media.comments_count) };
            return insights.body
                ? result(row, { ...engagement, ...metricsFromInsights(insights.body, { views: "views", reach: "reach", shares: "shares" }) })
                : result(row, engagement, insights.status);
        }
        const paging = record(collection.body.paging);
        const cursor = record(paging.cursors).after;
        if (typeof paging.next !== "string" || typeof cursor !== "string" || !cursor || cursor === after) break;
        after = cursor;
    }
    return row;
}

async function facebook(row: InsightRow, nativeId: string | undefined, signal: AbortSignal): Promise<InsightRow> {
    const token = process.env.META_FACEBOOK_PAGE_ACCESS_TOKEN?.trim();
    if (!token) return { ...row, status: "access_required" };
    if (!nativeId || !/^\d+(?:_\d+)?$/.test(nativeId)) return row;
    const account = await graph(facebookOrigin, "me", token, { fields: "id" }, signal);
    if (!account.body) return { ...row, status: account.status };
    const owner = id(account.body.id);
    if (!owner) return row;
    const postId = nativeId.includes("_") ? nativeId : `${owner}_${nativeId}`;
    if (!postId.startsWith(`${owner}_`)) return { ...row, status: "access_required" };

    const [post, insights] = await Promise.all([
        graph(facebookOrigin, postId, token, { fields: "id,reactions.limit(0).summary(true),comments.limit(0).summary(true),shares" }, signal),
        graph(facebookOrigin, `${postId}/insights`, token, { metric: "post_media_view,post_total_media_view_unique" }, signal),
    ]);
    const nativeMetrics = post.body?.id === postId ? {
        likes: count(record(record(post.body.reactions).summary).total_count),
        comments: count(record(record(post.body.comments).summary).total_count),
        shares: count(record(post.body.shares).count),
    } : {};
    if (!insights.body) return result(row, nativeMetrics, insights.status);
    const stats = metricsFromInsights(insights.body, { post_media_view: "views", post_total_media_view_unique: "reach" });
    return result(row, { ...nativeMetrics, ...stats }, !post.body && post.status !== "unavailable" ? post.status : "synced");
}

export function readMetaPostInsights(row: InsightRow, nativeId: unknown, instagramAuthorization?: InstagramAuthorization) {
    const signal = AbortSignal.timeout(8000);
    const native = typeof nativeId === "string" ? nativeId : undefined;
    return row.platform === "instagram" ? instagram(row, native, signal, instagramAuthorization) : facebook(row, native, signal);
}
