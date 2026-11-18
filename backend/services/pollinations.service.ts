import { getRequiredEnv } from "../config/env.js";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export const generatePollinationsImage = async (prompt: string): Promise<string> => {
    if (!prompt.trim() || prompt.length > 2000) throw new Error("Image prompts must contain between 1 and 2000 characters");
    const apiKey = getRequiredEnv("Polination_API_KEY");
    if (!apiKey.startsWith("sk_")) throw new Error("Polination_API_KEY must be a secret key (sk_)");

    const url = new URL(`https://gen.pollinations.ai/image/${encodeURIComponent(prompt.trim())}`);
    url.searchParams.set("model", "tongyi-mai/z-image-turbo");
    url.searchParams.set("width", "1024");
    url.searchParams.set("height", "1024");
    url.searchParams.set("seed", "0");

    // Generate once and send the returned bytes directly to Cloudinary.
    const response = await fetch(url, {
        method: "GET",
        headers: { Authorization: `Bearer ${apiKey}`, Accept: "image/jpeg,image/png,image/webp" },
        signal: AbortSignal.timeout(100000),
    });
    try {
        if (!response.ok) throw new Error(`Pollinations image generation failed (HTTP ${response.status})`);
        const contentType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
        if (!contentType || !["image/jpeg", "image/png", "image/webp"].includes(contentType)) throw new Error("Pollinations returned an unsupported image response");
        if (Number(response.headers.get("content-length")) > MAX_IMAGE_BYTES) throw new Error("Generated image exceeds 10 MB");
        const reader = response.body?.getReader();
        if (!reader) throw new Error("Pollinations returned no image data");
        const chunks: Uint8Array[] = [];
        let size = 0;
        try {
            while (true) {
                const chunk = await reader.read();
                if (chunk.done) break;
                size += chunk.value.byteLength;
                if (size > MAX_IMAGE_BYTES) throw new Error("Generated image exceeds 10 MB");
                chunks.push(chunk.value);
            }
        } finally { reader.releaseLock(); }
        if (!size) throw new Error("Pollinations returned empty image data");
        // Cloudinary accepts a base64 data URI as its file source; this stays on the server.
        return `data:${contentType};base64,${Buffer.concat(chunks).toString("base64")}`;
    } finally { await response.body?.cancel().catch(() => undefined); }
};
