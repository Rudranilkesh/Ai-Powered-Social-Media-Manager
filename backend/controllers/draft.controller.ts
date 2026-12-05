import type { Response } from "express";
import { isObjectIdOrHexString } from "mongoose";
import type { AuthRequest } from "../middlewares/auth.middlewares.js";
import { Generation } from "../models/Generations.js";
import { Account } from "../models/Accounts.js";
import { post as Post } from "../models/post.model.js";
import { findOwnedMedia, isManagedPostMediaUrl, mediaOption } from "../services/postMedia.js";
import { canonicalPlatform, contentLimits } from "../services/connectedAccounts.js";

import { recordActivity } from "../services/activityService.js";

function isDraftTarget(value: unknown): value is { accountId: string; contentOverride?: string } {
    if (!value || typeof value !== "object" || !("accountId" in value) ||
        typeof value.accountId !== "string" || !isObjectIdOrHexString(value.accountId)) return false;
    return !("contentOverride" in value) || value.contentOverride === undefined ||
        (typeof value.contentOverride === "string" && value.contentOverride.length <= 12000);
}

function parseDraftFields(content: unknown, mediaId: unknown, targets: unknown, scheduledFor: unknown) {
    const date = typeof scheduledFor === "string" ? new Date(scheduledFor) : undefined;
    if (typeof content !== "string" || content.length > 12000 ||
        (mediaId !== undefined && mediaId !== null && typeof mediaId !== "string") ||
        (targets !== undefined && (!Array.isArray(targets) || targets.length > 8 || !targets.every(isDraftTarget) ||
            new Set(targets.map(target => target.accountId.toLowerCase())).size !== targets.length)) ||
        (scheduledFor !== undefined && scheduledFor !== null && (!date || !Number.isFinite(date.getTime())))) return null;
    return { content, mediaId, date, clearDate: scheduledFor === null,
        targets: targets?.map(({ accountId, contentOverride }) => ({ accountId, contentOverride })),
    };
}

export function draftRevisionFilter(revision: number) {
    return revision === 0 ? { $or: [{ draftRevision: 0 }, { draftRevision: { $exists: false } }] } : { draftRevision: revision };
}

export async function createDraft(req: AuthRequest, res: Response): Promise<void> {
    if (!req.user) { res.status(401).json({ message: "Not authorized" }); return; }
    const { generationId, content, mediaId, targets, scheduledFor } = req.body ?? {};
    if (generationId !== undefined && (typeof generationId !== "string" || !isObjectIdOrHexString(generationId))) {
        res.status(400).json({ message: "Choose a valid generation." }); return;
    }
    const fields = parseDraftFields(content === undefined ? "" : content, mediaId, targets, scheduledFor);
    if (!fields) { res.status(400).json({ message: "Provide valid draft content, accounts and media." }); return; }
    try {
        const source = generationId ? await Generation.findOne({ _id: generationId, user: req.user._id }) : null;
        if (generationId && !source) { res.status(404).json({ message: "Generation not found." }); return; }
        const media = typeof fields.mediaId === "string" ? await findOwnedMedia(req.user._id, fields.mediaId)
            : fields.mediaId === undefined && source ? mediaOption("generation", source, "AI generation") : null;
        if (typeof fields.mediaId === "string" && !media) { res.status(404).json({ message: "Media not found in your library." }); return; }
        const draft = await Post.create({
            user: req.user._id, status: "draft", content: content === undefined && source ? source.content : fields.content,
            ...(fields.targets ? { draftTargets: fields.targets } : {}),
            ...(fields.date ? { scheduledfor: fields.date } : {}),
            ...(media ? { mediaId: media.id, mediaUrl: media.mediaUrl, mediaType: media.mediaType } : {}),
        });
        res.status(201).json(draft);
    } catch { res.status(500).json({ message: "Unable to create a draft." }); }
}

