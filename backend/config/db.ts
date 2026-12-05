import mongoose from "mongoose";
import { getRequiredEnv } from "./env.js";

const connectDB = async () => {
    const uri = getRequiredEnv("MONGODB_URI");
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    console.log("MongoDB connected successfully");
}

export default connectDB;
