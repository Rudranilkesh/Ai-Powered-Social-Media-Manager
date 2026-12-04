import { Response } from "express";
import { isObjectIdOrHexString } from "mongoose";
import type { AccountsListResponse, ProfilesListResponse } from "@zernio/node";
import zernio from "../config/Zernio.js";
import { User, UserDocument } from "../models/User.js";
import { Account } from "../models/Accounts.js";
import { recordActivity } from "../services/activityService.js";
import { AuthRequest } from "../middlewares/auth.middlewares.js";
import { canonicalPlatform } from "../services/connectedAccounts.js";
import type { StoredPlatform } from "../services/connectedAccounts.js";

const supportedPlatforms = ["twitter", "linkedin", "facebook", "instagram"] as const;

async function findOwnedZernioProfile(externalId: string) {
    const { data } = await zernio.profiles.listProfiles({ query: { externalId }, throwOnError: true });
    const profiles: ProfilesListResponse | undefined = data;
    return profiles?.profiles?.find(item => item.externalId === externalId);
}

function isProfileNotFound(error: unknown) {
    return error instanceof Error && "statusCode" in error && error.statusCode === 404;
}

function profileUnavailable(res: Response) {
    res.status(409).json({
        code: "ZERNIO_PROFILE_UNAVAILABLE",
        message: "Zernio cannot access this workspace's profile. Check that the backend API key belongs to the Zernio team with your connected accounts.",
    });
}

// Reuse only this user's profile. Never adopt another user's first profile.
const getOrCreateZernioProfile = async (user: UserDocument): Promise<string> => {
    if (user.zernioProfileId) return user.zernioProfileId;
    const externalId = user._id.toString();
    let profile = await findOwnedZernioProfile(externalId);
    if (!profile) {
        const created = await zernio.profiles.createProfile({
            body: { name: `${user.name || user.email}'s workspace`, externalId },
            headers: { "Idempotency-Key": `socialsync-profile-${externalId}` },
            throwOnError: true,
        });
        profile = created.data?.profile;
    }
    if (!profile?._id) throw new Error("Zernio returned no profile ID");
    await User.findByIdAndUpdate(user._id, { zernioProfileId: profile._id });
    return profile._id;
};

// GET /api/oauth/:platform/url
export const generateAuthUrl = async (req: AuthRequest, res: Response): Promise<void> => {
    if (!req.user) {
        res.status(401).json({ message: "Not authorized" });
        return;
    }
    const platform = supportedPlatforms.find((item) => item === req.params.platform);
    if (!platform) {
        res.status(400).json({ message: "Unsupported platform" });
        return;
    }
    const accountId = req.query?.accountId;
    if (accountId !== undefined && (typeof accountId !== "string" || !isObjectIdOrHexString(accountId))) {
        res.status(400).json({ message: "Choose a valid social account." });
        return;
    }
    try {
        let reconnectAccountId: string | undefined;
        if (typeof accountId === "string") {
            const account = await Account.findOne({ _id: accountId, user: req.user._id }).select("platform zernioAccountId").lean();
            if (!account?.zernioAccountId || canonicalPlatform(account.platform as StoredPlatform) !== platform || !req.user.zernioProfileId) {
                res.status(404).json({ message: "This social account could not be found in your workspace." });
                return;
            }
            reconnectAccountId = account.zernioAccountId;
        }
        const redirectUrl = new URL("/accounts", process.env.FRONTEND_URL || "http://localhost:5173");
        redirectUrl.searchParams.set("connection", "complete");
        redirectUrl.searchParams.set("connectPlatform", platform);
        if (!["http:", "https:"].includes(redirectUrl.protocol)) throw new Error("Invalid FRONTEND_URL");
        const profileId = await getOrCreateZernioProfile(req.user);
        const requestUrl = async (id: string) => {
            try {
                return await zernio.connect.getConnectUrl({
                    path: { platform },
                    query: {
                        profileId: id,
                        redirect_url: redirectUrl.toString(),
                        ...(reconnectAccountId ? { reconnectAccountId } : {}),
                        ...(platform === "instagram" ? { forceReauth: true } : {}),
                    },
                    throwOnError: true,
                });
            } catch (error) {
                if (isProfileNotFound(error)) return null;
                throw error;
            }
        };
        let result = await requestUrl(profileId);
        let recoveredId: string | undefined;
        if (!result && req.user.zernioProfileId && !reconnectAccountId) {
            const owned = await findOwnedZernioProfile(String(req.user._id)).catch(() => undefined);
            if (owned?._id && owned._id !== profileId) {
                result = await requestUrl(owned._id);
                recoveredId = owned._id;
            }
        }
        if (!result) { profileUnavailable(res); return; }
        if (!result.data?.authUrl) throw new Error("Zernio returned no authorization URL");
        if (new URL(result.data.authUrl).protocol !== "https:") throw new Error("Invalid authorization URL");
        if (recoveredId) {
            await User.updateOne({ _id: req.user._id, zernioProfileId: profileId }, { $set: { zernioProfileId: recoveredId } });
        }
        res.json({ url: result.data.authUrl });
    } catch {
        res.status(502).json({ message: "Unable to connect the social account. Please try again." });
    }
};

