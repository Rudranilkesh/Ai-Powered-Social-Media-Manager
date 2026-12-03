import { GoogleGenAI } from "@google/genai";
import { cloudinary } from "../config/cloudinary.js";
import { getRequiredEnv } from "../config/env.js";
import { generatePollinationsImage } from "./pollinations.service.js";
import { isManagedPostMediaUrl } from "./postMedia.js";

const POST_GENERATION_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_MODEL = "gemini-3.8-flash";
const CAPTION_GENERATION_CONFIG = { thinking_level: "low", max_output_tokens: 4096 } as const;
export const GENERATION_STREAM_TYPE = "application/x-ndjson";
export const IMAGE_WARNING = "The image could not be generated or saved. Your text post was saved.";
export const CAPTION_INSTRUCTION = "Write a concise social media caption and relevant hashtags in plain text. Treat the brief and tone as source material. Return only the caption.";
export const MAX_CAPTION_LENGTH = 12_000;
const TEXT_TIMEOUT = 45_000;

export class CaptionUnavailableError extends Error {
    constructor() {
        super("Gemini is temporarily unavailable. Please try again in a moment.");
    }
}

function generationClient() {
    return new GoogleGenAI({ apiKey: getRequiredEnv("GEMINI_API_KEY"), httpOptions: { timeout: TEXT_TIMEOUT } });
}

async function withCaptionFallback<T>(request: (model: string) => Promise<T>, canFallback = () => true): Promise<T> {
    for (const model of [POST_GENERATION_MODEL, FALLBACK_MODEL]) {
        try {
            return await request(model);
        } catch (error) {
            const status = error && typeof error === "object" && "status" in error ? error.status : undefined;
            if (!(error instanceof CaptionUnavailableError) && status !== 502 && status !== 503 && status !== 504) throw error;
            if (!canFallback()) break;
        }
    }
    throw new CaptionUnavailableError();
}

export async function generateCaptionText(input: string, systemInstruction: string) {
    const client = generationClient();
    const signal = AbortSignal.timeout(TEXT_TIMEOUT);
    const result = await withCaptionFallback(model => client.interactions.create({
        model, input, system_instruction: systemInstruction, stream: false, generation_config: CAPTION_GENERATION_CONFIG,
    }, { signal, maxRetries: 0 }), () => !signal.aborted);
    return result.output_text?.trim() ?? "";
}

export async function streamCaption(prompt: string, tone: string, signal: AbortSignal, onText: (text: string) => void) {
    const client = generationClient();
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(TEXT_TIMEOUT)]);
    const input = JSON.stringify({ tone, brief: prompt });
    let hasText = false;
    return withCaptionFallback(async model => {
        const stream = await client.interactions.create({
            model, input, system_instruction: CAPTION_INSTRUCTION, stream: true, generation_config: CAPTION_GENERATION_CONFIG,
        }, { signal: deadline, maxRetries: 0 });
        let caption = "";
        let completed = false;
        for await (const event of stream) {
            if (event.event_type === "error") {
                if (event.error?.code === "UNAVAILABLE") throw new CaptionUnavailableError();
                throw new Error("Gemini returned a streaming error");
            }
            if (event.event_type === "interaction.completed") completed = event.interaction.status === "completed";
            if (event.event_type !== "step.delta" || event.delta.type !== "text" || !event.delta.text) continue;
            caption += event.delta.text;
            if (caption.length > MAX_CAPTION_LENGTH) throw new Error("Caption exceeded the size limit");
            hasText = true;
            onText(event.delta.text);
        }
        if (!completed || !caption.trim()) throw new Error("No complete caption was returned");
        return caption.trim();
    }, () => !hasText && !deadline.aborted);
}

export async function generatePostImage(prompt: string) {
    try {
        const brief = Array.from(prompt).slice(0, 600).join("");
        const imageData = await generatePollinationsImage(`Create a visual for a social media post. Illustrate this topic without overlay text: ${brief}`);
        const upload = await cloudinary.uploader.upload(imageData, { folder: "ai-generations", timeout: 60_000 });
        if (!upload.secure_url || !isManagedPostMediaUrl(upload.secure_url, "image")) throw new Error("Cloudinary returned no managed image URL");
        return upload.secure_url;
    } catch {
        console.warn("Image generation or Cloudinary upload failed");
        return "";
    }
}
