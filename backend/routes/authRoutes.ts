import {Router} from "express";
import { registerUser, loginUser, getCurrentUser, linkAccount } from "../controllers/authController.js";
import { authenticateClerk, protect } from "../middlewares/auth.middlewares.js";
import type { AuthRequest } from "../middlewares/auth.middlewares.js";
import { rateLimit } from "express-rate-limit";

const authRouter = Router();


authRouter.post("/register", registerUser);
authRouter.post("/login", loginUser);
authRouter.get("/me", protect, getCurrentUser);
authRouter.post("/link", authenticateClerk, rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: req => (req as AuthRequest).clerkUserId!,
    message: { message: "Too many linking attempts. Please try again in 15 minutes." },
}), linkAccount);

export default authRouter;
