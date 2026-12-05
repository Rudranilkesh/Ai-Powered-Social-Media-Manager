import type { Types } from "mongoose";
import type { UploadApiResponse } from "cloudinary";
import { cloudinary } from "../config/cloudinary.js";
import { Generation } from "../models/Generations.js";
import { MediaAsset } from "../models/MediaAsset.js";
import { post as Post } from "../models/post.model.js";

type Source = { _id: Types.ObjectId; mediaUrl?: string | null; mediaType?: string | null; createdAt?: Date };
export type MediaOption = { id: string; name: string; mediaUrl: string; mediaType: "image" | "video"; createdAt?: Date };

export function isSecureMediaUrl(value: string): boolean {
    try {
        const url = new URL(value);
        return url.protocol === "https:" && !url.username && !url.password;
    } catch { return false; }
}

export function isManagedPostMediaUrl(value: string, mediaType: "image" | "video"): boolean {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    if (!cloudName || !isSecureMediaUrl(value)) return false;
    const url = new URL(value);
    return url.origin === "https://res.cloudinary.com" && !url.search && !url.hash &&
        url.pathname.startsWith(`/${cloudName}/${mediaType}/upload/`) &&
        !/%(?:2f|5c|2e|25)/i.test(url.pathname);
}

export function mediaOption(prefix: string, source: Source, name: string): MediaOption | null {
    const mediaType = source.mediaType?.toLowerCase();
    if (mediaType !== "image" && mediaType !== "video") return null;
    if (!source.mediaUrl || !isManagedPostMediaUrl(source.mediaUrl, mediaType)) return null;
    return { id: `${prefix}:${source._id}`, name, mediaUrl: source.mediaUrl, mediaType, createdAt: source.createdAt };
}

export async function listOwnedMedia(user: Types.ObjectId): Promise<MediaOption[]> {
    const savedMedia = { user, mediaUrl: { $type: "string" as const, $ne: "" } };
    const [uploads, generations, posts] = await Promise.all([
        MediaAsset.find({ user }).sort({ createdAt: -1 }).limit(50).lean(),
        Generation.find(savedMedia).sort({ createdAt: -1 }).limit(50).lean(),
        Post.find({ ...savedMedia, status: { $ne: "draft" } }).sort({ createdAt: -1 }).limit(50).lean(),
    ]);
    const options = [
        ...uploads.map(item => mediaOption("asset", item, item.name)),
        ...generations.map(item => mediaOption("generation", item, "AI generation")),
        ...posts.map(item => mediaOption("post", item, "Post attachment")),
    ].filter((item): item is MediaOption => item !== null);
    const unique = new Map<string, MediaOption>();
    for (const option of options) {
        if (!unique.has(option.mediaUrl)) unique.set(option.mediaUrl, option);
    }
    return [...unique.values()].sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0)).slice(0, 100);
}

export async function findOwnedMedia(user: Types.ObjectId, reference: string): Promise<MediaOption | null> {
    const match = /^(asset|generation|post):([a-fA-F0-9]{24})$/.exec(reference);
    if (!match) return null;
    const filter = { _id: match[2], user };
    if (match[1] === "asset") {
        const source = await MediaAsset.findOne(filter);
        return source ? mediaOption("asset", source, source.name) : null;
    }
    if (match[1] === "generation") {
        const source = await Generation.findOne(filter);
        return source ? mediaOption("generation", source, "AI generation") : null;
    }
    const source = await Post.findOne({ ...filter, status: { $ne: "draft" } });
    return source ? mediaOption("post", source, "Post attachment") : null;
}

export async function ownsPostMediaUrl(user: Types.ObjectId, mediaUrl: string, mediaType: "image" | "video"): Promise<boolean> {
    if (!isManagedPostMediaUrl(mediaUrl, mediaType)) return false;
    if (mediaType === "image" && await Generation.exists({ user, mediaUrl, mediaType })) return true;
    return Boolean(await MediaAsset.exists({ user, mediaUrl, mediaType }));
}

export async function uploadPostMedia(buffer: Buffer): Promise<Pick<MediaOption, "mediaUrl" | "mediaType">> {
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream({
            resource_type: "auto",
            folder: "SocialSyncAI",
            allowed_formats: ["jpg", "jpeg", "png", "webp", "gif", "avif", "heic", "heif", "mp4", "mov", "webm", "m4v", "avi", "mkv", "mpeg"],
            timeout: 60_000,
        }, (error, uploaded) => {
            if (error) reject(error);
            else if (!uploaded?.secure_url || (uploaded.resource_type !== "image" && uploaded.resource_type !== "video") ||
                !isManagedPostMediaUrl(uploaded.secure_url, uploaded.resource_type)) {
                reject(new Error("Cloudinary returned no valid image or video URL"));
            } else resolve(uploaded);
        });
        stream.on("error", reject);
        stream.end(buffer);
    });
    return { mediaUrl: result.secure_url, mediaType: result.resource_type === "video" ? "video" : "image" };
}
