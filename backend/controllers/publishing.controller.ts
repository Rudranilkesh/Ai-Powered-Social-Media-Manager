import type { Response } from "express";
import mongoose from "mongoose";
import type { AuthRequest } from "../middlewares/auth.middlewares.js";
import { post as Post } from "../models/post.model.js";

export async function reschedulePost(req: AuthRequest, res: Response) {
    if (!req.user) { res.status(401).json({ message: "Not authorized" }); return; }
    const { id } = req.params;
    const { scheduledFor, previousScheduledFor } = req.body ?? {};
    const now = new Date();
    const date = new Date(typeof scheduledFor === "string" ? scheduledFor : "");
    const previous = new Date(typeof previousScheduledFor === "string" ? previousScheduledFor : "");
    if (!mongoose.isObjectIdOrHexString(id) || !Number.isFinite(previous.getTime()) || !(date > now)) {
        res.status(400).json({ message: "Choose a valid date and time in the future." }); return;
    }
    try {
        const post = await Post.findOneAndUpdate({ _id: id, user: req.user._id, status: "scheduled",
            scheduledfor: { $eq: previous, $gt: now }, "destinations.0": { $exists: true },
        }, { $set: { scheduledfor: date } }, { returnDocument: "after" });
        if (!post) { res.status(409).json({ message: "This post changed or is no longer eligible for rescheduling. Refresh the calendar and check its status." }); return; }
        res.json(post);
    } catch {
        res.status(500).json({ message: "Unable to confirm rescheduling. Refresh the calendar and check its time." });
    }
}

export async function retryDestination(req: AuthRequest, res: Response) {
    if (!req.user) { res.status(401).json({ message: "Not authorized" }); return; }
    const { id, destinationId } = req.params;
    if (!mongoose.isObjectIdOrHexString(id) || !mongoose.isObjectIdOrHexString(destinationId)) {
        res.status(400).json({ message: "Choose a valid publishing destination." }); return;
    }
    try {
        const post = await Post.findOneAndUpdate({ _id: id, user: req.user._id, status: { $in: ["publishing", "failed"] },
            destinations: { $elemMatch: { _id: destinationId, status: "failed" } },
        }, { $set: { status: "publishing", "destinations.$.status": "queued" },
            $unset: { publishError: 1, "destinations.$.error": 1, "destinations.$.startedAt": 1 },
        }, { returnDocument: "after" });
        if (!post) { res.status(409).json({ message: "This destination is no longer eligible for retry. Refresh the queue and check its status." }); return; }
        res.json(post);
    } catch {
        res.status(500).json({ message: "Unable to confirm the retry. Refresh the queue and check the destination." });
    }
}
