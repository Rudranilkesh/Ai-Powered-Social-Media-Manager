import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { Account } from "../models/Accounts.ts";
import { post as Post } from "../models/post.model.ts";
import { schedulePost } from "../controllers/post.controller.ts";
import { getDashboard } from "../controllers/dashboardController.ts";
import { Generation } from "../models/Generations.ts";
import { ActivityLog } from "../models/Activitylog.ts";

const user = { _id: new mongoose.Types.ObjectId() };
const body = { content: "A new launch", platforms: ["twitter"], scheduledFor: "2099-12-31T10:00:00Z" };
function response() {
    return { statusCode: 200, body: undefined,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
    };
}

test("scheduling cannot create a job for an unconnected platform", async t => {
    t.mock.method(Account, "find", async () => []);
    const create = t.mock.method(Post, "create", async input => input);
    const res = response();
    await schedulePost({ user, body }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(create.mock.callCount(), 0);
});

test("every selected platform must have a connected provider account", async t => {
    t.mock.method(Account, "find", async () => [{ platform: "twitter", zernioAccountId: "provider-twitter" }]);
    const create = t.mock.method(Post, "create", async input => input);
    const res = response();
    await schedulePost({ user, body: { ...body, platforms: ["twitter", "linkedin"] } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(create.mock.callCount(), 0);
});

test("dashboard aggregates owned posts including posts published to only some destinations", async t => {
    t.mock.method(Post, "countDocuments", async filter => {
        assert.equal(filter.user, user._id);
        if (filter.$or) {
            assert.deepEqual(filter.$or, [{ status: "published" }, { "destinations.status": "published" }]);
            return 8;
        }
        if (typeof filter.status === "object") { assert.deepEqual(filter.status, { $in: ["scheduled", "publishing"] }); return 4; }
        return { failed: 1, draft: 2 }[filter.status];
    });
    t.mock.method(Account, "countDocuments", async filter => {
        assert.equal(filter.user, user._id);
        assert.equal(filter.status, "connected");
        assert.deepEqual(filter.zernioAccountId, { $type: "string", $ne: "" });
        return 2;
    });
    t.mock.method(Generation, "countDocuments", async filter => { assert.deepEqual(filter, { user: user._id }); return 6; });
    t.mock.method(ActivityLog, "find", filter => {
        assert.deepEqual(filter, { user: user._id });
        return { sort(value) { assert.deepEqual(value, { createdAt: -1 }); return this; }, limit(value) { assert.equal(value, 10); return this; }, async populate() { return [{ description: "Published a post" }]; } };
    });
    const res = response();
    await getDashboard({ user, query: { user: "someone-else" } }, res);
    assert.deepEqual(res.body, { stats: { scheduled: 4, published: 8, failed: 1, connectedAccounts: 2, generations: 6 },
        activities: [{ description: "Published a post" }], firstPost: { connected: true, drafted: true, scheduled: true } });
});

test("dashboard rejects missing authentication and hides database details", async t => {
    const res = response(); await getDashboard({}, res); assert.equal(res.statusCode, 401);
    t.mock.method(Post, "countDocuments", () => { throw new Error("private database connection"); });
    const failed = response(); await getDashboard({ user }, failed);
    assert.equal(failed.statusCode, 500); assert.ok(!failed.body.message.includes("private"));
});

test("sync reconciles missing remote accounts only within the current user's records", async t => {
    const { syncAccounts } = await import("../controllers/socialAuth.controller.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    const { Account } = await import("../models/Accounts.ts");
    t.mock.method(zernio.accounts, "listAccounts", async () => ({ data: { accounts: [] } }));
    const update = t.mock.method(Account, "updateMany", async (filter, values) => {
        assert.equal(filter.user, user._id);
        assert.deepEqual(filter.zernioAccountId, { $type: "string", $nin: [] });
        assert.deepEqual(values, { $set: { status: "disconnected" } });
        return { modifiedCount: 1 };
    });
    const res = response(); await syncAccounts({ user: { ...user, zernioProfileId: "profile-a" } }, res);
    assert.equal(res.statusCode, 200); assert.equal(update.mock.callCount(), 1);
});
test("provider pagination failure does not disconnect or partially replace saved connections", async t => {
    const { syncAccounts } = await import("../controllers/socialAuth.controller.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    t.mock.method(zernio.accounts, "listAccounts", async ({ query }) => {
        if (query.cursor) throw new Error("provider temporarily offline");
        return { data: { accounts: [{ _id: "remote-a", profileId: "profile-a", platform: "twitter" }], pagination: { nextCursor: "page-2" } } };
    });
    const write = t.mock.method(Account, "findOneAndUpdate", async () => { assert.fail("no partial sync"); });
    const disconnect = t.mock.method(Account, "updateMany", async () => { assert.fail("no reconciliation after failed fetch"); });
    const res = response(); await syncAccounts({ user: { ...user, zernioProfileId: "profile-a" } }, res);
    assert.equal(res.statusCode, 502); assert.equal(write.mock.callCount(), 0); assert.equal(disconnect.mock.callCount(), 0);
});
test("sync for a new user returns empty without provisioning a remote profile", async t => {
    const { syncAccounts } = await import("../controllers/socialAuth.controller.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    const create = t.mock.method(zernio.profiles, "createProfile", async () => { assert.fail("sync cannot provision"); });
    const list = t.mock.method(zernio.accounts, "listAccounts", async () => { assert.fail("no profile yet"); });
    const res = response(); await syncAccounts({ user }, res);
    assert.deepEqual(res.body, []); assert.equal(create.mock.callCount(), 0); assert.equal(list.mock.callCount(), 0);
});
test("Instagram scheduling requires media before uploading or saving", async t => {
    t.mock.method(Account, "find", async () => [{ platform: "instagram", zernioAccountId: "provider-instagram" }]);
    const create = t.mock.method(Post, "create", async () => { assert.fail("media required"); });
    const res = response(); await schedulePost({ user, body: { ...body, platforms: ["instagram"] } }, res);
    assert.equal(res.statusCode, 400); assert.match(res.body.message, /require an image or video/);
    assert.equal(create.mock.callCount(), 0);
});
