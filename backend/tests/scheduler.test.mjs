import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import cron from "node-cron";
process.env.ZERNIO_API_KEY = "scheduler-test-provider-key";
process.env.CLOUDINARY_CLOUD_NAME = "test";

async function setupScheduler(t) {
    const { post: Post } = await import("../models/post.model.ts");
    const { Account } = await import("../models/Accounts.ts");
    const { ActivityLog } = await import("../models/Activitylog.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    const { initScheduler } = await import("../services/schedulerService.ts");
    const savedStatuses = [];
    const post = {
        _id: new mongoose.Types.ObjectId(), user: new mongoose.Types.ObjectId(),
        content: "Coffee launch", platforms: ["twitter"], status: "scheduled",
        mediaType: "image", mediaUrl: "https://res.cloudinary.com/test/image/upload/coffee.png",
        async save() { savedStatuses.push(this.status); return this; },
    };
    let callback, cronOptions;
    t.mock.method(cron, "schedule", (expression, tick, options) => {
        assert.equal(expression, "* * * * *"); callback = tick; cronOptions = options;
        return { stop() {}, destroy() {} };
    });
    t.mock.method(console, "log", () => {});
    const errors = t.mock.method(console, "error", () => {});
    t.mock.method(Post, "find", async filter => {
        assert.equal(filter.$or[0].status, "scheduled");
        assert.ok(filter.$or[0].scheduledfor.$lte instanceof Date);
        assert.equal(filter.$or[1].status, "publishing");
        return [post];
    });
    const accounts = t.mock.method(Account, "find", async filter => {
        assert.equal(filter.user, post.user);
        assert.equal(filter.status, "connected");
        assert.deepEqual(filter.zernioAccountId, { $type: "string", $ne: "" });
        return [{ platform: "twitter", zernioAccountId: "account-test" }];
    });
    const publish = t.mock.method(zernio.posts, "createPost", async () => ({ data: { post: { _id: "provider-post", status: "published" } } }));
    const check = t.mock.method(zernio.posts, "getPost", async () => ({ data: { post: { _id: "provider-post", status: "published" } } }));
    const activity = t.mock.method(ActivityLog, "create", async data => data);
    initScheduler();
    return { post, savedStatuses, accounts, publish, check, activity, errors, options: () => cronOptions, tick: async () => callback() };
}
test("scheduler sends the selected destinations, media and stable provider idempotency key", async t => {
    const s = await setupScheduler(t); await s.tick();
    assert.equal(s.options().noOverlap, true);
    const request = s.publish.mock.calls[0].arguments[0];
    assert.deepEqual(request.body.platforms, [{ platform: "twitter", accountId: "account-test" }]);
    assert.deepEqual(request.body.mediaItems, [{ type: "image", url: s.post.mediaUrl }]);
    assert.equal(request.body.publishNow, true);
    assert.equal(request.throwOnError, true);
    assert.ok(request.headers["Idempotency-Key"].includes(s.post._id.toString()));
    assert.deepEqual(s.savedStatuses, ["published"]);
    assert.ok(s.post.publishedAt instanceof Date);
    const log = s.activity.mock.calls[0].arguments[0];
    assert.equal(log.user, s.post.user); assert.equal(log.relatedPost, s.post._id);
    assert.equal(log.actionType, "POST_PUBLISHED");
});
test("missing connected accounts move a post to needs attention without publishing", async t => {
    const s = await setupScheduler(t); s.accounts.mock.mockImplementation(async () => []);
    await s.tick();
    assert.equal(s.publish.mock.callCount(), 0);
    assert.deepEqual(s.savedStatuses, ["failed"]);
    assert.match(s.post.publishError, /disconnected/);
    assert.equal(s.activity.mock.calls[0].arguments[0].actionType, "POST_FAILED");
});

test("the scheduler stops legacy posts with third-party media before contacting the provider", async t => {
    const s = await setupScheduler(t);
    s.post.mediaUrl = "https://example.test/coffee.png";
    await s.tick();
    assert.equal(s.publish.mock.callCount(), 0);
    assert.equal(s.post.status, "failed");
    assert.match(s.post.publishError, /Replace this attachment/);
});
test("every selected platform must remain connected at publication time", async t => {
    const s = await setupScheduler(t); s.post.platforms.push("linkedin"); await s.tick();
    assert.equal(s.publish.mock.callCount(), 0);
    assert.equal(s.post.status, "failed");
});
test("legacy platform aliases resolve to canonical provider destinations", async t => {
    const s = await setupScheduler(t); s.post.platforms = ["linkedin_page"];
    s.accounts.mock.mockImplementation(async () => [{ platform: "linkedin_page", zernioAccountId: "company" }]);
    await s.tick();
    assert.deepEqual(s.publish.mock.calls[0].arguments[0].body.platforms, [{ platform: "linkedin", accountId: "company" }]);
});
test("a provider error is safe and does not report publication", async t => {
    const s = await setupScheduler(t);
    s.publish.mock.mockImplementation(async () => { throw new Error("private provider details"); });
    await s.tick();
    assert.deepEqual(s.savedStatuses, ["failed"]);
    assert.equal(s.activity.mock.calls[0].arguments[0].actionType, "POST_FAILED");
    assert.ok(!JSON.stringify(s.errors.mock.calls).includes("private"));
});
test("partial publication is visibly failed and warns against duplicating successful destinations", async t => {
    const s = await setupScheduler(t);
    s.publish.mock.mockImplementation(async () => ({ data: { post: { _id: "provider-post", status: "partial" } } }));
    await s.tick();
    assert.equal(s.post.status, "failed"); assert.match(s.post.publishError, /Only some/);
    assert.equal(s.post.providerPostId, "provider-post");
});
test("accepted async publication persists its ID and checks status on the next tick", async t => {
    const s = await setupScheduler(t);
    s.publish.mock.mockImplementation(async () => ({ data: { post: { _id: "provider-post", status: "scheduled" } } }));
    await s.tick();
    assert.equal(s.post.status, "publishing"); assert.equal(s.post.providerPostId, "provider-post");
    assert.equal(s.activity.mock.callCount(), 0);
    await s.tick();
    assert.equal(s.publish.mock.callCount(), 1); assert.equal(s.check.mock.callCount(), 1);
    assert.equal(s.check.mock.calls[0].arguments[0].path.postId, "provider-post");
    assert.deepEqual(s.savedStatuses, ["publishing", "published"]);
});
test("transient status-check errors keep an accepted post pending without republishing", async t => {
    const s = await setupScheduler(t); s.post.status = "publishing"; s.post.providerPostId = "provider-post";
    s.check.mock.mockImplementation(async () => { throw new Error("temporary unavailable"); });
    await s.tick();
    assert.equal(s.post.status, "publishing"); assert.equal(s.publish.mock.callCount(), 0);
    assert.equal(s.activity.mock.callCount(), 0);
});
test("a pending post records an eventual confirmed provider failure", async t => {
    const s = await setupScheduler(t); s.post.status = "publishing"; s.post.providerPostId = "provider-post";
    s.check.mock.mockImplementation(async () => ({ data: { post: { status: "failed" } } }));
    await s.tick(); assert.equal(s.post.status, "failed"); assert.equal(s.publish.mock.callCount(), 0);
});
test("activity logging failure does not undo confirmed publication", async t => {
    const s = await setupScheduler(t);
    s.activity.mock.mockImplementation(async () => { throw new Error("private database details"); });
    await s.tick(); assert.equal(s.post.status, "published");
    assert.deepEqual(s.savedStatuses, ["published"]);
    assert.ok(!JSON.stringify(s.errors.mock.calls).includes("private"));
});

test("a pending publication without a provider reference cannot send another copy", async t => {
    const s = await setupScheduler(t); s.post.status = "publishing";
    await s.tick();
    assert.equal(s.publish.mock.callCount(), 0); assert.equal(s.check.mock.callCount(), 0);
    assert.equal(s.post.status, "failed"); assert.match(s.post.publishError, /no provider reference/);
});
test("a deleted provider job becomes needs attention instead of remaining pending forever", async t => {
    const { ZernioApiError } = await import("@zernio/node");
    const s = await setupScheduler(t); s.post.status = "publishing"; s.post.providerPostId = "deleted-job";
    s.check.mock.mockImplementation(async () => { throw new ZernioApiError("private provider message", 404); });
    await s.tick(); assert.equal(s.publish.mock.callCount(), 0);
    assert.equal(s.post.status, "failed"); assert.match(s.post.publishError, /no longer has/);
});
