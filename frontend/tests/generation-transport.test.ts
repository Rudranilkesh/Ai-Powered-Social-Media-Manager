import { expect, it } from "vitest";
import { createAuthenticatedApi } from "../src/api/axios";
import { GENERATION_STREAM_TYPE, readGenerationResponse } from "../src/api/generationStream";
import type { GenerationProgress } from "../src/api/generationStream";

const generation = { _id: "caption-a", content: "Fresh coffee", tone: "Professional", createdAt: "2026-11-26T12:00:00.000Z" };

it("uses the authenticated Fetch adapter to read caption events before the response closes", async () => {
    const client = createAuthenticatedApi(async () => "fixture-token", "/api", "http://localhost:5173");
    const encoder = new TextEncoder();
    let send!: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({ start(controller) { send = controller; } });
    const simulatedFetch: typeof fetch = async (input, init) => {
        const request = new Request(input, init);
        expect(request.headers.get("Authorization")).toBe("Bearer fixture-token");
        expect(request.headers.get("Accept")).toBe(GENERATION_STREAM_TYPE);
        return new Response(stream, { headers: { "Content-Type": GENERATION_STREAM_TYPE } });
    };
    const response = await client.post<ReadableStream<Uint8Array>>("/posts/generate", { prompt: "Coffee" }, {
        env: { fetch: simulatedFetch }, responseType: "stream", headers: { Accept: GENERATION_STREAM_TYPE },
    });
    expect(typeof response.data.getReader).toBe("function");
    const first = Promise.withResolvers<GenerationProgress>();
    const result = readGenerationResponse(response.data, String(response.headers["content-type"]), first.resolve);
    send.enqueue(encoder.encode(JSON.stringify({ type: "delta", text: "Fresh" }) + "\n"));
    await expect(first.promise).resolves.toEqual({ type: "delta", text: "Fresh" });
    send.enqueue(encoder.encode(JSON.stringify({ type: "complete", generation }) + "\n"));
    send.close();
    await expect(result).resolves.toEqual(generation);
});

it("reads the saved generation from a JSON response from an older backend", async () => {
    const response = new Response(JSON.stringify(generation), { headers: { "Content-Type": "application/json" } });
    await expect(readGenerationResponse(response.body!, "application/json", () => {})).resolves.toEqual(generation);
});
