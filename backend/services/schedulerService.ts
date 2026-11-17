import cron from "node-cron";
import type { CreatePostData } from "@zernio/node";
import { post as Post } from "../models/post.model.js";
import { Account } from "../models/Accounts.js";
import { ActivityLog } from "../models/Activitylog.js";
import zernio from "../config/Zernio.js";

export const initScheduler = () =>{
    cron.schedule("* * * * *", async ()=>{
        try {
            const now = new Date();
            const postsToPublish = await Post.find({status: "scheduled", scheduledfor: {$lte: now}});

            for (const post of postsToPublish) {
                try {
                    const accounts = await Account.find({
                        user: post.user,
                        platform: {$in: post.platforms},
                        status: "connected",
                        zernioAccountId: {$exists: true}
                    })

                    if(accounts.length === 0){
                        console.log(`No connected Zernio accounts found for post ${post._id}`);
                        continue;
                    }
                    const zernioPlatforms = accounts.map((acc)=>({
                        platform: acc.platform,
                        accountId: acc.zernioAccountId!
                    }))

                    const payload: CreatePostData["body"] = {
                        content: post.content,
                        publishNow: true,
                        ...(post.mediaUrl ? {mediaItems: [{type: post.mediaType === "video" ? "video" : "image",
                        url: post.mediaUrl}]} : {}),
                        platforms: zernioPlatforms,
                    }
                    const response = await zernio.posts.createPost({
                        body: payload,
                        // Keep retries of the same stored post tied to one provider request.
                        headers: { "Idempotency-Key": `socialsync-post-${post._id}` },
                        throwOnError: true,
                    });
                    const data = response.data;
                    const publishedPost = data && "post" in data ? data.post : undefined;
                    if (publishedPost?.status !== "published") {
                        throw new Error("Zernio did not confirm complete publication");
                    }

                    post.status = "published";
                    await post.save();

                    try {
                        await ActivityLog.create({
                            user: post.user,
                            actionType: "POST_PUBLISHED",
                            description: `Published post to ${accounts.map((account) => account.platform).join(", ")}`,
                            relatedPost: post._id,
                        });
                    } catch {
                        // A logging failure must not undo a confirmed publication.
                        console.error("Unable to record published-post activity", post._id.toString());
                    }
                } catch {
                    console.error("Unable to publish scheduled post", post._id.toString());
                    post.status = "failed";
                    await post.save();
                }
            }
            if(postsToPublish.length > 0){
                console.log(`Evaluated ${postsToPublish.length} posts at ${now.toISOString()}`);
            }
        } catch {
            console.error("Unable to process scheduled posts");
        }
    }, { noOverlap: true });
}
