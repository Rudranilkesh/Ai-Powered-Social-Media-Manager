import { GoogleGenAI } from "@google/genai";
import { Response } from "express";
import { AuthRequest } from "../middlewares/auth.middlewares.js";
import { getRequiredEnv } from "../config/env.js";
import { Generation } from "../models/Generations.js";
import { post as Post } from "../models/post.model.js";
import { generatePollinationsImage } from "../services/pollinations.service.js";
import { cloudinary } from "../config/cloudinary.js";
import type { UploadApiResponse } from "cloudinary";
import { canonicalPlatform, connectedAccounts } from "../services/connectedAccounts.js";
import type { StoredPlatform } from "../services/connectedAccounts.js";
import { recordActivity } from "../services/activityService.js";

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
    try {
        const ai = new GoogleGenAI({ apiKey: getRequiredEnv("GEMINI_API_KEY"), httpOptions: { timeout: 45000 } });
        // Gemini handles text only. Pollinations handles the optional image below.
        const textResponse = await ai.interactions.create({
            model: "gemini-4-hydrogen",
            stream: false,
            input: `Generate a social media post based on this prompt: "${prompt.trim()}".
            Tone: ${tone.trim()}.
            Include relevant hashtags.
            Format the response as JSON with "content" and "imagePrompt" fields.
            The "imagePrompt" should be a highly descriptive prompt for an image generator that complements the post.`,
        });
        const rawText = textResponse.output_text?.trim() || "";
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

        let mediaUrl = "";
        let imageWarning = "";
        if (generateImage) {
            try {
                const imageData = await generatePollinationsImage(imagePrompt);
                // Persist the image bytes directly: https://cloudinary.com/documentation/node_image_and_video_upload
                const uploadResult = await cloudinary.uploader.upload(imageData, {
                    folder: "ai-generations", timeout: 60000,
                });
                if (!uploadResult.secure_url) throw new Error("Cloudinary returned no secure image URL");
                mediaUrl = uploadResult.secure_url;
            } catch {
                console.warn("Image generation or Cloudinary upload failed");
                imageWarning = "The image could not be generated or saved. Your text post was saved.";
            }
        }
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
    } catch {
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
    if (parsedPlatforms.includes("twitter") && content.trim().length > 280) {
        res.status(400).json({ message: "Twitter posts must be 280 characters or fewer" });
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

        const selectedPlatforms = [...new Set((parsedPlatforms as StoredPlatform[]).map(canonicalPlatform))];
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
            const buffer = req.file.buffer;
            // https://cloudinary.com/documentation/node_image_and_video_upload#the_upload_stream_method
            const result = await new Promise<UploadApiResponse>((resolve, reject) => {
                const stream = cloudinary.uploader.upload_stream({ resource_type: "auto", folder: "SocialSyncAI" }, (error, result) => {
                    if (error) {
                        reject(error);
                    } else if (!result?.secure_url || !["image", "video"].includes(result.resource_type)) {
                        reject(new Error("Cloudinary returned no valid image or video URL"));
                    } else {
                        resolve(result);
                    }
                });
                stream.on("error", reject);
                stream.end(buffer);
            });
            mediaUrl = result.secure_url;
            mediaType = result.resource_type === "video" ? "video" : "image";
        }

        const post = await Post.create({
            user: req.user._id,
            content: content.trim(),
            platforms: selectedPlatforms,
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
