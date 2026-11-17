import { getRequiredEnv } from "../config/env.js";

export const generatePollinationsImage = async (prompt: string): Promise<string> => {
    if (!prompt.trim() || prompt.length > 2000) {
        throw new Error("Image prompts must contain between 1 and 2000 characters");
    }
    const apiKey = getRequiredEnv("Polination_API_KEY");
    if (!apiKey.startsWith("sk_")) throw new Error("Polination_API_KEY must be a secret key (sk_)");

    const url = new URL(`https://gen.pollinations.ai/image/${encodeURIComponent(prompt.trim())}`);
    url.searchParams.set("model", "tongyi-mai/z-image-turbo");
    url.searchParams.set("width", "1024");
    url.searchParams.set("height", "1024");
    // A fixed seed lets identical requests reuse the provider's cache when available.
    url.searchParams.set("seed", "0");

    // Generate once and wait for the result; repeated image requests can consume more Pollen.
    const response = await fetch(url, {
        method: "GET",
        headers: { Authorization: `Bearer ${apiKey}`, Accept: "image/jpeg,image/png,image/webp" },
        signal: AbortSignal.timeout(100000),
    });
    try {
        if (!response.ok) throw new Error(`Pollinations image generation failed (HTTP ${response.status})`);
        const contentType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
        if (!contentType || !["image/jpeg", "image/png", "image/webp"].includes(contentType)) {
            throw new Error("Pollinations returned an unsupported image response");
        }
        // The documented enclosure URL serves the stored image without an API key.
        const link = response.headers.get("link")?.match(/<([^>]+)>\s*;\s*rel=(?:"enclosure"|enclosure)(?=[\s;,]|$)/i)?.[1];
        if (!link) throw new Error("Pollinations returned no stored image URL");
        const mediaUrl = new URL(link);
        if (mediaUrl.origin !== "https://media.pollinations.ai" || mediaUrl.username || mediaUrl.password ||
            mediaUrl.search || mediaUrl.hash || mediaUrl.pathname === "/" || mediaUrl.href.includes(apiKey)) {
            throw new Error("Pollinations returned an invalid stored image URL");
        }
        return mediaUrl.toString();
    } finally {
        await response.body?.cancel().catch(() => undefined);
    }
};
