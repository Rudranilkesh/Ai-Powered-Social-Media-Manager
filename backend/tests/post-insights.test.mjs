import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { post as Post } from "../models/post.model.ts";
import { Account } from "../models/Accounts.ts";
import { MetaConnection } from "../models/MetaConnection.ts";
import { PostInsights } from "../models/PostInsights.ts";
import { getPostInsights } from "../controllers/postInsights.controller.ts";
import { readDestinationInsights, readLegacyInsights } from "../services/postInsights.ts";
import { readMetaPostInsights } from "../services/metaPostInsights.ts";

const user = { _id: new mongoose.Types.ObjectId() };
const id = String(new mongoose.Types.ObjectId());
const query = value => ({ lean: async () => value, select() { return this; } });
const response = () => ({
    code: 200, headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; },
});

test("unknown and foreign post IDs do not trigger analytics reads", async t => {
    const local = t.mock.method(Post, "findOne", filter => {
        assert.equal(filter._id, id);
        assert.equal(filter.user, user._id);
        assert.deepEqual(filter.$or, [{ status: "published" }, { "destinations.status": "published" }]);
        return query(null);
    });
    const provider = t.mock.method(globalThis, "fetch", async () => assert.fail("No provider call allowed"));
    const res = response();
    await getPostInsights({ user, params: { id: "remote-id" } }, res);
    assert.equal(res.code, 400);
    await getPostInsights({ user, params: { id } }, res);
    assert.equal(res.code, 404);
    assert.equal(local.mock.callCount(), 1);
    assert.equal(provider.mock.callCount(), 0);
});

