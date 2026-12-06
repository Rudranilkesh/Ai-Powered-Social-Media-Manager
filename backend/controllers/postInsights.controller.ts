import type { Response } from "express";
import { isObjectIdOrHexString } from "mongoose";
import type { AuthRequest } from "../middlewares/auth.middlewares.js";
import { Account } from "../models/Accounts.js";
import { MetaConnection } from "../models/MetaConnection.js";
import { post as Post } from "../models/post.model.js";
import { PostInsights } from "../models/PostInsights.js";
import { canonicalPlatform } from "../services/connectedAccounts.js";
import type { StoredPlatform } from "../services/connectedAccounts.js";
import { readDestinationInsights, readLegacyInsights } from "../services/postInsights.js";
import type { InsightRow, InsightTarget } from "../services/postInsights.js";
import type { InstagramAuthorization } from "../services/metaPostInsights.js";

const refreshes = new Map<string, Promise<{ rows: InsightRow[]; checkedAt: Date }>>();

export async function getPostInsights(req: AuthRequest, res: Response): Promise<void> {
    if (!req.user) { res.status(401).json({ message: "Not authorized" }); return; }
    const { id } = req.params;
    if (typeof id !== "string" || !isObjectIdOrHexString(id)) {
        res.status(400).json({ message: "Choose a valid post." }); return;
    }

    const owner = { _id: id, user: req.user._id };
    res.setHeader("Cache-Control", "private, no-store");
    try {
        const post = await Post.findOne({
            ...owner,
            $or: [{ status: "published" }, { "destinations.status": "published" }],
        }).lean();
        if (!post) { res.status(404).json({ message: "Published post not found." }); return; }

        const destinations = (post.destinations ?? []).filter(item => item.status === "published");
        const send = <T extends { id: string }>(rows: readonly T[], checkedAt?: Date | null) => {
            const meta = { postId: id, checkedAt: checkedAt?.toISOString() };
            if (!post.destinations?.length) { res.json({ ...meta, rows }); return; }
            const byId = new Map(rows.map(row => [row.id, row]));
            const results = post.destinations.map((item): InsightRow | T => byId.get(String(item._id)) ?? {
                id: String(item._id), platform: item.platform, handle: item.handle,
                status: item.status === "failed" ? "publish_failed" : "not_published",
            });
            res.json({ ...meta, rows: results });
        };
        const platforms = [...new Set((post.platforms ?? []).map(value => canonicalPlatform(value as StoredPlatform)))];
        const accounts = await Account.find({
            user: owner.user, status: "connected",
            ...(destinations.length ? { _id: { $in: destinations.map(item => item.accountId) } } : {}),
        }).select("_id platform handle zernioAccountId").lean();

        const targets: InsightTarget[] = destinations.map(item => ({
            id: String(item._id), platform: item.platform, handle: item.handle, url: item.platformPostUrl ?? undefined,
            providerPostId: item.providerPostId ?? undefined,
            accountId: accounts.find(account => String(account._id) === String(item.accountId) &&
                account.zernioAccountId === item.zernioAccountId)?.zernioAccountId ?? undefined,
        }));

        if (!destinations.length) {
            for (const platform of platforms) {
                const matches = accounts.filter(account => canonicalPlatform(account.platform as StoredPlatform) === platform && account.zernioAccountId);
                // Older posts only have a shared Zernio post ID. Zernio must find the same post and an owned account.
                if (post.providerPostId && matches.length) {
                    for (const account of matches) targets.push({
                        id: String(account._id), platform, handle: account.handle,
                        providerPostId: post.providerPostId, accountId: account.zernioAccountId ?? undefined,
                    });
                } else {
                    targets.push({ id: platform, platform, providerPostId: post.providerPostId ?? undefined });
                }
            }
        }

        const source = "meta-post-insights-v1:" + JSON.stringify(targets);
        const cached = await PostInsights.findOne({ ...owner, source, expiresAt: { $gt: new Date() } }).lean();
        if (cached && (req.query?.refresh !== "true" || cached.rows.some(row => row.status === "rate_limited"))) {
            send(cached.rows, cached.checkedAt);
            return;
        }

        const key = String(owner.user) + ":" + id + ":" + source;
        let refresh = refreshes.get(key);
        if (!refresh) {
            refresh = (async () => {
                const video = post.mediaType === "video";
                const instagramTargets = targets.filter(target => target.platform === "instagram" && target.accountId && target.handle);
                const instagramAuthorizations = new Map<string, InstagramAuthorization>();
                if (instagramTargets.length) {
                    const connection = await MetaConnection.findOne({ user: owner.user, status: "connected" })
                        .select("+pages.pageAccessToken").lean();
                    for (const target of instagramTargets) {
                        const page = connection?.pages.find(item => item.instagramUsername?.toLowerCase() ===
                            target.handle?.replace(/^@/, "").toLowerCase());
                        if (page?.instagramBusinessAccountId && page.pageAccessToken) {
                            instagramAuthorizations.set(target.id, {
                                accountId: page.instagramBusinessAccountId, accessToken: page.pageAccessToken,
                            });
                        }
                    }
                }
                const latest = destinations.length
                    ? await Promise.all(targets.map(target => readDestinationInsights(target, video, instagramAuthorizations)))
                    : (await Promise.all(platforms.map(platform => readLegacyInsights(platform, targets.filter(target => target.platform === platform), video, instagramAuthorizations)))).flat();
                const previousById = new Map(cached?.rows.map(row => [row.id, row]));
                const rows = latest.map(row => {
                    const previous = previousById.get(row.id);
                    if (previous?.metrics &&
                        (row.status === "pending" || row.status === "rate_limited" || row.status === "error")) {
                        return { ...row, metrics: { ...previous.metrics, ...row.metrics }, updatedAt: previous.updatedAt ?? undefined };
                    }
                    return row;
                });
                const checkedAt = new Date();
                const waitMs = rows.every(row => row.status === "synced") ? 10 * 60_000 : 60_000;
                await PostInsights.updateOne(owner, { $set: { source, rows, checkedAt, expiresAt: new Date(checkedAt.getTime() + waitMs) } }, { upsert: true });
                return { rows, checkedAt };
            })().finally(() => refreshes.delete(key));
            refreshes.set(key, refresh);
        }
        const { rows, checkedAt } = await refresh;
        send(rows, checkedAt);
    } catch {
        console.error("Unable to load post insights");
        res.status(500).json({ message: "Unable to load post insights. Please try again." });
    }
}
