import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { Writable } from "node:stream";
import { post as Post } from "../models/post.model.ts";

const user = { _id: new mongoose.Types.ObjectId() };
process.env.CLOUDINARY_CLOUD_NAME = "test";
const id = new mongoose.Types.ObjectId().toString();
const response = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
});

test("an unscheduled empty draft is valid, while a scheduled post needs content and a date", async () => {
    await new Post({ user: user._id, status: "draft" }).validate();
    await assert.rejects(new Post({ user: user._id, status: "scheduled" }).validate(), error => Boolean(error.errors.content && error.errors.scheduledfor));
});

test("autosave conditionally updates the owned draft revision", async t => {
    const { updateDraft } = await import("../controllers/draft.controller.ts");
    const saved = { _id: id, content: "New draft text", status: "draft", draftRevision: 4 };
    const query = t.mock.method(Post, "findOneAndUpdate", async (filter, update) => {
        assert.equal(filter.user, user._id);
        assert.equal(filter._id, id);
        assert.equal(filter.status, "draft");
        assert.equal(filter.draftRevision, 3);
        assert.equal(update.$inc.draftRevision, 1);
        assert.equal(update.$set.content, "New draft text");
        return saved;
    });
    const res = response();
    await updateDraft({ user, params: { id }, body: { revision: 3, content: saved.content } }, res);
    assert.equal(query.mock.callCount(), 1);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body, saved);
});

test("a stale autosave reports a conflict and cannot silently replace another edit", async t => {
    const { updateDraft } = await import("../controllers/draft.controller.ts");
    t.mock.method(Post, "findOneAndUpdate", async () => null);
    t.mock.method(Post, "exists", async filter => {
        assert.deepEqual(filter, { _id: id, user: user._id });
        return { _id: id };
    });
    const res = response();
    await updateDraft({ user, params: { id }, body: { revision: 3, content: "Stale edit" } }, res);
    assert.equal(res.statusCode, 409);
});

test("scheduling two accounts validates each effective caption and snapshots the exact destinations", async t => {
    const { scheduleDraft } = await import("../controllers/draft.controller.ts");
    const { Account } = await import("../models/Accounts.ts");
    const { ActivityLog } = await import("../models/Activitylog.ts");
    const twitter = new mongoose.Types.ObjectId(), linkedin = new mongoose.Types.ObjectId();
    const draft = { content: "x".repeat(300), draftTargets: [
        { accountId: twitter, contentOverride: "Short X caption" }, { accountId: linkedin },
    ] };
    t.mock.method(Post, "findOne", async filter => {
        assert.equal(filter.user, user._id);
        assert.equal(filter.status, "draft");
        assert.equal(filter.draftRevision, 2);
        return draft;
    });
    t.mock.method(Account, "find", async filter => {
        assert.equal(filter.user, user._id);
        assert.equal(filter.status, "connected");
        assert.deepEqual(filter._id.$in.map(String), [String(twitter), String(linkedin)]);
        return [
            { _id: twitter, handle: "@x", platform: "twitter", zernioAccountId: "remote-a" },
            { _id: linkedin, handle: "Company", platform: "linkedin_page", zernioAccountId: "remote-b" },
        ];
    });
    const update = t.mock.method(Post, "findOneAndUpdate", async (filter, changes) => {
        assert.equal(filter.status, "draft");
        assert.equal(filter.draftRevision, 2);
        assert.equal(changes.$set.status, "scheduled");
        assert.deepEqual(changes.$set.destinations.map(item => [item.accountId, item.platform, item.content, item.zernioAccountId]), [
            [twitter, "twitter", "Short X caption", "remote-a"], [linkedin, "linkedin", draft.content, "remote-b"],
        ]);
        return { _id: id, ...changes.$set };
    });
    t.mock.method(ActivityLog, "create", async () => ({}));
    const request = { user, params: { id }, body: { revision: 2, scheduledFor: "2099-05-01T10:00:00.000Z" } };
    const res = response();
    await scheduleDraft(request, res);
    assert.equal(res.statusCode, 200);
    assert.equal(update.mock.callCount(), 1);
    delete draft.draftTargets[0].contentOverride;
    const failure = response();
    await scheduleDraft(request, failure);
    assert.equal(failure.statusCode, 400);
    assert.match(failure.body.message, /280/);
    assert.equal(update.mock.callCount(), 1);
});