test("persists mixed-provider metrics using the owned Meta connection and serves them from the owned cache", async t => {
    process.env.ZERNIO_API_KEY = "offline-insights";
    const destinations = ["instagram", "linkedin", "facebook"].map((platform, index) => ({
        _id: "destination-" + index, accountId: new mongoose.Types.ObjectId(), zernioAccountId: "remote-" + index,
        providerPostId: "post-" + index, status: "published", platform, handle: "test-" + index,
    }));
    const [ig, li] = destinations;
    destinations.push({ ...ig, _id: "failed-destination", providerPostId: "failed-post", status: "failed" });
    t.mock.method(Post, "findOne", () => query({ destinations, platforms: destinations.map(item => item.platform), mediaType: "image" }));
    t.mock.method(Account, "find", filter => {
        assert.equal(filter.user, user._id);
        assert.equal(filter.status, "connected");
        return query([ig, li].map(item => ({ _id: item.accountId, zernioAccountId: item.zernioAccountId })));
    });
    t.mock.method(MetaConnection, "findOne", filter => {
        assert.equal(filter.user, user._id);
        assert.equal(filter.status, "connected");
        return query({ pages: [
            { instagramUsername: "other", instagramBusinessAccountId: "9999", pageAccessToken: "foreign" },
            { instagramUsername: ig.handle, instagramBusinessAccountId: "1100", pageAccessToken: "offline-instagram" },
        ] });
    });
    let instagramViews = 15;
    let instagramStatus = 200;
    const provider = t.mock.method(globalThis, "fetch", async (url, options) => {
        if (url.origin === "https://graph.facebook.com") {
            assert.equal(options.headers.Authorization, "Bearer offline-instagram");
            assert.equal(url.searchParams.has("access_token"), false);
            if (url.pathname.endsWith("/1100")) return Response.json({ id: "1100", username: ig.handle });
            if (url.pathname.endsWith("/1100/media")) return Response.json({ data: [
                { id: "2201", permalink: "https://www.instagram.com/p/other/", like_count: 999 },
                { id: "2202", permalink: "https://www.instagram.com/p/test/", like_count: 0 },
            ] });
            assert.ok(url.pathname.endsWith("/2202/insights"));
            if (instagramStatus !== 200) return Response.json({}, { status: instagramStatus });
            return Response.json({ data: [
                { name: "views", values: [{ value: instagramViews }] },
                { name: "shares", total_value: { value: 4 } },
            ] });
        }
        assert.equal(url.origin, "https://zernio.com");
        assert.equal(options.headers.Authorization, "Bearer offline-insights");
        if (url.pathname === `/api/v1/posts/${ig.providerPostId}`) return Response.json({
            post: { _id: ig.providerPostId, platforms: [
                { platform: "instagram", accountId: { _id: ig.zernioAccountId }, status: "published",
                    platformPostId: "2200", platformPostUrl: "https://www.instagram.com/p/test/" },
            ] },
        });
        const platform = url.searchParams.get("platform");
        assert.equal(platform, "linkedin");
        assert.equal(url.searchParams.get("postId"), li.providerPostId);
        assert.equal(url.searchParams.get("accountId"), li.zernioAccountId);
        return Response.json({ analytics: { likes: 999 }, platformAnalytics: [
            { platform, accountId: "other-account", syncStatus: "synced", analytics: { likes: 99 } },
            { platform, accountId: li.zernioAccountId, syncStatus: "synced",
                platformPostUrl: "https://spoof.linkedin.com.example.test/post",
                analytics: { likes: 3, impressions: null, views: instagramViews } },
        ] });
    });
    let saved;
    t.mock.method(PostInsights, "findOne", filter => {
        assert.equal(filter.user, user._id);
        return query(saved && saved.source === filter.source ? saved : null);
    });
    const write = t.mock.method(PostInsights, "updateOne", async (filter, update, options) => {
        assert.deepEqual(filter, { user: user._id, _id: id });
        assert.equal(options.upsert, true);
        const document = new PostInsights({ ...filter, ...update.$set });
        await document.validate();
        saved = document.toObject({ flattenMaps: true });
    });
    const req = { user, params: { id } };
    const first = response();
    const second = response();
    await Promise.all([getPostInsights(req, first), getPostInsights(req, second)]);
    assert.deepEqual(second.body, first.body);
    assert.ok(Number.isFinite(Date.parse(first.body.checkedAt)));
    assert.equal(first.headers["Cache-Control"], "private, no-store");
    assert.deepEqual(first.body.rows.map(row => row.metrics), [{ likes: 0, views: 15, shares: 4 }, { likes: 3 }, undefined, undefined]);
    assert.equal(first.body.rows[0].url, "https://www.instagram.com/p/test/");
    assert.equal(first.body.rows[1].url, undefined);
    assert.equal(first.body.rows[2].status, "disconnected");
    assert.equal(first.body.rows[3].status, "publish_failed");
    assert.equal(first.body.rows[3].providerPostId, undefined);
    assert.doesNotMatch(JSON.stringify(first.body) + saved.source, /offline-instagram/);
    assert.equal(write.mock.callCount(), 1);
    assert.equal(provider.mock.callCount(), 5);
    const cached = response();
    await getPostInsights(req, cached);
    assert.equal(cached.body.rows[0].metrics.likes, 0);
    assert.equal(cached.body.rows[0].metrics.shares, 4);
    assert.equal(cached.body.rows[3].status, "publish_failed");
    assert.equal(provider.mock.callCount(), 5);

    const fresh = { ...req, query: { refresh: "true" } };
    instagramViews = 21;
    const updated = response();
    await getPostInsights(fresh, updated);
    assert.equal(updated.body.rows[0].metrics.views, 21);
    assert.equal(provider.mock.callCount(), 10);

    instagramStatus = 429;
    const limited = response();
    await getPostInsights(fresh, limited);
    assert.equal(limited.body.rows[0].status, "rate_limited");
    assert.equal(limited.body.rows[0].metrics.views, 21);
    const repeated = response();
    await getPostInsights(fresh, repeated);
    assert.equal(repeated.body.checkedAt, limited.body.checkedAt);
    assert.equal(provider.mock.callCount(), 15);
});

