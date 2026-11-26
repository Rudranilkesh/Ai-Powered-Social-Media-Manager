import type { Types } from "mongoose";
import { Account } from "../models/Accounts.js";

const aliases = { facebook_page: "facebook", linkedin_page: "linkedin", instagram_business: "instagram" } as const;
export type Platform = "facebook" | "linkedin" | "instagram" | "twitter";
export const contentLimits: Record<Platform, number> = { twitter: 280, instagram: 2200, linkedin: 3000, facebook: 3000 };

export type StoredPlatform = Platform | keyof typeof aliases;
export function canonicalPlatform(platform: StoredPlatform): Platform {
    if (platform === "facebook_page") return "facebook";
    if (platform === "linkedin_page") return "linkedin";
    if (platform === "instagram_business") return "instagram";
    return platform;
}

export async function connectedAccounts(user: Types.ObjectId, platforms: StoredPlatform[]) {
    const selected = new Set(platforms.map(canonicalPlatform));
    const aliasIds = (Object.keys(aliases) as (keyof typeof aliases)[]).filter(alias => selected.has(aliases[alias]));
    const platformIds: StoredPlatform[] = [...selected, ...aliasIds];
    return Account.find({ user, platform: { $in: platformIds }, status: "connected", zernioAccountId: { $type: "string", $ne: "" } });
}
