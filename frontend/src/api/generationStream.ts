import type { Generation } from "./types";

export const GENERATION_STREAM_TYPE = "application/x-ndjson";
const MAX_EVENT_LENGTH = 128_000;

export type GenerationProgress = { type: "delta"; text: string } | { type: "saved"; generation: Generation };

export class GenerationStreamError extends Error {}

function isGeneration(value: unknown): value is Generation {
    return Boolean(value && typeof value === "object" && "_id" in value && typeof value._id === "string" &&
        "content" in value && typeof value.content === "string" && "createdAt" in value && typeof value.createdAt === "string" &&
        "tone" in value && typeof value.tone === "string");
}

export async function readGenerationResponse(data: Generation | ReadableStream<Uint8Array>, contentType: string, onProgress: (event: GenerationProgress) => void) {
    if (isGeneration(data)) return data;
    if (!contentType.includes(GENERATION_STREAM_TYPE)) {
        const result: unknown = await new Response(data).json();
        if (isGeneration(result)) return result;
        throw new GenerationStreamError("The server returned an invalid generation response.");
    }
    const reader = data.getReader();
    const decoder = new TextDecoder();
    let pending = "";

    function consume(line: string): Generation | undefined {
        if (!line.trim()) return;
        if (line.length > MAX_EVENT_LENGTH) throw new GenerationStreamError("The generation response was too large.");
        const event = JSON.parse(line) as { type?: string; text?: unknown; message?: unknown; generation?: unknown } | null;
        if (event?.type === "error") throw new GenerationStreamError(typeof event.message === "string" ? event.message.slice(0, 240) : "Generation was interrupted.");
        if (event?.type === "delta" && typeof event.text === "string") onProgress({ type: "delta", text: event.text });
        if (event?.type === "saved" && isGeneration(event.generation)) onProgress({ type: "saved", generation: event.generation });
        if (event?.type === "complete" && isGeneration(event.generation)) return event.generation;
    }

    try {
        while (true) {
            const { done, value } = await reader.read();
            pending += decoder.decode(value, { stream: !done });
            const lines = pending.split("\n");
            pending = lines.pop() ?? "";
            for (const line of lines) {
                const result = consume(line);
                if (result) return result;
            }
            if (done) {
                const result = consume(pending);
                if (result) return result;
                throw new GenerationStreamError("The connection ended before generation finished. Please try again.");
            }
            if (pending.length > MAX_EVENT_LENGTH) throw new GenerationStreamError("The generation response was too large.");
        }
    } finally {
        void reader.cancel().catch(() => {});
        reader.releaseLock();
    }
}
