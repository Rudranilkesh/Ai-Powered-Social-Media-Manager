import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import cron from "node-cron";

process.env.ZERNIO_API_KEY = "scheduler-test-provider-key";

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
    let callback;
    let cronOptions;
    t.mock.method(cron, "schedule", (expression, tick, options) => {
        assert.equal(expression, "* * * * *");
        callback = tick;
        cronOptions = options;
        return { stop() {}, destroy() {} };
    });
    t.mock.method(console, "log", () => {});
    const errors = t.mock.method(console, "error", () => {});
    const find = t.mock.method(Post, "find", async (filter) => {
        assert.equal(filter.status, "scheduled");
        assert.ok(filter.scheduledfor?.$lte instanceof Date);
        assert.equal(filter.scheduledFor, undefined);
        return [post];
    });
    const accounts = t.mock.method(Account, "find", async (filter) => {
        assert.equal(filter.user, post.user);
        assert.deepEqual(filter.platform, { $in: post.platforms });
        assert.equal(filter.status, "connected");
        return [{ platform: "twitter", zernioAccountId: "account-test" }];
    });
    const publish = t.mock.method(zernio.posts, "createPost", async () => ({ data: { post: { _id: "provider-post", status: "published" } } }));
    const activity = t.mock.method(ActivityLog, "create", async (data) => data);
    initScheduler();
    return {
        post, savedStatuses, accounts, publish, activity, errors,
        options: () => cronOptions,
        async tick() { await callback(); assert.equal(find.mock.callCount(), 1); },
    };
}

test("scheduler loads its model/client dependencies and publishes a due post", async (t) => {
    const state = await setupScheduler(t);
    await state.tick();
    assert.equal(state.options().noOverlap, true);
    assert.equal(state.publish.mock.callCount(), 1);
    const options = state.publish.mock.calls[0].arguments[0];
    assert.deepEqual(options.body.platforms, [{ platform: "twitter", accountId: "account-test" }]);
    assert.deepEqual(options.body.mediaItems, [{ type: "image", url: state.post.mediaUrl }]);
    assert.equal(options.body.publishNow, true);
    assert.equal(options.throwOnError, true);
    assert.ok(options.headers["Idempotency-Key"].includes(state.post._id.toString()));
    assert.deepEqual(state.savedStatuses, ["published"]);
    const log = state.activity.mock.calls[0].arguments[0];
    assert.equal(log.user, state.post.user);
    assert.equal(log.relatedPost, state.post._id);
    assert.equal(log.actionType, "POST_PUBLISHED");
    assert.ok(log.description.includes("twitter"));
});

test("scheduler skips posts with no connected provider accounts", async (t) => {
    const state = await setupScheduler(t);
    state.accounts.mock.mockImplementation(async () => []);
    await state.tick();
    assert.equal(state.publish.mock.callCount(), 0);
    assert.equal(state.activity.mock.callCount(), 0);
    assert.equal(state.post.status, "scheduled");
    assert.deepEqual(state.savedStatuses, []);
});

test("scheduler records provider failure without reporting publication", async (t) => {
    const state = await setupScheduler(t);
    state.publish.mock.mockImplementation(async () => { throw new Error("private provider response details"); });
    await state.tick();
    assert.deepEqual(state.savedStatuses, ["failed"]);
    assert.equal(state.activity.mock.callCount(), 0);
    assert.ok(!JSON.stringify(state.errors.mock.calls.map((call) => call.arguments)).includes("private"));
});

test("scheduler does not report partial provider publication as complete", async (t) => {
    const state = await setupScheduler(t);
    state.publish.mock.mockImplementation(async () => ({ data: { post: { _id: "provider-post", status: "partial" } } }));
    await state.tick();
    assert.deepEqual(state.savedStatuses, ["failed"]);
    assert.equal(state.activity.mock.callCount(), 0);
});

test("scheduler keeps a published post published when activity logging fails", async (t) => {
    const state = await setupScheduler(t);
    state.activity.mock.mockImplementation(async () => { throw new Error("private database details"); });
    await state.tick();
    assert.equal(state.post.status, "published");
    assert.deepEqual(state.savedStatuses, ["published"]);
    assert.ok(!JSON.stringify(state.errors.mock.calls.map((call) => call.arguments)).includes("private"));
});
