import type { NextFunction, Request, Response } from "express";
import type { UserDocument } from "../models/User.js";
import { clerkService } from "../config/clerk.js";
import { AuthError, resolveUser } from "../services/authService.js";

export interface AuthRequest extends Request {
    user?: UserDocument;
    clerkUserId?: string;
}

async function verifySession(req: AuthRequest, res: Response): Promise<boolean> {
    const match = req.headers.authorization?.match(/^Bearer\s+(\S+)$/i);
    if (!match || match[1].length > 8192) {
        res.status(401).json({ message: "Sign in to continue." });
        return false;
    }
    try {
        const state = await clerkService.authenticate(match[1]);
        const auth = state.toAuth();
        if (!state.isAuthenticated && ["jwk-remote-failed-to-load", "jwk-remote-invalid", "jwk-failed-to-resolve", "jwk-local-missing", "unexpected-error"].includes(state.reason ?? "")) {
            res.status(503).json({ message: "Sign-in verification is unavailable. Please try again." });
            return false;
        }
        if (!state.isAuthenticated || !auth?.userId || !auth.sessionId || auth.sessionClaims?.sts === "pending") {
            res.status(401).json({ message: "Your session could not be verified. Please sign in again." });
            return false;
        }
        req.clerkUserId = auth.userId;
        return true;
    } catch {
        res.status(503).json({ message: "Sign-in verification is unavailable. Please try again." });
        return false;
    }
}

export const authenticateClerk = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    if (await verifySession(req, res)) next();
};

export const protect = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!await verifySession(req, res)) return;
    try {
        req.user = await resolveUser(req.clerkUserId!);
    } catch (error) {
        if (error instanceof AuthError) res.status(error.status).json({ code: error.code, message: error.message });
        else res.status(500).json({ message: "Unable to load your account. Please try again." });
        return;
    }
    next();
};
