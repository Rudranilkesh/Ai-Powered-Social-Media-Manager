import { Request, Response } from "express";
import mongoose from "mongoose";
import { AuthRequest } from "../middlewares/auth.middlewares.js";
import { MetaConnection } from "../models/MetaConnection.js";
import { recordActivity } from "../services/activityService.js";
import {
    buildMetaAuthUrl,
    discoverInstagramAccountsFromToken,
    exchangeMetaCodeForConnection,
    fetchFacebookPageInsights,
    fetchInstagramInsights,
    getEnvInstagramAccessToken,
    getEnvInstagramAccountId,
    getMetaConfig,
    getMetaWebhookVerifyToken,
    MetaGraphError,
    verifyMetaOAuthState,
    verifyMetaWebhookChallenge,
    verifyMetaWebhookSignature,
} from "../services/metaGraph.service.js";

function parsePeriod(raw: unknown): "day" | "week" | "days_28" {
    if (raw === "day" || raw === "week" || raw === "days_28") return raw;
    return "days_28";
}

function redirectWithStatus(res: Response, frontendUrl: string, status: "complete" | "error", reason?: string) {
    const target = new URL("/accounts", frontendUrl);
    target.searchParams.set("meta_connection", status);
    if (reason) target.searchParams.set("reason", reason);
    res.redirect(target.toString());
}

// GET /api/meta/webhook
export const verifyMetaWebhook = (req: Request, res: Response): void => {
    const result = verifyMetaWebhookChallenge(
        req.query["hub.mode"],
        req.query["hub.verify_token"],
        req.query["hub.challenge"],
    );
    if (!result.ok) {
        res.status(result.status).type("text/plain").send(result.message);
        return;
    }
    res.status(200).type("text/plain").send(result.challenge);
};

// POST /api/meta/webhook
export const receiveMetaWebhook = (req: Request, res: Response): void => {
    if (!process.env.META_APP_SECRET?.trim()) {
        res.status(503).json({ message: "META_APP_SECRET is not configured." });
        return;
    }
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    if (!verifyMetaWebhookSignature(rawBody, req.headers["x-hub-signature-256"])) {
        res.status(403).type("text/plain").send("Invalid signature");
        return;
    }
    res.status(200).type("text/plain").send("EVENT_RECEIVED");
};

// GET /api/meta/oauth/url
export const getMetaAuthUrl = async (req: AuthRequest, res: Response): Promise<void> => {
    if (!req.user) {
        res.status(401).json({ message: "Not authorized" });
        return;
    }
    try {
        const result = buildMetaAuthUrl(req.user._id.toString());
        res.json(result);
    } catch (error) {
        const message = error instanceof Error && error.message.includes("not configured")
            ? error.message
            : "Unable to start Meta OAuth connection. Check Meta configuration.";
        res.status(503).json({ message });
    }
};

// GET /api/meta/oauth/callback
export const handleMetaCallback = async (req: Request, res: Response): Promise<void> => {
    let config;
    try {
        config = getMetaConfig();
    } catch {
        res.status(503).json({ message: "Meta OAuth is not configured on this server." });
        return;
    }

    const oauthError = typeof req.query.error === "string" ? req.query.error : undefined;
    if (oauthError) {
        redirectWithStatus(res, config.frontendUrl, "error", oauthError);
        return;
    }

    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";
    if (!code || !state) {
        redirectWithStatus(res, config.frontendUrl, "error", "missing_code_or_state");
        return;
    }

    const verifiedState = verifyMetaOAuthState(state, config.appSecret);
    if (!verifiedState) {
        redirectWithStatus(res, config.frontendUrl, "error", "invalid_or_expired_state");
        return;
    }

    try {
        const exchange = await exchangeMetaCodeForConnection(code);
        await MetaConnection.findOneAndUpdate(
            { user: verifiedState.userId },
            {
                user: verifiedState.userId,
                metaUserId: exchange.metaUserId,
                metaUserName: exchange.metaUserName,
                userAccessToken: exchange.userAccessToken,
                tokenExpiresAt: exchange.tokenExpiresAt,
                pages: exchange.pages,
                status: "connected",
                lastSyncedAt: new Date(),
            },
            { upsert: true, new: true, runValidators: true },
        );

        await recordActivity(
            new mongoose.Types.ObjectId(verifiedState.userId),
            "ACCOUNT_CONNECTED",
            `Connected Meta Graph API (${exchange.pages.length} Facebook page(s) discovered).`,
        );

        redirectWithStatus(res, config.frontendUrl, "complete");
    } catch {
        redirectWithStatus(res, config.frontendUrl, "error", "token_exchange_failed");
    }
};

