import crypto from "node:crypto";
import { getRequiredEnv } from "../config/env.js";

const DEFAULT_GRAPH_VERSION = "v22.0";
const STATE_TTL_MS = 10 * 60 * 1000;
const META_TIMEOUT_MS = 15_000;

export const META_OAUTH_SCOPES = [
    "pages_show_list",
    "pages_read_engagement",
    "read_insights",
    "instagram_basic",
    "instagram_manage_insights",
    "business_management",
] as const;

export class MetaGraphError extends Error {
    status: number;
    code?: string;

    constructor(message: string, status = 502, code?: string) {
        super(message);
        this.name = "MetaGraphError";
        this.status = status;
        this.code = code;
    }
}

export interface MetaConfig {
    appId: string;
    appSecret: string;
    graphVersion: string;
    callbackUrl: string;
    frontendUrl: string;
}

export function getEnvInstagramAccessToken(): string | null {
    const token =
        process.env.META_INSTAGRAM_ACCESS_TOKEN?.trim() ||
        process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
    return token || null;
}

export function getEnvInstagramAccountId(): string | null {
    const id = process.env.META_INSTAGRAM_ACCOUNT_ID?.trim();
    return id || null;
}

export function getMetaWebhookVerifyToken(): string | null {
    const token = process.env.META_WEBHOOK_VERIFY_TOKEN?.trim();
    return token || null;
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
    const aBuf = Buffer.from(a, "utf8");
    const bBuf = Buffer.from(b, "utf8");
    if (aBuf.length !== bBuf.length) return false;
    return crypto.timingSafeEqual(aBuf, bBuf);
}

export function verifyMetaWebhookChallenge(
    mode: unknown,
    verifyToken: unknown,
    challenge: unknown,
): { ok: true; challenge: string } | { ok: false; status: number; message: string } {
    const expectedToken = getMetaWebhookVerifyToken();
    if (!expectedToken) {
        return { ok: false, status: 503, message: "META_WEBHOOK_VERIFY_TOKEN is not configured." };
    }
    if (
        typeof mode !== "string" ||
        typeof verifyToken !== "string" ||
        typeof challenge !== "string" ||
        mode !== "subscribe" ||
        !challenge.length ||
        !timingSafeEqualStrings(verifyToken, expectedToken)
    ) {
        return { ok: false, status: 403, message: "Forbidden" };
    }
    return { ok: true, challenge };
}

export function verifyMetaWebhookSignature(rawBody: Buffer | undefined, signatureHeader: unknown): boolean {
    const appSecret = process.env.META_APP_SECRET?.trim();
    if (!appSecret || !rawBody || typeof signatureHeader !== "string") return false;
    if (!signatureHeader.startsWith("sha256=")) return false;
    const expected = `sha256=${crypto.createHmac("sha256", appSecret).update(rawBody).digest("hex")}`;
    return timingSafeEqualStrings(signatureHeader, expected);
}

export function getMetaConfig(): MetaConfig {
    const appId = getRequiredEnv("META_APP_ID").trim();
    const appSecret = getRequiredEnv("META_APP_SECRET").trim();
    const graphVersion = process.env.META_GRAPH_VERSION?.trim() || DEFAULT_GRAPH_VERSION;
    const port = Number(process.env.PORT || 5000);

    const rawBackendUrl =
        process.env.BACKEND_URL?.trim() ||
        process.env.RENDER_EXTERNAL_URL?.trim() ||
        (process.env.NODE_ENV === "production" ? "" : `http://localhost:${port}`);

    if (!rawBackendUrl) {
        throw new Error("BACKEND_URL is not configured for production Meta OAuth callbacks");
    }

    const backendUrl = new URL(rawBackendUrl);
    if (process.env.NODE_ENV === "production" && backendUrl.protocol !== "https:") {
        throw new Error("BACKEND_URL must use HTTPS in production");
    }

    const callbackUrl = new URL("/api/meta/oauth/callback", backendUrl).toString();
    const rawFrontendUrl =
        process.env.FRONTEND_URL?.trim() ||
        (process.env.NODE_ENV === "production" ? "" : "http://localhost:5173");

    if (!rawFrontendUrl) {
        throw new Error("FRONTEND_URL is not configured");
    }
    const frontendUrl = new URL(rawFrontendUrl).toString().replace(/\/$/, "");

    return { appId, appSecret, graphVersion, callbackUrl, frontendUrl };
}

