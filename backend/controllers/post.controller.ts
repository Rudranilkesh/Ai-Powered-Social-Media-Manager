import { Response } from "express";
import { AuthRequest } from "../middlewares/auth.middlewares.js";
import type { Types } from "mongoose";
import { Generation } from "../models/Generations.js";
import { post as Post } from "../models/post.model.js";
import { uploadPostMedia } from "../services/postMedia.js";
import { canonicalPlatform, connectedAccounts, contentLimits } from "../services/connectedAccounts.js";
import type { StoredPlatform } from "../services/connectedAccounts.js";
import { recordActivity } from "../services/activityService.js";
import { CaptionUnavailableError, GENERATION_STREAM_TYPE, IMAGE_WARNING, generateCaptionText, generatePostImage, streamCaption } from "../services/postGeneration.js";

async function sendGenerationStream(res: Response, user: Types.ObjectId, prompt: string, tone: string, generateImage: boolean) {
    const disconnect = new AbortController();
    res.once("close", () => disconnect.abort());
    res.vary("Accept");
    res.set({
        "Content-Type": `${GENERATION_STREAM_TYPE}; charset=utf-8`,
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
    });
    res.flushHeaders();

    function send(event: { type: "delta"; text: string } | { type: "error"; message: string } |
        { type: "saved" | "complete"; generation: object }) {
        if (!res.destroyed) res.write(`${JSON.stringify(event)}\n`);
    }

    try {
        const content = await streamCaption(prompt, tone, disconnect.signal, text => send({ type: "delta", text }));
        if (disconnect.signal.aborted) return;
        const generation = await Generation.create({ user, prompt, tone, content, mediaUrl: "" });
        const saved = generation.toObject();
        send({ type: "saved", generation: saved });
        const activity = recordActivity(user, "POST_GENERATED", "Generated and saved a new post.");

        let result = saved;
        let imageWarning = "";
        if (generateImage && !disconnect.signal.aborted) {
            const imageBrief = `Create a visual for a social media post. Illustrate this topic without overlay text: ${Array.from(prompt).slice(0, 600).join("")}`;
            const mediaUrl = await generatePostImage(imageBrief);
            if (mediaUrl) {
                try {
                    generation.mediaUrl = mediaUrl;
                    generation.mediaType = "image";
                    await generation.save();
                    result = generation.toObject();
                } catch { imageWarning = IMAGE_WARNING; }
            } else imageWarning = IMAGE_WARNING;
        }
        await activity;
        send({ type: "complete", generation: { ...result, ...(imageWarning ? { imageWarning } : {}) } });
    } catch (error) {
        if (!disconnect.signal.aborted) {
            console.error(error instanceof CaptionUnavailableError ? "Gemini unavailable during caption generation" : "Streaming post generation failed");
            send({ type: "error", message: error instanceof CaptionUnavailableError ? error.message : "Unable to finish generating your caption. Please try again." });
        }
    } finally {
        if (!res.destroyed) res.end();
    }
}

//generate post
//post /api/posts/generate
export const generatePost = async (req: AuthRequest, res: Response): Promise<void> => {
    if (!req.user) {
        res.status(401).json({ message: "Not authorized" });
        return;
    }
    const { prompt, tone = "Professional", generateImage = false } = req.body || {};
    if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 2000 ||
        typeof tone !== "string" || !tone.trim() || tone.length > 50 || typeof generateImage !== "boolean") {
        res.status(400).json({ message: "Provide a prompt of 1–2000 characters, a valid tone, and a boolean generateImage value" });
        return;
    }
    if (req.headers?.accept === GENERATION_STREAM_TYPE) {
        await sendGenerationStream(res, req.user._id, prompt.trim(), tone.trim(), generateImage);
        return;
    }
    try {
        // Gemini handles text only. Pollinations handles the optional image below.
        const rawText = await generateCaptionText(`Generate a social media post based on this prompt: "${prompt.trim()}".
            Tone: ${tone.trim()}.
            Include relevant hashtags.
            Format the response as JSON with "content" and "imagePrompt" fields.
            The "imagePrompt" should be a highly descriptive prompt for an image generator that complements the post.`);
        let content = rawText;
        let imagePrompt = prompt.trim();
        try {
            const jsonMatch = rawText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                const data = JSON.parse(jsonMatch[0]);
                content = typeof data?.content === "string" ? data.content.trim() : "";
                if (typeof data?.imagePrompt === "string" && data.imagePrompt.trim()) imagePrompt = data.imagePrompt.trim();
            }
        } catch {
            content = rawText;
        }
        if (!content) {
            res.status(502).json({ message: "No text was generated. Please try again." });
            return;
        }

        const mediaUrl = generateImage ? await generatePostImage(imagePrompt) : "";
        const imageWarning = generateImage && !mediaUrl ? IMAGE_WARNING : "";
        // Save the generation with the permanent Cloudinary URL, when available.
        const generation = await Generation.create({
            user: req.user._id,
            prompt: prompt.trim(),
            content,
            tone: tone.trim(),
            mediaUrl,
            mediaType: mediaUrl ? "image" : undefined,
        });
        await recordActivity(req.user._id, "POST_GENERATED", "Generated and saved a new post.");
        res.status(201).json({ ...generation.toObject(), ...(imageWarning ? { imageWarning } : {}) });
    } catch (error) {
        if (error instanceof CaptionUnavailableError) {
            res.status(503).json({ message: error.message });
            return;
        }
        console.error("Post generation failed");
        res.status(500).json({ message: "Unable to generate post. Please try again." });
    }
}

