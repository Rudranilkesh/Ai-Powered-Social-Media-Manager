import { Request, Response } from "express";
import { User } from "../models/User.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { getRequiredEnv } from "../config/env.js";

const generateToken = (id: string): string => {
    return jwt.sign({id}, getRequiredEnv("JWT_SECRET"), {expiresIn: "30d", algorithm: "HS256"});
}

const validEmail = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const validPassword = (password: unknown): password is string =>
    typeof password === "string" && password.length > 0 && Buffer.byteLength(password, "utf8") <= 72;

//register user
//POST /api/auth/register
export const registerUser = async (req: Request, res: Response): Promise<void> => {
    try {
        const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
        const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
        const password = req.body?.password;
        if (!name || !validEmail(email) || !validPassword(password) || password.length < 8) {
            res.status(400).json({message: "Provide a name, a valid email, and a password of at least 8 characters and at most 72 bytes"});
            return;
        }
        getRequiredEnv("JWT_SECRET");
        const userExists = await User.findOne({email});
        if(userExists){
            res.status(400).json({message: "User already exists"});
            return;
        }
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const user = await User.create({name,email,password: hashedPassword});

        if(user){
            res.status(201).json({_id: user._id, name: user.name, email: user.email, token: generateToken(user._id.toString())});
        } else {
            res.status(400).json({message: "Invalid user data"});
        }
    } catch (error: unknown) {
        if (error && typeof error === "object" && "code" in error && error.code === 11000) {
            res.status(400).json({message: "User already exists"});
            return;
        }
        res.status(500).json({message: "Server Error"});
    }
}

//Login user
//POST /api/auth/login
export const loginUser = async (req: Request, res: Response): Promise<void> => {
    try {
        const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
        const password = req.body?.password;
        if (!validEmail(email) || !validPassword(password)) {
            res.status(400).json({message: "Provide a valid email and password"});
            return;
        }
        const user = await User.findOne({email});
        if(!user){
            res.status(401).json({message: "Invalid credentials"});
            return;
        }
        const isMatch = await bcrypt.compare(password, user.password);
        if(!isMatch){
            res.status(401).json({message: "Invalid credentials"});
            return;
        }
        res.status(200).json({_id: user._id, name: user.name, email: user.email, token: generateToken(user._id.toString())});
    } catch {
        res.status(500).json({message: "Server Error"});
    }
}
