import assert from "node:assert/strict";
import { once } from "node:events";
import { Readable } from "node:stream";
import { createInterface } from "node:readline";
import test from "node:test";
import express from "express";
import mongoose from "mongoose";
import { GoogleGenAI } from "@google/genai";
import { generatePost } from "../controllers/post.controller.ts";
import { cloudinary } from "../config/cloudinary.ts";
import { ActivityLog } from "../models/Activitylog.ts";
import { Generation } from "../models/Generations.ts";

const user = { _id: new mongoose.Types.ObjectId() };
process.env.CLOUDINARY_CLOUD_NAME = "test";
const generationId = new mongoose.Types.ObjectId();
const localFetch = globalThis.fetch;
const client = new GoogleGenAI({ apiKey: "offline-key" });
const interactions = Object.getPrototypeOf(client.interactions);
const ndjson = "application/x-ndjson";
const delta = text => ({ event_type: "step.delta", delta: { type: "text", text } });
const complete = { event_type: "interaction.completed", interaction: { status: "completed" } };

async function requestGeneration(t, generateImage) {
    const app = express();
    app.use(express.json());
    app.post("/generate", (req, res) => { req.user = user; return generatePost(req, res); });
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
    const response = await localFetch(`http://127.0.0.1:${server.address().port}/generate`, {
        method: "POST", headers: { "Content-Type": "application/json", Accept: ndjson },
        body: JSON.stringify({ prompt: "Coffee launch", tone: "Creative", generateImage }), signal: AbortSignal.timeout(10000),
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /application\/x-ndjson/);
    assert.equal(response.headers.get("x-accel-buffering"), "no");
    const lines = createInterface({ input: Readable.fromWeb(response.body) });
    t.after(() => lines.close());
    const events = lines[Symbol.asyncIterator]();
    return async () => {
        const frame = await events.next();
        assert.equal(frame.done, false);
        return JSON.parse(frame.value);
    };
}

for (const imageSucceeds of [true, false]) {
    test(`delivers the caption before the model and image finish, then records ${imageSucceeds ? "the image" : "an image warning"}`, async t => {
        process.env.GEMINI_API_KEY = "offline-key";
        process.env.Polination_API_KEY = "sk_offline";
        const model = Promise.withResolvers();
        const image = Promise.withResolvers();
        t.after(() => { model.resolve(); image.resolve(); });
        const inference = t.mock.method(interactions, "create", async function* (params) {
            assert.equal(params.stream, true);
            assert.equal(params.generation_config.thinking_level, "low");
            yield { event_type: "step.delta", delta: { type: "thought_summary", content: { text: "Internal reasoning" } } };
            yield delta("Fresh ");
            await model.promise;
            yield delta("coffee #coffee");
            yield complete;
        });
        const persistImage = t.mock.fn(async () => {});
        const create = t.mock.method(Generation, "create", async data => ({
            ...data, _id: generationId, createdAt: new Date().toISOString(), save: persistImage,
            toObject() { const { save, toObject, ...result } = this; return result; },
        }));
        t.mock.method(ActivityLog, "create", async () => ({}));
        const generateImage = t.mock.method(globalThis, "fetch", async input => {
            assert.equal(new URL(input).hostname, "gen.pollinations.ai");
            assert.match(decodeURIComponent(new URL(input).pathname), /Coffee launch/);
            await image.promise;
            return imageSucceeds ? new Response(Uint8Array.from([137, 80, 78, 71]), { headers: { "Content-Type": "image/png" } }) : new Response(null, { status: 429 });
        });
        const mediaUrl = "https://res.cloudinary.com/test/image/upload/coffee.png";
        const upload = t.mock.method(cloudinary.uploader, "upload", async () => ({ secure_url: mediaUrl }));

        const next = await requestGeneration(t, true);
        assert.deepEqual(await next(), { type: "delta", text: "Fresh " });
        assert.equal(create.mock.callCount(), 0);
        assert.equal(generateImage.mock.callCount(), 0);
        model.resolve();
        assert.deepEqual(await next(), { type: "delta", text: "coffee #coffee" });
        const saved = await next();
        assert.equal(saved.type, "saved");
        assert.equal(saved.generation.content, "Fresh coffee #coffee");
        assert.equal(saved.generation.mediaUrl, "");
        assert.equal(saved.generation.user, String(user._id));
        assert.equal(upload.mock.callCount(), 0);
        image.resolve();
        const result = await next();
        assert.equal(result.type, "complete");
        assert.equal(result.generation._id, saved.generation._id);
        assert.equal(result.generation.mediaUrl, imageSucceeds ? mediaUrl : "");
        assert.equal(Boolean(result.generation.imageWarning), !imageSucceeds);
        assert.equal(persistImage.mock.callCount(), imageSucceeds ? 1 : 0);
        assert.equal(create.mock.callCount(), 1);
        assert.equal(inference.mock.callCount(), 1);
    });
}

test("an incomplete Gemini stream reports an error and never saves partial text", async t => {
    process.env.GEMINI_API_KEY = "offline-key";
    t.mock.method(interactions, "create", async function* () { yield delta("An unfinished caption"); });
    const save = t.mock.method(Generation, "create", async () => assert.fail("Incomplete text was saved"));
    const next = await requestGeneration(t, false);
    assert.deepEqual(await next(), { type: "delta", text: "An unfinished caption" });
    assert.equal((await next()).type, "error");
    assert.equal(save.mock.callCount(), 0);
});

test("a Gemini 503 before any caption text falls back and saves exactly one caption", async t => {
    process.env.GEMINI_API_KEY = "offline-key";
    const inference = t.mock.method(interactions, "create", async (params, options) => {
        assert.equal(options.maxRetries, 0);
        if (params.model === "gemini-3.5-flash-lite") {
            throw Object.assign(new Error("Private provider error"), { status: 503 });
        }
        assert.equal(params.model, "gemini-3.8-flash");
        return (async function* () { yield delta("A recovered caption"); yield complete; })();
    });
    const create = t.mock.method(Generation, "create", async data => ({
        toObject: () => ({ ...data, _id: generationId }),
    }));
    t.mock.method(ActivityLog, "create", async () => ({}));
    const next = await requestGeneration(t, false);
    assert.deepEqual(await next(), { type: "delta", text: "A recovered caption" });
    assert.equal((await next()).type, "saved");
    assert.equal((await next()).type, "complete");
    assert.equal(inference.mock.callCount(), 2);
    assert.equal(create.mock.callCount(), 1);
});

test("Gemini unavailability stops after one fallback and returns a safe error", async t => {
    process.env.GEMINI_API_KEY = "offline-key";
    const inference = t.mock.method(interactions, "create", async () => {
        throw Object.assign(new Error("Private provider error"), { status: 503 });
    });
    const save = t.mock.method(Generation, "create", async () => assert.fail("Unavailable generation was saved"));
    const image = t.mock.method(globalThis, "fetch", async () => assert.fail("An image was requested without a caption"));
    const next = await requestGeneration(t, true);
    assert.deepEqual(await next(), {
        type: "error", message: "Gemini is temporarily unavailable. Please try again in a moment.",
    });
    assert.equal(inference.mock.callCount(), 2);
    assert.equal(save.mock.callCount(), 0);
    assert.equal(image.mock.callCount(), 0);
});

test("a Gemini 503 after caption text starts does not retry or save partial text", async t => {
    process.env.GEMINI_API_KEY = "offline-key";
    const inference = t.mock.method(interactions, "create", async function* () {
        yield delta("An unfinished caption");
        throw Object.assign(new Error("Private provider error"), { status: 503 });
    });
    const save = t.mock.method(Generation, "create", async () => assert.fail("Incomplete text was saved"));
    const next = await requestGeneration(t, false);
    assert.deepEqual(await next(), { type: "delta", text: "An unfinished caption" });
    assert.equal((await next()).type, "error");
    assert.equal(inference.mock.callCount(), 1);
    assert.equal(save.mock.callCount(), 0);
});
