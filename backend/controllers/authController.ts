import type { Request, Response } from "express";
import bcrypt from "bcrypt";
import { User } from "../models/User.js";
import type { AuthRequest } from "../middlewares/auth.middlewares.js";
import { AuthError, getVerifiedProfile, publicUser } from "../services/authService.js";

export const getCurrentUser = (req: AuthRequest, res: Response): void => {
    if (!req.user) { res.status(401).json({ message: "Sign in to continue." }); return; }
    res.json(publicUser(req.user));
};

// Prove ownership of a pre-Clerk account without issuing a legacy JWT.
export const linkAccount = async (req: AuthRequest, res: Response): Promise<void> => {
    if (!req.clerkUserId) { res.status(401).json({ message: "Sign in to continue." }); return; }
    const password = req.body?.password;
    if (typeof password !== "string" || !password || Buffer.byteLength(password, "utf8") > 72) {
        res.status(400).json({ message: "Enter your existing account password (at most 72 bytes)." });
        return;
    }
    try {
        const profile = await getVerifiedProfile(req.clerkUserId);
        const legacy = await User.findOne({ email: profile.email, clerkUserId: { $exists: false } }).select("+password");
        if (!legacy?.password || !await bcrypt.compare(password, legacy.password)) {
            res.status(401).json({ message: "Unable to link the account with those credentials." });
            return;
        }
        const user = await User.findOneAndUpdate({ _id: legacy._id, clerkUserId: { $exists: false }, password: legacy.password }, {
            $set: { clerkUserId: req.clerkUserId }, $unset: { password: 1 },
        }, { new: true, runValidators: true }).select("-password");
        if (!user) { res.status(409).json({ message: "The account changed. Reload and try again." }); return; }
        res.json(publicUser(user));
    } catch (error) {
        if (error instanceof AuthError) res.status(error.status).json({ code: error.code, message: error.message });
        else if (error && typeof error === "object" && "code" in error && error.code === 11000) {
            res.status(409).json({ message: "This Clerk account is already linked. Reload to continue." });
        } else res.status(500).json({ message: "Unable to link your account. Please try again." });
    }
};

const useClerk = (_req: Request, res: Response): void => {
    res.status(410).json({ message: "Use Clerk sign-in or sign-up in the SocialSync AI app." });
};
export const registerUser = useClerk;
export const loginUser = useClerk;
