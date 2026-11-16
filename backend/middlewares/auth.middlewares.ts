import { User, UserDocument } from "../models/User.js";
import { NextFunction,Request,Response } from "express";
import jwt from "jsonwebtoken"
import mongoose from "mongoose";
import { getRequiredEnv } from "../config/env.js";


export interface AuthRequest extends Request{
    user?: UserDocument;
}

export const protect = async (req: AuthRequest, res: Response, next: NextFunction) => {
    const match = req.headers.authorization?.match(/^Bearer\s+(\S+)$/i);
    if (!match) {
        res.status(401).json({ message: "Not authorized, no token" });
        return;
    }
    let userId: string;
    try {
        const decoded = jwt.verify(match[1], getRequiredEnv("JWT_SECRET"), { algorithms: ["HS256"] });
        if (typeof decoded === "string" || typeof decoded.id !== "string" || !mongoose.isObjectIdOrHexString(decoded.id)) {
            res.status(401).json({ message: "Not authorized, token failed" });
            return;
        }
        userId = decoded.id;
    } catch {
        res.status(401).json({ message: "Not authorized, token failed" });
        return;
    }
    try {
        const user = await User.findById(userId).select("-password");
        if (!user) {
            res.status(401).json({ message: "Not authorized, user not found" });
            return;
        }
        req.user = user;
    } catch {
        res.status(500).json({ message: "Server Error" });
        return;
    }
    next();
}