//get generations
//Get /api/posts/generations
export const getGenerations = async (req: AuthRequest, res: Response): Promise<void> => {
    if (!req.user) {
        res.status(401).json({ message: "Not authorized" });
        return;
    }
    try {
       const generations = await Generation.find({user: req.user._id}).sort({createdAt: -1})
       res.json(generations)
    } catch {
        console.error("Unable to load generations");
        res.status(500).json({ message: "Unable to load generations. Please try again." });
    }
}



//Get posts
// Get /api/posts
export const getPosts = async (req: AuthRequest, res: Response): Promise<void> => {
    if (!req.user) {
        res.status(401).json({ message: "Not authorized" });
        return;
    }
    try{
        const posts = await Post.find({user: req.user._id})
        res.json(posts)
    } catch {
        console.error("Unable to load posts");
        res.status(500).json({ message: "Unable to load posts. Please try again." });
    }
}

//Schedule POST
//POST /api/posts
export const schedulePost = async (req: AuthRequest, res: Response): Promise<void> => {
    if (!req.user) {
        res.status(401).json({ message: "Not authorized" });
        return;
    }
    const { content, platforms, scheduledFor, status = "scheduled" } = req.body || {};
    // Multipart form fields arrive as strings.
    let parsedPlatforms = platforms;
    if (typeof platforms === "string") {
        try {
            parsedPlatforms = JSON.parse(platforms);
        } catch {
            parsedPlatforms = platforms.split(",").map((platform) => platform.trim());
        }
    }
    const scheduledDate = new Date(typeof scheduledFor === "string" ? scheduledFor : NaN);
    const allowedPlatforms = ["twitter", "linkedin", "facebook", "instagram", "facebook_page", "linkedin_page", "instagram_business"];
    if (typeof content !== "string" || !content.trim() ||
        !Array.isArray(parsedPlatforms) || !parsedPlatforms.length ||
        !parsedPlatforms.every((platform) => typeof platform === "string" && allowedPlatforms.includes(platform)) ||
        Number.isNaN(scheduledDate.getTime()) || scheduledDate.getTime() <= Date.now() ||
        !["draft", "scheduled"].includes(status)) {
        res.status(400).json({ message: "Provide content, valid platforms, a future scheduledFor date, and a draft or scheduled status" });
        return;
    }
    const caption = content.trim();
    const selectedPlatforms = [...new Set((parsedPlatforms as StoredPlatform[]).map(canonicalPlatform))];
    if (selectedPlatforms.includes("twitter") && caption.length > contentLimits.twitter) {
        res.status(400).json({ message: "Twitter posts must be 280 characters or fewer" });
        return;
    }

    const captionLimit = Math.min(...selectedPlatforms.map(platform => contentLimits[platform]));
    if (caption.length > captionLimit) {
        res.status(400).json({ message: `Keep this post within ${captionLimit} characters for the selected platforms.` });
        return;
    }

    try {
        let mediaUrl: string | undefined = req.body.mediaUrl;
        let mediaType: "image" | "video" | undefined = req.body.mediaType;
        if (!req.file) {
            if ((mediaUrl !== undefined && typeof mediaUrl !== "string") ||
                (mediaType !== undefined && !["image", "video"].includes(mediaType)) ||
                Boolean(mediaUrl) !== Boolean(mediaType)) {
                res.status(400).json({ message: "Provide a valid media URL and image or video media type" });
                return;
            }
            if (mediaUrl) {
                try {
                    const url = new URL(mediaUrl);
                    if (url.protocol !== "https:" || url.username || url.password) throw new Error("Invalid media URL");
                } catch {
                    res.status(400).json({ message: "Media URL must be a valid HTTPS URL" });
                    return;
                }
            }
        }

        const accounts = await connectedAccounts(req.user._id, selectedPlatforms);
        const available = new Set(accounts.map(account => canonicalPlatform(account.platform)));
        if (!selectedPlatforms.every(platform => available.has(platform))) {
            res.status(400).json({ message: "Connect an active social account for every selected platform before scheduling." });
            return;
        }
        if (selectedPlatforms.includes("instagram") && !req.file && !mediaUrl) {
            res.status(400).json({ message: "Instagram posts require an image or video." });
            return;
        }

        if (req.file) {
            ({ mediaUrl, mediaType } = await uploadPostMedia(req.file.buffer));
        }

        const post = await Post.create({
            user: req.user._id,
            content: caption,
            platforms: selectedPlatforms,
            destinations: accounts.map(account => ({
                accountId: account._id, zernioAccountId: account.zernioAccountId, handle: account.handle,
                platform: canonicalPlatform(account.platform), content: caption,
            })),
            scheduledfor: scheduledDate,
            mediaUrl,
            mediaType,
            status,
        });
        await recordActivity(req.user._id, "POST_SCHEDULED", `Scheduled a post for ${selectedPlatforms.join(", ")}.`, post._id);
        res.status(201).json(post);
    } catch {
        console.error("Post scheduling failed");
        res.status(500).json({ message: "Unable to schedule post. Please try again." });
    }
}
