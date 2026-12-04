import { rateLimit } from "express-rate-limit";
import type { AuthRequest } from "./auth.middlewares.js";

function perUserLimit(limit: number, message: string) {
    return rateLimit({
        windowMs: 60_000,
        limit,
        keyGenerator: req => (req as AuthRequest).user!._id.toString(),
        standardHeaders: "draft-8",
        legacyHeaders: false,
        message: { message },
    });
}

export const limitAiRequests = perUserLimit(8, "Too many AI requests. Try again in a minute.");
export const limitPostWrites = perUserLimit(12, "Too many uploads or scheduling requests. Try again in a minute.");
export const limitSocialRequests = perUserLimit(30, "Too many social account or insights requests. Try again in a minute.");
