import type { Types } from "mongoose";
import { ActivityLog } from "../models/Activitylog.js";

type Action = "POST_PUBLISHED" | "POST_SCHEDULED" | "POST_GENERATED" | "ACCOUNT_CONNECTED" | "ACCOUNT_DISCONNECTED" | "POST_FAILED";
export async function recordActivity(user: Types.ObjectId, actionType: Action, description: string, relatedPost?: Types.ObjectId) {
    try { await ActivityLog.create({ user, actionType, description, ...(relatedPost ? { relatedPost } : {}) }); }
    catch { console.error("Unable to record workspace activity"); }
}
