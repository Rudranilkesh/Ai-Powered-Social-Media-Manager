import mongoose from "mongoose";
import { getRequiredEnv } from "./env.js";

const connectDB = async () => {

    const uri = getRequiredEnv("MONGODB_URI");
    try {
        await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
        console.log('MongoDB connected successfully');
    } catch {
        throw new Error("MongoDB connection failed. Check MONGODB_URI and database access.");
    }
}

export default connectDB;
