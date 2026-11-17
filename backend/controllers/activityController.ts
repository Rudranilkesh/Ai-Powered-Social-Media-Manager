import { Response } from "express";
import type { AuthRequest } from "../middlewares/auth.middlewares.js";
import { ActivityLog } from "../models/Activitylog.js";

// Get recent activity
// GET /api/activity
export const getActivity = async (req: AuthRequest, res: Response): Promise<void> => {
    if (!req.user) {
        res.status(401).json({ message: "Not authorized" });
        return;
    }
    try {
        const activity = await ActivityLog.find({ user: req.user._id })
            .sort({ createdAt: -1 })
            .limit(10)
            .populate("relatedPost", "content");
        res.json(activity);
    } catch {
        console.error("Unable to load activity");
        res.status(500).json({ message: "Unable to load activity. Please try again." });
    }
};