test("LinkedIn live stats replace a synced snapshot and only fill pending rows for the matched account", async t => {
    process.env.ZERNIO_API_KEY = "offline-insights";
    const urn = "urn:li:share:123456";
    const target = { id, platform: "linkedin", providerPostId: "provider-post", accountId: "owned-account" };
    let accountId = target.accountId;
    let syncStatus = "synced";
    const provider = t.mock.method(globalThis, "fetch", async url => {
        if (url.pathname.endsWith("/linkedin-post-analytics")) {
            assert.equal(url.pathname, "/api/v1/accounts/owned-account/linkedin-post-analytics");
            assert.equal(url.searchParams.get("urn"), urn);
            return Response.json({
                accountId, platform: "linkedin", postUrn: urn,
                analytics: { impressions: 18, likes: 2, comments: 0, views: 0 },
                lastUpdated: "2026-10-01T16:00:00Z",
            });
        }
        return Response.json({ platformAnalytics: [
            { platform: "linkedin", accountId: "different-account", platformPostId: "urn:li:share:987654", syncStatus: "pending" },
            { platform: "linkedin", accountId: target.accountId, platformPostId: urn, syncStatus, analytics: { impressions: 12 } },
        ] }, { status: syncStatus === "synced" ? 200 : 202 });
    });
    const row = await readDestinationInsights(target, false);
    assert.equal(row.status, "synced");
    assert.deepEqual(row.metrics, { impressions: 18, likes: 2, comments: 0 });
    assert.equal(row.updatedAt, "2026-10-01T16:00:00Z");
    accountId = "different-account";
    syncStatus = "pending";
    const pending = await readDestinationInsights(target, false);
    assert.equal(pending.status, "pending");
    assert.equal(pending.metrics, undefined);
    assert.equal(provider.mock.callCount(), 4);
});

test("provider pending, plan, publication failure and throttling remain distinct", async t => {
    process.env.ZERNIO_API_KEY = "offline-insights";
    for (const [status, expected] of [[202, "pending"], [402, "access_required"], [424, "unavailable"], [429, "rate_limited"]]) {
        const provider = t.mock.method(globalThis, "fetch", async () => Response.json({ analytics: { likes: 0 } }, { status }));
        const row = await readDestinationInsights({ id, platform: "linkedin", providerPostId: "remote", accountId: "account" }, true);
        assert.equal(row.status, expected);
        assert.equal(row.metrics, undefined);
        provider.mock.restore();
    }
});

test("legacy lookups render only matched user accounts for the stored post", async t => {
    process.env.ZERNIO_API_KEY = "offline-insights";
    const provider = t.mock.method(globalThis, "fetch", async url => {
        assert.equal(url.searchParams.get("postId"), "legacy");
        return Response.json({ platformAnalytics: [
            { platform: "linkedin", accountId: "matched", syncStatus: "synced", analytics: { likes: 5 } },
            { platform: "linkedin", accountId: "foreign", syncStatus: "synced", analytics: { likes: 20 } },
        ] });
    });
    const rows = await readLegacyInsights("linkedin", ["matched", "unmatched"].map(accountId => ({
        id: accountId, accountId, platform: "linkedin", providerPostId: "legacy",
    })), false);
    assert.deepEqual(rows.map(row => [row.id, row.metrics]), [["matched", { likes: 5 }]]);
    assert.equal(provider.mock.callCount(), 1);
});