// GET /api/oauth/sync
export const syncAccounts = async (req: AuthRequest, res: Response): Promise<void> => {
    if (!req.user) {
        res.status(401).json({ message: "Not authorized" });
        return;
    }
    if (!req.user.zernioProfileId) {
        res.json([]);
        return;
    }
    try {
        const profileId = req.user.zernioProfileId;
        const syncedAccounts = [];
        const remoteAccounts: NonNullable<AccountsListResponse["accounts"]> = [];
        const seenCursors = new Set<string>();
        let cursor: string | undefined;
        do {
            const result = await zernio.accounts.listAccounts({
                query: { profileId, limit: 100, ...(cursor ? { cursor } : {}) },
                throwOnError: true,
            });
            const data: AccountsListResponse | undefined = result.data;
            if (!Array.isArray(data?.accounts)) throw new Error("Zernio returned invalid accounts");
            remoteAccounts.push(...data.accounts);
            const nextCursor = data.pagination && "nextCursor" in data.pagination ? data.pagination.nextCursor : undefined;
            if (nextCursor && seenCursors.has(nextCursor)) throw new Error("Zernio repeated a pagination cursor");
            cursor = nextCursor || undefined;
            if (cursor) seenCursors.add(cursor);
        } while (cursor);
        const seenIds: string[] = [];
            for (const remote of remoteAccounts) {
                const remoteProfileId = typeof remote.profileId === "string" ? remote.profileId : remote.profileId?._id;
                const platform = supportedPlatforms.find((item) => item === remote.platform);
                if (typeof remote._id !== "string" || !remote._id.trim() || !platform || remoteProfileId !== profileId) continue;
                const result = await Account.findOneAndUpdate(
                    { user: req.user._id, zernioAccountId: remote._id },
                    {
                        user: req.user._id,
                        platform,
                        handle: remote.username || remote.displayName || "Unknown",
                        zernioAccountId: remote._id,
                        status: remote.isActive === false || remote.needsReconnection ? "disconnected" : "connected",
                        avatarUrl: remote.profilePicture,
                    },
                    { upsert: true, returnDocument: "after", runValidators: true, includeResultMetadata: true },
                );
                const account = result.value;
                if (account) {
                    seenIds.push(remote._id);
                    if (!result.lastErrorObject?.updatedExisting && account.status === "connected") {
                        await recordActivity(req.user._id, "ACCOUNT_CONNECTED", `Connected the ${platform} account.`);
                    }
                    syncedAccounts.push({
                        _id: account._id, user: account.user, platform: account.platform,
                        handle: account.handle, zernioAccountId: account.zernioAccountId,
                        status: account.status, avatarUrl: account.avatarUrl,
                    });
                }
            }
        // Reconcile only after every provider page was fetched successfully.
        await Account.updateMany({ user: req.user._id, zernioAccountId: { $type: "string", $nin: seenIds } }, { $set: { status: "disconnected" } });
        res.json(syncedAccounts);
    } catch (error) {
        if (isProfileNotFound(error)) { profileUnavailable(res); return; }
        res.status(502).json({ message: "Unable to sync social accounts. Please try again." });
    }
};
