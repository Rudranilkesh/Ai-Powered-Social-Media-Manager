import type { Response } from "express";
import type { AuthRequest } from "../middlewares/auth.middlewares.js";
import { post as Post } from "../models/post.model.js";
import { Account } from "../models/Accounts.js";
import { Generation } from "../models/Generations.js";
import { ActivityLog } from "../models/Activitylog.js";

export const getDashboard = async (req: AuthRequest, res: Response): Promise<void> => {
    if (!req.user) { res.status(401).json({ message: "Not authorized" }); return; }
    try {
        const owner = { user: req.user._id };
        const [scheduled, published, failed, drafts, connectedAccounts, generations, activities] = await Promise.all([
            Post.countDocuments({ ...owner, status: { $in: ["scheduled", "publishing"] } }),
            Post.countDocuments({ ...owner, $or: [{ status: "published" }, { "destinations.status": "published" }] }),
            Post.countDocuments({ ...owner, status: "failed" }),
            Post.countDocuments({ ...owner, status: "draft" }),
            Account.countDocuments({ ...owner, status: "connected", zernioAccountId: { $type: "string", $ne: "" } }),
            Generation.countDocuments(owner),
            ActivityLog.find(owner).sort({ createdAt: -1 }).limit(10).populate("relatedPost", "content"),
        ]);
        const hasScheduled = scheduled + published + failed > 0;
        res.json({ stats: { scheduled, published, failed, connectedAccounts, generations }, activities,
            firstPost: { connected: connectedAccounts > 0, drafted: drafts > 0 || hasScheduled, scheduled: hasScheduled },
        });
    } catch {
        res.status(500).json({ message: "Unable to load your dashboard. Please try again." });
    }
};