test("legacy Facebook reads use the Page token and only matching published destinations", async t => {
    const previous = process.env.META_FACEBOOK_PAGE_ACCESS_TOKEN;
    t.after(() => {
        if (previous === undefined) delete process.env.META_FACEBOOK_PAGE_ACCESS_TOKEN;
        else process.env.META_FACEBOOK_PAGE_ACCESS_TOKEN = previous;
    });
    process.env.META_FACEBOOK_PAGE_ACCESS_TOKEN = "offline-facebook";
    const target = { id: "page-destination", platform: "facebook", accountId: "page-account", providerPostId: "legacy" };
    let nativePostId = "101_202";
    const provider = t.mock.method(globalThis, "fetch", async (url, options) => {
        if (url.origin === "https://zernio.com") {
            assert.equal(url.pathname, "/api/v1/posts/legacy");
            return Response.json({ post: { _id: "legacy", platforms: [
                { platform: "facebook", accountId: "other-account", status: "published", platformPostId: "101_999" },
                { platform: "facebook", accountId: target.accountId, status: "published", platformPostId: nativePostId },
            ] } });
        }
        assert.equal(url.origin, "https://graph.facebook.com");
        assert.equal(options.headers.Authorization, "Bearer offline-facebook");
        assert.equal(options.redirect, "error");
        if (url.pathname.endsWith("/me")) return Response.json({ id: "101" });
        if (url.pathname.endsWith("/101_202")) return Response.json({
            id: "101_202", reactions: { summary: { total_count: 2 } },
            comments: { summary: { total_count: 0 } }, shares: { count: 3 },
        });
        assert.ok(url.pathname.endsWith("/101_202/insights"));
        return Response.json({ data: [
            { name: "post_media_view", values: [{ value: 13 }] },
            { name: "post_total_media_view_unique", values: [{ value: 9 }] },
        ] });
    });
    const [row] = await readLegacyInsights("facebook", [target], false);
    assert.equal(row.status, "synced");
    assert.deepEqual(row.metrics, { likes: 2, comments: 0, shares: 3, views: 13, reach: 9 });
    const [unmatched] = await readLegacyInsights("facebook", [{ ...target, accountId: "unmatched" }], false);
    assert.equal(unmatched.status, "unavailable");
    nativePostId = "303_202";
    const foreign = await readDestinationInsights(target, false);
    assert.equal(foreign.status, "access_required");
    assert.equal(foreign.metrics, undefined);
    assert.equal(provider.mock.callCount(), 7);
});

test("Instagram with Facebook Login matches the configured owner and retries unsupported media metrics", async t => {
    const keys = ["META_INSTAGRAM_ACCESS_TOKEN", "META_INSTAGRAM_LOGIN", "META_INSTAGRAM_USER_ID"];
    const previous = keys.map(key => process.env[key]);
    t.after(() => keys.forEach((key, index) => {
        if (previous[index] === undefined) delete process.env[key];
        else process.env[key] = previous[index];
    }));
    process.env.META_INSTAGRAM_ACCESS_TOKEN = "offline-facebook-login";
    process.env.META_INSTAGRAM_LOGIN = "facebook";
    process.env.META_INSTAGRAM_USER_ID = "300";
    const row = { id: "instagram-destination", platform: "instagram", handle: "@expected",
        status: "unavailable", url: "https://www.instagram.com/reel/example/" };
    const provider = t.mock.method(globalThis, "fetch", async (url, options) => {
        assert.equal(url.origin, "https://graph.facebook.com");
        assert.equal(options.headers.Authorization, "Bearer offline-facebook-login");
        if (url.pathname.endsWith("/300")) return Response.json({ id: "300", username: "expected" });
        if (url.pathname.endsWith("/300/media")) return Response.json({
            data: [{ id: "400", permalink: "https://www.instagram.com/reel/example/", comments_count: 0 }],
        });
        assert.ok(url.pathname.endsWith("/400/insights"));
        if (url.searchParams.get("metric").includes("shares")) {
            return Response.json({ error: { code: 100 } }, { status: 400 });
        }
        return Response.json({ data: [{ name: "reach", values: [{ value: 17 }] }] });
    });
    const matched = await readMetaPostInsights(row, "999");
    assert.equal(matched.status, "synced");
    assert.deepEqual(matched.metrics, { comments: 0, reach: 17 });
    const wrongOwner = await readMetaPostInsights({ ...row, handle: "@another" }, "999");
    assert.equal(wrongOwner.status, "access_required");
    assert.equal(provider.mock.callCount(), 5);
});
