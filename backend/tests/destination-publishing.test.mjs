import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { post as Post } from "../models/post.model.ts";
import { Account } from "../models/Accounts.ts";
import { ActivityLog } from "../models/Activitylog.ts";
import { reschedulePost, retryDestination } from "../controllers/publishing.controller.ts";

process.env.ZERNIO_API_KEY = "offline-test";
const { default: zernio } = await import("../config/Zernio.ts");
const { publishDestinations } = await import("../services/destinationPublishing.ts");
const user = { _id: new mongoose.Types.ObjectId() };

function response() {
    return { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; } };
}

test("isolates destination claims, publication, and retries by account", async t => {
    const post = new Post({ user: user._id, content: "Main caption", scheduledfor: new Date(0), status: "scheduled", destinations: [
        { accountId: new mongoose.Types.ObjectId(), zernioAccountId: "remote-a", handle: "first", platform: "twitter", content: "Short caption" },
        { accountId: new mongoose.Types.ObjectId(), zernioAccountId: "remote-b", handle: "second", platform: "linkedin", content: "LinkedIn caption" },
    ] });
    const [first, second] = post.destinations;
    const findDestination = id => post.destinations.id(id);
    const snapshot = () => Post.hydrate(post.toObject());
    t.mock.method(Post, "findById", async () => snapshot());
    t.mock.method(Post, "findOneAndUpdate", async (filter, update) => {
        assert.equal(String(filter._id), String(post._id));
        const match = filter.destinations.$elemMatch;
        const target = findDestination(match._id);
        if (target.status !== match.status) return null;
        if (match.status === "failed") assert.equal(filter.user, user._id);
        else assert.ok(filter.scheduledfor.$lte >= post.scheduledfor);
        post.status = update.$set.status;
        target.status = update.$set["destinations.$.status"];
        target.startedAt = update.$set["destinations.$.startedAt"];
        if (update.$unset) target.error = undefined;
        return snapshot();
    });
    t.mock.method(Post, "updateOne", async (filter, update) => {
        const match = filter.destinations.$elemMatch;
        if (filter.destinations.$not) {
            const excluded = filter.destinations.$not.$elemMatch.status;
            if (post.status !== filter.status || post.destinations.some(target => excluded.$in ? excluded.$in.includes(target.status) : target.status !== excluded.$ne)) return { modifiedCount: 0 };
            if (match && !post.destinations.some(target => match.status.$in.includes(target.status))) return { modifiedCount: 0 };
            post.status = update.$set.status;
            return { modifiedCount: 1 };
        }
        const target = findDestination(match._id);
        if (target.status !== match.status || Number(target.startedAt) !== Number(match.startedAt)) return { modifiedCount: 0 };
        for (const [path, value] of Object.entries(update.$set)) target.set(path.split(".").at(-1), value);
        for (const path of Object.keys(update.$unset)) target.set(path.split(".").at(-1), undefined);
        return { modifiedCount: 1 };
    });
    t.mock.method(Account, "exists", async filter => { assert.equal(String(filter.user), String(user._id)); return { _id: filter._id }; });
    t.mock.method(ActivityLog, "create", async value => value);
    const create = t.mock.method(zernio.posts, "createPost", async ({ body, headers }) => {
        assert.equal(body.platforms.length, 1);
        const isFirst = body.platforms[0].accountId === "remote-a";
        assert.equal(body.content, isFirst ? "Short caption" : "LinkedIn caption");
        assert.equal(headers["Idempotency-Key"], `socialsync-post-${post._id}-${isFirst ? first._id : second._id}`);
        return { data: { post: { _id: isFirst ? "provider-one" : "provider-two", status: isFirst ? "published" : "failed" } } };
    });
    const retry = t.mock.method(zernio.posts, "retryPost", async ({ path }) => {
        assert.deepEqual(path, { postId: "provider-two" });
        return { data: { post: { _id: "provider-two", status: "published" } } };
    });
    await Promise.all([publishDestinations(snapshot()), publishDestinations(snapshot())]);
    assert.deepEqual(post.destinations.map(target => target.status), ["published", "failed"]);
    assert.equal(post.status, "failed");
    assert.equal(create.mock.callCount(), 2);
    const alreadyPublished = response();
    await retryDestination({ user, params: { id: String(post._id), destinationId: String(first._id) } }, alreadyPublished);
    assert.equal(alreadyPublished.statusCode, 409);
    const queued = response();
    await retryDestination({ user, params: { id: String(post._id), destinationId: String(second._id) } }, queued);
    assert.equal(queued.statusCode, 200);
    await publishDestinations(snapshot());
    assert.equal(post.status, "published");
    assert.equal(create.mock.callCount(), 2);
    assert.equal(retry.mock.callCount(), 1);
});

test("rescheduling checks ownership, previous time, and the still-queued state atomically", async t => {
    const previous = "2099-04-05T10:00:00.000Z";
    const scheduledFor = "2099-04-06T10:00:00.000Z";
    const id = String(new mongoose.Types.ObjectId());
    const change = t.mock.method(Post, "findOneAndUpdate", async (filter, update) => {
        assert.equal(filter.user, user._id);
        assert.equal(filter._id, id);
        assert.equal(filter.status, "scheduled");
        assert.equal(filter.scheduledfor.$eq.toISOString(), previous);
        assert.ok(filter.scheduledfor.$gt instanceof Date);
        assert.equal(update.$set.scheduledfor.toISOString(), scheduledFor);
        return null;
    });
    const stale = response();
    await reschedulePost({ user, params: { id }, body: { scheduledFor, previousScheduledFor: previous } }, stale);
    assert.equal(stale.statusCode, 409);
    const past = response();
    await reschedulePost({ user, params: { id }, body: { scheduledFor: "2001-01-01", previousScheduledFor: previous } }, past);
    assert.equal(past.statusCode, 400);
    assert.equal(change.mock.callCount(), 1);
});