// GET /api/meta/status
export const getMetaStatus = async (req: AuthRequest, res: Response): Promise<void> => {
    if (!req.user) {
        res.status(401).json({ message: "Not authorized" });
        return;
    }
    try {
        const connection = await MetaConnection.findOne({ user: req.user._id }).lean();
        const envTokenConfigured = Boolean(getEnvInstagramAccessToken());
        const webhookConfigured = Boolean(getMetaWebhookVerifyToken());

        if (!connection || connection.status !== "connected") {
            res.json({
                connected: false,
                envTokenConfigured,
                webhookConfigured,
                pages: [],
            });
            return;
        }
        res.json({
            connected: true,
            envTokenConfigured,
            webhookConfigured,
            metaUserId: connection.metaUserId,
            metaUserName: connection.metaUserName,
            tokenExpiresAt: connection.tokenExpiresAt,
            lastSyncedAt: connection.lastSyncedAt,
            pages: (connection.pages ?? []).map((p) => ({
                pageId: p.pageId,
                pageName: p.pageName,
                instagramBusinessAccountId: p.instagramBusinessAccountId,
                instagramUsername: p.instagramUsername,
                instagramName: p.instagramName,
                instagramProfilePictureUrl: p.instagramProfilePictureUrl,
            })),
        });
    } catch {
        res.status(500).json({ message: "Unable to load Meta connection status." });
    }
};

// DELETE /api/meta/disconnect
export const disconnectMeta = async (req: AuthRequest, res: Response): Promise<void> => {
    if (!req.user) {
        res.status(401).json({ message: "Not authorized" });
        return;
    }
    try {
        await MetaConnection.deleteOne({ user: req.user._id });
        await recordActivity(req.user._id, "ACCOUNT_DISCONNECTED", "Disconnected direct Meta Graph API access.");
        res.json({ message: "Meta connection disconnected successfully" });
    } catch {
        res.status(500).json({ message: "Unable to disconnect Meta connection." });
    }
};

// GET /api/meta/insights/facebook/:pageId
export const getFacebookPageInsights = async (req: AuthRequest, res: Response): Promise<void> => {
    if (!req.user) {
        res.status(401).json({ message: "Not authorized" });
        return;
    }
    const pageId = typeof req.params.pageId === "string" ? req.params.pageId.trim() : "";
    if (!pageId) {
        res.status(400).json({ message: "Valid Facebook pageId is required." });
        return;
    }
    try {
        const connection = await MetaConnection.findOne({ user: req.user._id, status: "connected" })
            .select("+pages.pageAccessToken")
            .lean();
        const page = connection?.pages?.find((p) => p.pageId === pageId);
        if (!page?.pageAccessToken) {
            res.status(404).json({ message: "Connected Facebook page not found in your Meta connection." });
            return;
        }
        const insights = await fetchFacebookPageInsights(page.pageId, page.pageAccessToken, parsePeriod(req.query.period));
        res.json(insights);
    } catch (error) {
        if (error instanceof MetaGraphError) {
            res.status(error.status).json({ message: error.message, code: error.code });
            return;
        }
        res.status(502).json({ message: "Unable to fetch Facebook Page insights." });
    }
};

// GET /api/meta/insights/instagram/:igAccountId?
export const getInstagramAccountInsights = async (req: AuthRequest, res: Response): Promise<void> => {
    if (!req.user) {
        res.status(401).json({ message: "Not authorized" });
        return;
    }
    const requestedId = typeof req.params.igAccountId === "string" ? req.params.igAccountId.trim() : "";
    const period = parsePeriod(req.query.period);

    try {
        const connection = await MetaConnection.findOne({ user: req.user._id, status: "connected" })
            .select("+pages.pageAccessToken")
            .lean();

        const oauthPage = requestedId
            ? connection?.pages?.find((p) => p.instagramBusinessAccountId === requestedId)
            : connection?.pages?.find((p) => Boolean(p.instagramBusinessAccountId));

        if (oauthPage?.instagramBusinessAccountId && oauthPage.pageAccessToken) {
            const insights = await fetchInstagramInsights(
                oauthPage.instagramBusinessAccountId,
                oauthPage.pageAccessToken,
                period,
            );
            res.json({ source: "oauth", ...insights });
            return;
        }

        const envToken = getEnvInstagramAccessToken();
        if (!envToken) {
            res.status(404).json({
                message: "No connected Instagram Business account found. Connect Meta or configure META_INSTAGRAM_ACCESS_TOKEN.",
            });
            return;
        }

        const envAccountId = getEnvInstagramAccountId();
        let targetId = "";
        let targetToken = envToken;

        if (requestedId) {
            if (envAccountId && requestedId === envAccountId) {
                targetId = envAccountId;
            } else {
                const discovered = await discoverInstagramAccountsFromToken(envToken);
                const match = discovered.find((item) => item.igAccountId === requestedId);
                if (!match) {
                    res.status(404).json({ message: "Instagram Business account not found for your Meta token." });
                    return;
                }
                targetId = match.igAccountId;
                targetToken = match.accessToken;
            }
        } else if (envAccountId) {
            targetId = envAccountId;
        } else {
            const discovered = await discoverInstagramAccountsFromToken(envToken);
            if (!discovered.length) {
                res.status(404).json({
                    message: "No Instagram Business account was found for META_INSTAGRAM_ACCESS_TOKEN. Link an IG Business account to your Page or set META_INSTAGRAM_ACCOUNT_ID.",
                });
                return;
            }
            targetId = discovered[0].igAccountId;
            targetToken = discovered[0].accessToken;
        }

        const insights = await fetchInstagramInsights(targetId, targetToken, period);
        res.json({ source: "env", ...insights });
    } catch (error) {
        if (error instanceof MetaGraphError) {
            res.status(error.status).json({ message: error.message, code: error.code });
            return;
        }
        res.status(502).json({ message: "Unable to fetch Instagram insights." });
    }
};
