import { clerkService } from "../config/clerk.js";
import { User } from "../models/User.js";
import type { UserDocument } from "../models/User.js";

export class AuthError extends Error {
    constructor(public status: number, public code: string, message: string) { super(message); }
}

export const publicUser = (user: UserDocument) => ({
    _id: user._id.toString(), name: user.name, email: user.email,
});

export async function getVerifiedProfile(clerkUserId: string) {
    let profile;
    try { profile = await clerkService.getUser(clerkUserId); }
    catch { throw new AuthError(503, "AUTH_SERVICE_UNAVAILABLE", "Account verification is unavailable. Please try again."); }
    const email = profile.emailAddresses.find(address => address.id === profile.primaryEmailAddressId && address.verification?.status === "verified");
    if (!email) throw new AuthError(403, "EMAIL_VERIFICATION_REQUIRED", "Verify your primary email in Clerk before continuing.");
    return {
        clerkUserId,
        email: email.emailAddress.trim().toLowerCase(),
        name: [profile.firstName, profile.lastName].filter(Boolean).join(" ").trim() || profile.username || email.emailAddress.split("@")[0],
    };
}

export async function resolveUser(clerkUserId: string): Promise<UserDocument> {
    const existing = await User.findOne({ clerkUserId }).select("-password");
    if (existing) return existing;
    const profile = await getVerifiedProfile(clerkUserId);
    // An email match alone cannot grant access to an existing workspace.
    if (await User.exists({ email: profile.email })) {
        throw new AuthError(409, "ACCOUNT_LINK_REQUIRED", "An existing account needs to be linked before you can continue.");
    }
    try { return await User.create(profile); }
    catch (error) {
        if (error && typeof error === "object" && "code" in error && error.code === 11000) {
            const concurrent = await User.findOne({ clerkUserId }).select("-password");
            if (concurrent) return concurrent;
            throw new AuthError(409, "ACCOUNT_LINK_REQUIRED", "An existing account needs to be linked before you can continue.");
        }
        throw error;
    }
}
