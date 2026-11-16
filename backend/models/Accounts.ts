import mongoose from "mongoose";

const accountSchema = new mongoose.Schema({
    user: {type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true},
    platform: {type: String, required: true, enum: ["twitter", "linkedin", "facebook", "instagram", "facebook_page", "linkedin_page", "instagram_business"]},
    handle: {type: String, required: true},
    zernioAccountId: {type: String},
    accessToken: {type: String},
    refreshToken: {type: String},
    tokenExpiresAt: {type: Date},
    status: {type: String, enum: ["connected", "disconnected"], default:"connected"},
    avatarUrl: {type: String},
}, {timestamps: true});

accountSchema.index(
    { user: 1, zernioAccountId: 1 },
    { unique: true, partialFilterExpression: { zernioAccountId: { $type: "string" } } },
);

export const Account = mongoose.model("Account", accountSchema);
