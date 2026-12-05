import mongoose from "mongoose";

function requiredForSchedule(this: { status?: string; get?: (key: string) => unknown; getFilter?: () => { status?: string } }) {
    return (this.status ?? this.get?.("status") ?? this.getFilter?.().status) !== "draft";
}

const draftTargetSchema = new mongoose.Schema({
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: "Account", required: true },
    contentOverride: { type: String },
}, { _id: false });

const destinationSchema = new mongoose.Schema({
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: "Account", required: true },
    zernioAccountId: { type: String, required: true },
    handle: { type: String, required: true },
    platform: { type: String, enum: ["twitter", "linkedin", "facebook", "instagram"], required: true },
    content: { type: String, required: true },
    status: { type: String, enum: ["queued", "submitting", "publishing", "published", "failed", "unconfirmed"], default: "queued", required: true },
    providerPostId: { type: String },
    platformPostUrl: { type: String },
    publishedAt: { type: Date },
    error: { type: String },
    startedAt: { type: Date },
});

const postSchema = new mongoose.Schema({
    user: {type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true},
    content: { type: String, default: "", required: requiredForSchedule },
    mediaId: { type: String },
    draftRevision: { type: Number, default: 0 },
    draftTargets: { type: [draftTargetSchema], default: [] },
    destinations: { type: [destinationSchema], default: [] },
    mediaUrl: { type: String },
    mediaType: { type: String, enum: ["image","video"]},
    platforms: [{type: String, enum: ["twitter","linkedin","facebook","instagram","facebook_page","linkedin_page","instagram_business"]}],
    scheduledfor: { type: Date, required: requiredForSchedule },
    status: { type: String,enum:["draft","scheduled","publishing","published","failed"], default:"scheduled"},
    providerPostId: { type: String },
    publishedAt: { type: Date },
    publishError: { type: String },
},{timestamps: true})

export const post = mongoose.model("Post", postSchema);
