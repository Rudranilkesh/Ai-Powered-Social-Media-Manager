import mongoose, { HydratedDocument, InferSchemaType } from "mongoose";

const userSchema = new mongoose.Schema({
    email:{
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true,
    },
    password:{
        type: String,
        select: false
    },
    clerkUserId: {type: String, unique: true, sparse: true},
    name: {
        type: String,
        required: true,
        trim: true,
    },
    zernioProfileId: {
        type: String
    },
}, {timestamps: true});

export const User = mongoose.model('User', userSchema);
export type UserDocument = HydratedDocument<InferSchemaType<typeof userSchema>>;
