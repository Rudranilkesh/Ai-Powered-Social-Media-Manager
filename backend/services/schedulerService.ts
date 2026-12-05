import cron from "node-cron";
import { ZernioApiError } from "@zernio/node";
import type { CreatePostData, Post as ProviderPost } from "@zernio/node";
import { post as Post } from "../models/post.model.js";
import { connectedAccounts, canonicalPlatform } from "./connectedAccounts.js";
import { recordActivity } from "./activityService.js";
import zernio from "../config/Zernio.js";
import { publishDestinations } from "./destinationPublishing.js";
import { isManagedPostMediaUrl } from "./postMedia.js";

type StoredPost = InstanceType<typeof Post>;

async function applyProviderStatus(post: StoredPost, remote: ProviderPost | undefined) {
    if (!remote?.status) throw new Error("Provider returned no publishing status");
    if (remote._id) post.providerPostId = remote._id;
    if (remote.status === "published") {
        post.status = "published";
        post.publishedAt = new Date();
        post.publishError = undefined;
    } else if (remote.status === "scheduled" || remote.status === "publishing") {
        if (!post.providerPostId) throw new Error("Provider returned no post ID");
        post.status = "publishing";
        post.publishError = undefined;
    } else {
        post.status = "failed";
        post.publishError = remote.status === "partial"
            ? "Only some destinations published. Check your social accounts before scheduling another copy."
            : "The provider could not publish this post. Check your account connections before scheduling another copy.";
    }
    await post.save();
    if (post.status === "published") {
        await recordActivity(post.user, "POST_PUBLISHED", `Published post to ${post.platforms.map(canonicalPlatform).join(", ")}.`, post._id);
    } else if (post.status === "failed") {
        await recordActivity(post.user, "POST_FAILED", post.publishError!, post._id);
    }
}

export const initScheduler = () => {
    return cron.schedule("* * * * *", async () => {
        try {
            const posts = await Post.find({ $or: [
                { status: "scheduled", scheduledfor: { $lte: new Date() } },
                { status: "publishing" },
            ] });
            for (const post of posts) {
                if (post.destinations?.length) {
                    try { await publishDestinations(post); }
                    catch { console.error("Unable to process publishing destinations", post._id.toString()); }
                    continue;
                }
                // Recheck accepted jobs without sending a second publication request.
                if (post.status === "publishing") {
                    if (!post.providerPostId) {
                        post.status = "failed";
                        post.publishError = "Publication has no provider reference. Check your social accounts before scheduling another copy.";
                        await post.save();
                        continue;
                    }
                    try {
                        const response = await zernio.posts.getPost({ path: { postId: post.providerPostId }, signal: AbortSignal.timeout(45000), throwOnError: true });
                        await applyProviderStatus(post, response.data?.post);
                    } catch (error) {
                        if (error instanceof ZernioApiError && error.statusCode === 404) {
                            post.status = "failed";
                            post.publishError = "The provider no longer has this post. Check your social accounts before scheduling another copy.";
                            await post.save();
                            await recordActivity(post.user, "POST_FAILED", post.publishError, post._id);
                        }
                        // A transient status-check failure is not a confirmed publication failure.
                        console.error("Unable to check pending publication", post._id.toString());
                    }
                    continue;
                }
                try {
                    if (post.mediaUrl && !isManagedPostMediaUrl(post.mediaUrl, post.mediaType ?? "image")) {
                        post.status = "failed";
                        post.publishError = "Replace this attachment with media from your library before publishing.";
                        await post.save();
                        await recordActivity(post.user, "POST_FAILED", post.publishError, post._id);
                        continue;
                    }
                    const accounts = await connectedAccounts(post.user, post.platforms);
                    const platforms = [...new Set(post.platforms.map(canonicalPlatform))];
                    const available = new Set(accounts.map(account => canonicalPlatform(account.platform)));
                    if (!platforms.length || platforms.some(platform => !available.has(platform))) {
                        post.status = "failed";
                        post.publishError = "A selected account is disconnected. Reconnect it before scheduling another copy.";
                        await post.save();
                        await recordActivity(post.user, "POST_FAILED", post.publishError, post._id);
                        continue;
                    }
                    const payload: CreatePostData["body"] = {
                        content: post.content, publishNow: true,
                        ...(post.mediaUrl ? { mediaItems: [{ type: post.mediaType === "video" ? "video" : "image", url: post.mediaUrl }] } : {}),
                        platforms: accounts.map(account => ({ platform: canonicalPlatform(account.platform), accountId: account.zernioAccountId! })),
                    };
                    const response = await zernio.posts.createPost({
                        body: payload, signal: AbortSignal.timeout(60000),
                        headers: { "Idempotency-Key": `socialsync-post-${post._id}` },
                        throwOnError: true,
                    });
                    await applyProviderStatus(post, response.data && "post" in response.data ? response.data.post : undefined);
                } catch {
                    console.error("Unable to publish scheduled post", post._id.toString());
                    // Keep a confirmed provider ID for diagnosis; never automatically send another copy.
                    post.status = "failed";
                    post.publishError = "Publication could not be confirmed. Check your social accounts before scheduling another copy.";
                    await post.save();
                    await recordActivity(post.user, "POST_FAILED", post.publishError, post._id);
                }
            }
        } catch { console.error("Unable to process scheduled posts"); }
    }, { noOverlap: true });
};
