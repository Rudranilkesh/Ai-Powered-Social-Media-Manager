import mongoose from "mongoose";

const generateSchema = new mongoose.Schema({
    user: {type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true},
    prompt: {type: String, required: true},
    content: {type: String, required: true},
    mediaUrl: {type: String},
    mediaType: {type: String, enum: ["image","Video"]},
    tone: {type:String},
},{timestamps: true})

export const Generation = mongoose.model("Generation", generateSchema);
