import { ZernioApiError } from "@zernio/node";
import type { Post as ProviderPost } from "@zernio/node";
import { Account } from "../models/Accounts.js";
import { post as Post } from "../models/post.model.js";
import zernio from "../config/Zernio.js";
import { recordActivity } from "./activityService.js";
import { isManagedPostMediaUrl, isSecureMediaUrl } from "./postMedia.js";

type StoredPost = InstanceType<typeof Post>;
type Destination = StoredPost["destinations"][number];
type Outcome = Pick<Destination, "status" | "providerPostId" | "platformPostUrl" | "publishedAt" | "error">;
const pending = ["queued", "submitting", "publishing"];
const unconfirmed = "Publishing could not be confirmed. Check this social account before creating another copy.";
const failureMessages: Record<string, string> = {
    auth_expired: "Reconnect this social account before retrying.",
    account_issue: "Check that this account is connected and has permission to publish.",
    user_content: "The platform rejected the caption or media. Review the requirements and create a corrected draft.",
    platform_rate_limit: "The platform is limiting requests. Wait before retrying.",
    quota_exhausted: "The provider reached its publishing quota. Wait for the quota to reset before retrying.",
    platform_error: "The social platform reported a publishing error. Try again after the platform recovers.",
};

function providerOutcome(remote: ProviderPost | undefined, providerPostId?: string): Outcome {
    const id = remote?._id || providerPostId;
    const target = remote?.platforms?.[0];
    if (target?.status === "published" || remote?.status === "published") {
        const url = target?.platformPostUrl;
        return { status: "published", providerPostId: id, publishedAt: new Date(),
            platformPostUrl: url && isSecureMediaUrl(url) ? url : undefined };
    }
    if (target?.status === "failed" || remote?.status === "failed") {
        return { status: "failed", providerPostId: id, error: failureMessages[target?.errorCategory ?? ""] ??
            "The provider rejected this publication. Check the account connection and the caption or media before retrying." };
    }
    if (id && (remote?.status === "scheduled" || remote?.status === "publishing")) {
        return { status: "publishing", providerPostId: id };
    }
    return { status: "unconfirmed", providerPostId: id, error: unconfirmed };
}

async function saveOutcome(post: StoredPost, target: Destination, outcome: Outcome) {
    const $set: Record<string, unknown> = { "destinations.$.status": outcome.status };
    const $unset: Record<string, 1> = {};
    for (const field of ["providerPostId", "platformPostUrl", "publishedAt", "error"] as const) {
        const path = `destinations.$.${field}`;
        if (outcome[field] === undefined) $unset[path] = 1;
        else $set[path] = outcome[field];
    }
    await Post.updateOne({ _id: post._id, destinations: { $elemMatch: {
        _id: target._id, status: target.status, startedAt: target.startedAt ?? null,
    } } }, { $set, $unset });
}

async function submitDestination(post: StoredPost, target: Destination, now: Date) {
    const claimed = await Post.findOneAndUpdate({ _id: post._id, scheduledfor: { $lte: now },
        status: { $in: ["scheduled", "publishing"] }, destinations: { $elemMatch: { _id: target._id, status: "queued" } },
    }, { $set: { status: "publishing", "destinations.$.status": "submitting", "destinations.$.startedAt": now } }, { returnDocument: "after" });
    const active = claimed?.destinations.id(target._id);
    if (!claimed || !active) return;

    let outcome: Outcome;
    try {
        const connected = await Account.exists({ _id: active.accountId, user: claimed.user, status: "connected", zernioAccountId: active.zernioAccountId });
        if (claimed.mediaUrl && !isManagedPostMediaUrl(claimed.mediaUrl, claimed.mediaType ?? "image")) {
            outcome = { status: "failed", providerPostId: active.providerPostId, error: "Replace this attachment with media from your library before publishing." };
        } else if (!connected) {
            outcome = { status: "failed", providerPostId: active.providerPostId, error: "Reconnect this social account before retrying." };
        } else if (active.providerPostId) {
            const response = await zernio.posts.retryPost({ path: { postId: active.providerPostId }, signal: AbortSignal.timeout(60000), throwOnError: true });
            outcome = providerOutcome(response.data?.post, active.providerPostId);
        } else {
            const response = await zernio.posts.createPost({
                body: { content: active.content, publishNow: true,
                    platforms: [{ platform: active.platform, accountId: active.zernioAccountId }],
                    ...(claimed.mediaUrl ? { mediaItems: [{ type: claimed.mediaType === "video" ? "video" : "image", url: claimed.mediaUrl }] } : {}),
                },
                headers: { "Idempotency-Key": `socialsync-post-${claimed._id}-${active._id}` },
                signal: AbortSignal.timeout(60000), throwOnError: true,
            });
            const data = response.data;
            outcome = providerOutcome(data && "post" in data ? data.post : undefined);
        }
    } catch (error) {
        const rejected = error instanceof ZernioApiError && [400, 401, 402, 403, 422, 429].includes(error.statusCode);
        outcome = rejected
            ? { status: "failed", providerPostId: active.providerPostId, error: "The provider rejected the request. Check the account connection or provider limits before retrying." }
            : { status: "unconfirmed", providerPostId: active.providerPostId, error: unconfirmed };
    }
    await saveOutcome(claimed, active, outcome);
}

export async function publishDestinations(post: StoredPost, now = new Date()) {
    for (const target of post.destinations) {
        if (target.status === "queued") {
            await submitDestination(post, target, now);
        } else if (target.status === "submitting" && (!target.startedAt || now.getTime() - target.startedAt.getTime() > 300_000)) {
            await saveOutcome(post, target, { status: "unconfirmed", providerPostId: target.providerPostId, error: unconfirmed });
        } else if (target.status === "publishing" && target.providerPostId) {
            try {
                const response = await zernio.posts.getPost({ path: { postId: target.providerPostId }, signal: AbortSignal.timeout(45000), throwOnError: true });
                await saveOutcome(post, target, providerOutcome(response.data?.post, target.providerPostId));
            } catch (error) {
                if (error instanceof ZernioApiError && error.statusCode === 404) {
                    await saveOutcome(post, target, { status: "unconfirmed", providerPostId: target.providerPostId, error: unconfirmed });
                }
            }
        }
    }

    const current = await Post.findById(post._id);
    if (!current || current.status !== "publishing" || current.destinations.some(target => pending.includes(target.status))) return;
    const published = current.destinations.every(target => target.status === "published");
    const message = published ? "Published to every selected account." : "Check the publishing result for each selected account.";
    const updated = await Post.updateOne({ _id: current._id, status: "publishing",
        destinations: published ? { $not: { $elemMatch: { status: { $ne: "published" } } } }
            : { $not: { $elemMatch: { status: { $in: pending } } }, $elemMatch: { status: { $in: ["failed", "unconfirmed"] } } },
    }, published ? { $set: { status: "published", publishedAt: new Date() }, $unset: { publishError: 1 } }
        : { $set: { status: "failed", publishError: message } });
    if (updated.modifiedCount) await recordActivity(current.user, published ? "POST_PUBLISHED" : "POST_FAILED", message, current._id);
}