test("a foreign saved media reference is rejected before modifying the draft", async t => {
    const { updateDraft } = await import("../controllers/draft.controller.ts");
    const { MediaAsset } = await import("../models/MediaAsset.ts");
    t.mock.method(MediaAsset, "findOne", async filter => {
        assert.deepEqual(filter, { _id: id, user: user._id });
        return null;
    });
    const update = t.mock.method(Post, "findOneAndUpdate", async () => { throw new Error("Should not write"); });
    const res = response();
    await updateDraft({ user, params: { id }, body: { revision: 1, content: "Caption", mediaId: "asset:" + id } }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(update.mock.callCount(), 0);
});

test("a generated image seeds an owned draft without copying bytes or scheduling it", async t => {
    const { createDraft } = await import("../controllers/draft.controller.ts");
    const { Generation } = await import("../models/Generations.ts");
    const mediaUrl = "https://res.cloudinary.com/test/image/upload/generated.png";
    t.mock.method(Generation, "findOne", async filter => {
        assert.deepEqual(filter, { user: user._id, _id: id });
        return { _id: id, content: "Generated text", mediaType: "image", mediaUrl };
    });
    t.mock.method(Post, "create", async data => {
        assert.equal(data.user, user._id);
        assert.equal(data.scheduledfor, undefined);
        assert.equal(data.status, "draft");
        assert.equal(data.content, "Generated text");
        assert.equal(data.mediaUrl, mediaUrl);
        return data;
    });
    const res = response();
    await createDraft({ user, body: { generationId: id } }, res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.mediaId, "generation:" + id);
});

test("creates a manual draft with content, a publishing time and owned uploaded media", async t => {
    const { createDraft } = await import("../controllers/draft.controller.ts");
    const { MediaAsset } = await import("../models/MediaAsset.ts");
    const mediaUrl = "https://res.cloudinary.com/test/image/upload/manual.png";
    const mediaId = "asset:" + id;
    const scheduledFor = "2099-05-01T10:00:00.000Z";
    const targets = [{ accountId: new mongoose.Types.ObjectId().toString() }];
    const content = "A manually written caption";
    const lookup = t.mock.method(MediaAsset, "findOne", async filter => {
        assert.deepEqual(filter, { user: user._id, _id: id });
        return { _id: id, name: "manual.png", mediaType: "image", mediaUrl };
    });
    const create = t.mock.method(Post, "create", async data => data);
    const request = { user, body: { content, mediaId, scheduledFor, targets } };
    const res = response();
    await createDraft(request, res);
    assert.equal(res.statusCode, 201);
    assert.deepEqual(res.body, {
        user: user._id, status: "draft", content, mediaId, mediaUrl, mediaType: "image",
        scheduledfor: new Date(scheduledFor), draftTargets: [{ ...targets[0], contentOverride: undefined }],
    });
    lookup.mock.mockImplementation(async () => null);
    const missing = response();
    await createDraft(request, missing);
    assert.equal(missing.statusCode, 404);
    assert.equal(create.mock.callCount(), 1);
});

test("manual scheduling applies the same caption limits as draft scheduling", async t => {
    const { schedulePost } = await import("../controllers/post.controller.ts");
    const create = t.mock.method(Post, "create", async () => { throw new Error("Should not write"); });
    for (const [platform, limit] of [["instagram_business", 2200], ["linkedin", 3000]]) {
        const res = response();
        await schedulePost({ user, body: {
            content: "A".repeat(limit + 1), platforms: [platform], scheduledFor: "2099-05-01T10:00:00.000Z",
        } }, res);
        assert.equal(res.statusCode, 400);
        assert.match(res.body.message, new RegExp(String(limit)));
    }
    assert.equal(create.mock.callCount(), 0);
});

test("an uploaded image is saved to the owner's reusable library", async t => {
    const { uploadMedia, getMedia } = await import("../controllers/media.controller.ts");
    const { cloudinary } = await import("../config/cloudinary.ts");
    const { MediaAsset } = await import("../models/MediaAsset.ts");
    const { Generation } = await import("../models/Generations.ts");
    const mediaUrl = "https://res.cloudinary.com/test/image/upload/upload.png";
    const buffer = Buffer.from([137, 80, 78, 71]);
    const upload = t.mock.method(cloudinary.uploader, "upload_stream", (_options, done) => new Writable({
        write(chunk, _encoding, next) { assert.deepEqual(chunk, buffer); next(); },
        final(next) { done(undefined, { secure_url: mediaUrl, resource_type: "image" }); next(); },
    }));
    let record;
    t.mock.method(MediaAsset, "create", async data => {
        assert.deepEqual(data, { user: user._id, name: "cover.png", mediaUrl, mediaType: "image" });
        record = { _id: id, ...data };
        return record;
    });
    const mediaQuery = items => ({ sort() { return this; }, limit() { return this; }, async lean() { return items; } });
    t.mock.method(MediaAsset, "find", filter => { assert.deepEqual(filter, { user: user._id }); return mediaQuery([record]); });
    t.mock.method(Generation, "find", filter => { assert.equal(filter.user, user._id); return mediaQuery([]); });
    t.mock.method(Post, "find", filter => {
        assert.equal(filter.user, user._id);
        assert.deepEqual(filter.status, { $ne: "draft" });
        return mediaQuery([]);
    });
    const saved = response();
    await uploadMedia({ user, file: { buffer, originalname: "cover.png" } }, saved);
    assert.equal(saved.statusCode, 201);
    const library = response();
    await getMedia({ user }, library);
    assert.equal(library.statusCode, 200);
    assert.deepEqual(library.body, [saved.body]);
    assert.equal(upload.mock.callCount(), 1);
});
