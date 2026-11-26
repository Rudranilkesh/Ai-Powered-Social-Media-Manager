import mongoose from "mongoose";

const mediaAssetSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true },
    mediaUrl: { type: String, required: true },
    mediaType: { type: String, enum: ["image", "video"], required: true },
}, { timestamps: true });

mediaAssetSchema.index({ user: 1, createdAt: -1 });
export const MediaAsset = mongoose.model("MediaAsset", mediaAssetSchema);