interface SignedStatePayload {
    userId: string;
    nonce: string;
    exp: number;
}

export function signMetaOAuthState(userId: string, secret: string): string {
    const payload: SignedStatePayload = {
        userId,
        nonce: crypto.randomBytes(16).toString("hex"),
        exp: Date.now() + STATE_TTL_MS,
    };
    const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const sig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
    return `${encoded}.${sig}`;
}

export function verifyMetaOAuthState(state: string, secret: string): SignedStatePayload | null {
    const parts = state.split(".");
    if (parts.length !== 2) return null;
    const [encoded, providedSig] = parts;
    if (!encoded || !providedSig) return null;

    const expectedSig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
    if (!timingSafeEqualStrings(providedSig, expectedSig)) return null;

    try {
        const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SignedStatePayload;
        if (!parsed.userId || typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

export function buildMetaAuthUrl(userId: string): { url: string; callbackUrl: string } {
    const config = getMetaConfig();
    const state = signMetaOAuthState(userId, config.appSecret);
    const authUrl = new URL(`https://www.facebook.com/${config.graphVersion}/dialog/oauth`);
    authUrl.searchParams.set("client_id", config.appId);
    authUrl.searchParams.set("redirect_uri", config.callbackUrl);
    authUrl.searchParams.set("state", state);
    authUrl.searchParams.set("scope", META_OAUTH_SCOPES.join(","));
    authUrl.searchParams.set("response_type", "code");
    return { url: authUrl.toString(), callbackUrl: config.callbackUrl };
}

async function graphFetch<T>(url: string, accessToken?: string): Promise<T> {
    const target = new URL(url);
    const headers: Record<string, string> = {};
    if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), META_TIMEOUT_MS);
    try {
        const response = await fetch(target.toString(), {
            headers,
            signal: controller.signal,
        });
        const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
        if (!response.ok) {
            const errObj = data.error as { message?: string; code?: number } | undefined;
            const status = response.status === 401 || response.status === 403 ? 401 : 502;
            throw new MetaGraphError(
                errObj?.message || `Meta Graph API request failed (${response.status})`,
                status,
                errObj?.code ? String(errObj.code) : undefined,
            );
        }
        return data as T;
    } catch (error) {
        if (error instanceof MetaGraphError) throw error;
        throw new MetaGraphError("Unable to reach Meta Graph API. Please try again.", 502);
    } finally {
        clearTimeout(timer);
    }
}

export interface MetaPageRecord {
    pageId: string;
    pageName: string;
    pageAccessToken: string;
    instagramBusinessAccountId?: string;
    instagramUsername?: string;
    instagramName?: string;
    instagramProfilePictureUrl?: string;
}

export interface MetaExchangeResult {
    metaUserId: string;
    metaUserName?: string;
    userAccessToken: string;
    tokenExpiresAt: Date;
    pages: MetaPageRecord[];
}

export async function exchangeMetaCodeForConnection(code: string): Promise<MetaExchangeResult> {
    const config = getMetaConfig();
    const base = `https://graph.facebook.com/${config.graphVersion}`;

    const shortTokenUrl = new URL(`${base}/oauth/access_token`);
    shortTokenUrl.searchParams.set("client_id", config.appId);
    shortTokenUrl.searchParams.set("client_secret", config.appSecret);
    shortTokenUrl.searchParams.set("redirect_uri", config.callbackUrl);
    shortTokenUrl.searchParams.set("code", code);

    const shortToken = await graphFetch<{ access_token?: string; expires_in?: number }>(shortTokenUrl.toString());
    if (!shortToken.access_token) {
        throw new MetaGraphError("Meta did not return an access token", 502);
    }

    const longTokenUrl = new URL(`${base}/oauth/access_token`);
    longTokenUrl.searchParams.set("grant_type", "fb_exchange_token");
    longTokenUrl.searchParams.set("client_id", config.appId);
    longTokenUrl.searchParams.set("client_secret", config.appSecret);
    longTokenUrl.searchParams.set("fb_exchange_token", shortToken.access_token);

    const longToken = await graphFetch<{ access_token?: string; expires_in?: number }>(longTokenUrl.toString());
    const userAccessToken = longToken.access_token || shortToken.access_token;
    const expiresInSeconds = longToken.expires_in || shortToken.expires_in || 60 * 24 * 60 * 60;
    const tokenExpiresAt = new Date(Date.now() + expiresInSeconds * 1000);

    const me = await graphFetch<{ id: string; name?: string }>(`${base}/me?fields=id,name`, userAccessToken);

    interface RawPage {
        id: string;
        name: string;
        access_token?: string;
        instagram_business_account?: {
            id: string;
            username?: string;
            name?: string;
            profile_picture_url?: string;
        };
    }

    const accountsRes = await graphFetch<{ data?: RawPage[] }>(
        `${base}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username,name,profile_picture_url}`,
        userAccessToken,
    );

    const pages: MetaPageRecord[] = (accountsRes.data ?? [])
        .filter((p) => Boolean(p.id && p.access_token))
        .map((p) => ({
            pageId: p.id,
            pageName: p.name,
            pageAccessToken: p.access_token!,
            instagramBusinessAccountId: p.instagram_business_account?.id,
            instagramUsername: p.instagram_business_account?.username,
            instagramName: p.instagram_business_account?.name,
            instagramProfilePictureUrl: p.instagram_business_account?.profile_picture_url,
        }));

    return {
        metaUserId: me.id,
        metaUserName: me.name,
        userAccessToken,
        tokenExpiresAt,
        pages,
    };
}

export interface DiscoveredInstagramAccount {
    igAccountId: string;
    accessToken: string;
    pageId?: string;
    pageName?: string;
    username?: string;
}

export async function discoverInstagramAccountsFromToken(accessToken: string): Promise<DiscoveredInstagramAccount[]> {
    const graphVersion = process.env.META_GRAPH_VERSION?.trim() || DEFAULT_GRAPH_VERSION;
    if (accessToken.startsWith("IG")) {
        const me = await graphFetch<{ id?: string; user_id?: string; username?: string }>(
            `https://graph.instagram.com/${graphVersion}/me?fields=user_id,username`,
            accessToken,
        );
        const igAccountId = me.user_id || me.id;
        return igAccountId ? [{ igAccountId, accessToken, username: me.username }] : [];
    }

    const base = `https://graph.facebook.com/${graphVersion}`;
    const discovered: DiscoveredInstagramAccount[] = [];

    try {
        const accountsRes = await graphFetch<{
            data?: Array<{
                id: string;
                name?: string;
                access_token?: string;
                instagram_business_account?: { id: string; username?: string };
            }>;
        }>(
            `${base}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}`,
            accessToken,
        );
        for (const page of accountsRes.data ?? []) {
            if (page.instagram_business_account?.id) {
                discovered.push({
                    igAccountId: page.instagram_business_account.id,
                    accessToken: page.access_token || accessToken,
                    pageId: page.id,
                    pageName: page.name,
                    username: page.instagram_business_account.username,
                });
            }
        }
    } catch (error) {
        if (error instanceof MetaGraphError && error.status === 401) throw error;
    }

    if (discovered.length > 0) return discovered;

    // Fallback when token is a Facebook Page access token rather than a User access token
    const mePage = await graphFetch<{
        id?: string;
        name?: string;
        instagram_business_account?: { id: string; username?: string };
    }>(`${base}/me?fields=id,name,instagram_business_account{id,username}`, accessToken);

    if (mePage.instagram_business_account?.id) {
        discovered.push({
            igAccountId: mePage.instagram_business_account.id,
            accessToken,
            pageId: mePage.id,
            pageName: mePage.name,
            username: mePage.instagram_business_account.username,
        });
    }

    return discovered;
}

export async function fetchFacebookPageInsights(
    pageId: string,
    pageAccessToken: string,
    period: "day" | "week" | "days_28" = "days_28",
) {
    const graphVersion = process.env.META_GRAPH_VERSION?.trim() || DEFAULT_GRAPH_VERSION;
    const base = `https://graph.facebook.com/${graphVersion}`;

    const pageMetrics = [
        "page_impressions_unique",
        "page_post_engagements",
        "page_views_total",
        "page_fans",
    ].join(",");

    const [pageInfo, pageInsights, postsData] = await Promise.all([
        graphFetch<Record<string, unknown>>(
            `${base}/${encodeURIComponent(pageId)}?fields=id,name,followers_count,fan_count`,
            pageAccessToken,
        ),
        graphFetch<{ data?: Array<Record<string, unknown>> }>(
            `${base}/${encodeURIComponent(pageId)}/insights?metric=${pageMetrics}&period=${period}`,
            pageAccessToken,
        ).catch(() => ({ data: [] })),
        graphFetch<{ data?: Array<Record<string, unknown>> }>(
            `${base}/${encodeURIComponent(pageId)}/published_posts?fields=id,message,created_time,permalink_url,shares,likes.summary(true),comments.summary(true),insights.metric(post_impressions_unique,post_engaged_users)&limit=10`,
            pageAccessToken,
        ).catch(() => ({ data: [] })),
    ]);

    return {
        page: pageInfo,
        period,
        accountInsights: pageInsights.data ?? [],
        recentPosts: postsData.data ?? [],
    };
}

export async function fetchInstagramInsights(
    igAccountId: string,
    accessToken: string,
    period: "day" | "week" | "days_28" = "days_28",
) {
    const graphVersion = process.env.META_GRAPH_VERSION?.trim() || DEFAULT_GRAPH_VERSION;
    const isIgLoginToken = accessToken.startsWith("IG");
    const base = isIgLoginToken
        ? `https://graph.instagram.com/${graphVersion}`
        : `https://graph.facebook.com/${graphVersion}`;

    const accountMetrics = ["reach", "profile_views", "follower_count", "views"].join(",");
    const mediaMetrics = ["reach", "views", "saved", "shares", "total_interactions"].join(",");

    const [profile, accountInsights, mediaData] = await Promise.all([
        graphFetch<Record<string, unknown>>(
            `${base}/${encodeURIComponent(igAccountId)}?fields=id,username,name,followers_count,media_count,profile_picture_url`,
            accessToken,
        ),
        graphFetch<{ data?: Array<Record<string, unknown>> }>(
            `${base}/${encodeURIComponent(igAccountId)}/insights?metric=${accountMetrics}&period=${period}&metric_type=total_value`,
            accessToken,
        ).catch(() => ({ data: [] })),
        graphFetch<{ data?: Array<Record<string, unknown>> }>(
            `${base}/${encodeURIComponent(igAccountId)}/media?fields=id,caption,media_type,permalink,timestamp,like_count,comments_count,insights.metric(${mediaMetrics})&limit=10`,
            accessToken,
        ).catch(() => ({ data: [] })),
    ]);

    return {
        profile,
        period,
        accountInsights: accountInsights.data ?? [],
        recentMedia: mediaData.data ?? [],
    };
}
