import mongoose, { HydratedDocument, InferSchemaType } from "mongoose";

const metaPageSchema = new mongoose.Schema({
    pageId: { type: String, required: true },
    pageName: { type: String, required: true },
    pageAccessToken: { type: String, required: true, select: false },
    instagramBusinessAccountId: { type: String },
    instagramUsername: { type: String },
    instagramName: { type: String },
    instagramProfilePictureUrl: { type: String },
}, { _id: false });

const metaConnectionSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    metaUserId: { type: String, required: true },
    metaUserName: { type: String },
    userAccessToken: { type: String, required: true, select: false },
    tokenExpiresAt: { type: Date },
    pages: { type: [metaPageSchema], default: [] },
    status: { type: String, enum: ["connected", "disconnected"], default: "connected" },
    lastSyncedAt: { type: Date },
}, { timestamps: true });

export const MetaConnection = mongoose.model("MetaConnection", metaConnectionSchema);
export type MetaConnectionDocument = HydratedDocument<InferSchemaType<typeof metaConnectionSchema>>;
