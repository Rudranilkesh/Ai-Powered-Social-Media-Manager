import type { Response } from "express";
import type { AuthRequest } from "../middlewares/auth.middlewares.js";
import { MediaAsset } from "../models/MediaAsset.js";
import { listOwnedMedia, mediaOption, uploadPostMedia } from "../services/postMedia.js";

export async function getMedia(req: AuthRequest, res: Response): Promise<void> {
    if (!req.user) { res.status(401).json({ message: "Not authorized" }); return; }
    try { res.json(await listOwnedMedia(req.user._id)); }
    catch { res.status(500).json({ message: "Unable to load your media library." }); }
}

export async function uploadMedia(req: AuthRequest, res: Response): Promise<void> {
    if (!req.user) { res.status(401).json({ message: "Not authorized" }); return; }
    if (!req.file?.buffer.length) { res.status(400).json({ message: "Choose an image or video to upload." }); return; }
    try {
        const media = await uploadPostMedia(req.file.buffer);
        const name = req.file.originalname.split(/[\\/]/).pop()?.slice(0, 160) || "Upload";
        const asset = await MediaAsset.create({ user: req.user._id, name, ...media });
        res.status(201).json(mediaOption("asset", asset, asset.name));
    } catch {
        res.status(502).json({ message: "Unable to save your upload. Please try again." });
    }
}
