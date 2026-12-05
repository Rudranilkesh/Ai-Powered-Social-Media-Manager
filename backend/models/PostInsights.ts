import mongoose from "mongoose";

const rowSchema = new mongoose.Schema({
    id: { type: String, required: true },
    platform: { type: String, required: true },
    handle: String,
    url: String,
    status: { type: String, required: true },
    metrics: { type: Map, of: Number },
    updatedAt: String,
}, { _id: false });

const schema = new mongoose.Schema({
    _id: { type: mongoose.Schema.Types.ObjectId, ref: "Post" },
    user: { type: mongoose.Schema.Types.ObjectId, required: true },
    source: { type: String, required: true },
    rows: { type: [rowSchema], required: true },
    checkedAt: Date,
    expiresAt: { type: Date, required: true },
});

schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const PostInsights = mongoose.model("PostInsights", schema);