export async function updateDraft(req: AuthRequest, res: Response): Promise<void> {
    if (!req.user) { res.status(401).json({ message: "Not authorized" }); return; }
    const id = req.params.id;
    const { revision, content, mediaId, targets, scheduledFor } = req.body ?? {};
    if (typeof id !== "string" || !isObjectIdOrHexString(id)) {
        res.status(400).json({ message: "Invalid draft ID." }); return;
    }
    const fields = parseDraftFields(content, mediaId, targets, scheduledFor);
    if (!Number.isSafeInteger(revision) || revision < 0 || !fields) {
        res.status(400).json({ message: "Provide a valid draft revision, caption and media selection." }); return;
    }
    const owner = { _id: id, user: req.user._id };
    try {
        const media = typeof fields.mediaId === "string" ? await findOwnedMedia(req.user._id, fields.mediaId) : null;
        if (typeof fields.mediaId === "string" && !media) { res.status(404).json({ message: "Media not found in your library." }); return; }
        const draft = await Post.findOneAndUpdate(
            { ...owner, status: "draft", ...draftRevisionFilter(revision) },
            {
                $set: {
                    content: fields.content,
                    ...(fields.targets ? { draftTargets: fields.targets } : {}),
                    ...(fields.date ? { scheduledfor: fields.date } : {}),
                    ...(media ? { mediaId: media.id, mediaUrl: media.mediaUrl, mediaType: media.mediaType } : {}),
                },
                ...((fields.mediaId === null || fields.clearDate) ? { $unset: {
                    ...(fields.mediaId === null ? { mediaId: "", mediaUrl: "", mediaType: "" } : {}),
                    ...(fields.clearDate ? { scheduledfor: "" } : {}),
                } } : {}),
                $inc: { draftRevision: 1 },
            },
            { returnDocument: "after", runValidators: true },
        );
        if (draft) { res.json(draft); return; }
        if (!await Post.exists(owner)) { res.status(404).json({ message: "Draft not found." }); return; }
        res.status(409).json({ message: "This draft has changed. Reopen it before saving again." });
    } catch { res.status(500).json({ message: "Unable to save your draft." }); }
}



export async function scheduleDraft(req: AuthRequest, res: Response): Promise<void> {
    if (!req.user) { res.status(401).json({ message: "Not authorized" }); return; }
    const id = req.params.id;
    const { revision, scheduledFor } = req.body ?? {};
    const date = new Date(typeof scheduledFor === "string" ? scheduledFor : NaN);
    if (typeof id !== "string" || !isObjectIdOrHexString(id) || !Number.isSafeInteger(revision) ||
        revision < 0 || !Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
        res.status(400).json({ message: "Choose a valid draft and a future date and time." }); return;
    }
    const filter = { _id: id, user: req.user._id, status: "draft" as const, ...draftRevisionFilter(revision) };
    try {
        const draft = await Post.findOne(filter);
        if (!draft) {
            const exists = await Post.exists({ _id: id, user: req.user._id });
            res.status(exists ? 409 : 404).json({ message: exists ? "This draft has changed. Reopen it before scheduling." : "Draft not found." });
            return;
        }
        if (!draft.content.trim() || !draft.draftTargets.length) {
            res.status(400).json({ message: "Write a main caption and select at least one connected account." }); return;
        }
        if (draft.mediaUrl && !isManagedPostMediaUrl(draft.mediaUrl, draft.mediaType ?? "image")) {
            res.status(400).json({ message: "Replace this attachment with media from your library before scheduling." }); return;
        }
        const accounts = await Account.find({
            user: req.user._id, _id: { $in: draft.draftTargets.map(target => target.accountId) }, status: "connected",
            zernioAccountId: { $type: "string", $ne: "" },
        });
        const accountsById = new Map(accounts.map(account => [String(account._id), account]));
        const destinations = [];
        for (const target of draft.draftTargets) {
            const account = accountsById.get(String(target.accountId));
            if (!account?.zernioAccountId?.trim()) {
                res.status(400).json({ message: "Reconnect or remove every unavailable destination before scheduling." }); return;
            }
            const platform = canonicalPlatform(account.platform);
            const content = target.contentOverride?.trim() || draft.content.trim();
            if (content.length > contentLimits[platform]) {
                res.status(400).json({ message: `${account.handle} needs a caption of at most ${contentLimits[platform]} characters.` }); return;
            }
            if (platform === "instagram" && !draft.mediaUrl) {
                res.status(400).json({ message: "Instagram requires an image or video." }); return;
            }
            destinations.push({ accountId: account._id, zernioAccountId: account.zernioAccountId, handle: account.handle, platform, content });
        }
        const platforms = [...new Set(destinations.map(destination => destination.platform))];
        const post = await Post.findOneAndUpdate(filter, {
            $set: { status: "scheduled", scheduledfor: date, platforms, destinations },
            $inc: { draftRevision: 1 },
        }, { returnDocument: "after", runValidators: true });
        if (!post) { res.status(409).json({ message: "This draft changed before it could be scheduled." }); return; }
        await recordActivity(req.user._id, "POST_SCHEDULED", `Scheduled a post for ${platforms.join(", ")}.`, post._id);
        res.json(post);
    } catch { res.status(500).json({ message: "Unable to schedule this draft. Check your queue before trying again." }); }
}
