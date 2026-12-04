import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawnSync } from "node:child_process";
import { Writable } from "node:stream";
import express from "express";
import mongoose from "mongoose";
import { User } from "../models/User.ts";
import { sessionToken } from "./helpers/clerk.mjs";
import { protect } from "../middlewares/auth.middlewares.ts";
import { errorHandler } from "../middlewares/error.middlewares.ts";
import { Account } from "../models/Accounts.ts";
import { ActivityLog } from "../models/Activitylog.ts";

process.env.JWT_SECRET = "backend-review-test-secret-not-for-real-sessions";
process.env.ZERNIO_API_KEY = "backend-review-test-key";
process.env.FRONTEND_URL = "http://localhost:5173";

const id = new mongoose.Types.ObjectId();
const user = { _id: id, id: id.toString(), name: "Test User", email: "test@example.com", zernioProfileId: "profile-a" };
test.beforeEach(t => { t.mock.method(ActivityLog, "create", async data => data); t.mock.method(Account, "updateMany", async () => ({ modifiedCount: 0 })); });

function response() {
    return {
        statusCode: 200,
        body: undefined,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
        send(body) { this.body = body; return this; },
    };
}

test("GET /api/activity is protected and returns the user's activity", async (t) => {
    const { default: activityRouter } = await import("../routes/activityroutes.ts");
    const { ActivityLog } = await import("../models/Activitylog.ts");
    const activity = [{ _id: "activity-test", actionType: "POST_PUBLISHED", description: "Post published", relatedPost: { content: "Coffee launch" } }];
    const find = t.mock.method(ActivityLog, "find", (filter) => {
        assert.deepEqual(filter, { user: id });
        return {
            sort() { return this; },
            limit() { return this; },
            async populate() { return activity; },
        };
    });
    t.mock.method(User, "findOne", () => ({ select: async () => user }));
    const app = express();
    app.use("/api/activity", activityRouter);
    app.use(errorHandler);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port + "/api/activity?user=foreign-user";
    try {
        for (const headers of [{}, { Authorization: "Bearer invalid" }]) {
            const denied = await fetch(url, { headers });
            assert.equal(denied.status, 401);
            await denied.arrayBuffer();
        }
        assert.equal(find.mock.callCount(), 0);
        const result = await fetch(url, { headers: { Authorization: "Bearer " + sessionToken() } });
        assert.equal(result.status, 200);
        assert.deepEqual(await result.json(), activity);
        assert.equal(find.mock.callCount(), 1);
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
});

test("activity controller rejects missing authentication before querying", async (t) => {
    const { getActivity } = await import("../controllers/activityController.ts");
    const { ActivityLog } = await import("../models/Activitylog.ts");
    const find = t.mock.method(ActivityLog, "find", () => { assert.fail("must not query without authentication"); });
    const res = response();
    await getActivity({ query: { user: id.toString() } }, res);
    assert.equal(res.statusCode, 401);
    assert.equal(find.mock.callCount(), 0);
});

test("activity controller returns the current user's newest ten logs with post content", async (t) => {
    const { getActivity } = await import("../controllers/activityController.ts");
    const { ActivityLog } = await import("../models/Activitylog.ts");
    const activity = [{ description: "Post published", relatedPost: { content: "Coffee launch" } }, { description: "Older post removed", relatedPost: null }];
    const steps = [];
    const query = {
        sort(value) { steps.push(["sort", value]); return this; },
        limit(value) { steps.push(["limit", value]); return this; },
        async populate(path, select) { steps.push(["populate", path, select]); return activity; },
    };
    const find = t.mock.method(ActivityLog, "find", (filter) => { assert.deepEqual(filter, { user: id }); return query; });
    const res = response();
    await getActivity({ user, query: { user: "foreign-user", limit: "1000" } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, activity);
    assert.equal(find.mock.callCount(), 1);
    assert.deepEqual(steps, [["sort", { createdAt: -1 }], ["limit", 10], ["populate", "relatedPost", "content"]]);
});

test("activity controller handles database rejection without leaking details", async (t) => {
    const { getActivity } = await import("../controllers/activityController.ts");
    const { ActivityLog } = await import("../models/Activitylog.ts");
    t.mock.method(ActivityLog, "find", () => ({
        sort() { return this; },
        limit() { return this; },
        async populate() { throw new Error("private MongoDB connection details"); },
    }));
    t.mock.method(console, "error", () => {});
    const res = response();
    await getActivity({ user }, res);
    assert.equal(res.statusCode, 500);
    assert.equal(typeof res.body.message, "string");
    assert.ok(!JSON.stringify(res.body).includes("private"));
});

test("account schema accepts connected accounts and rejects unsupported platforms", async () => {
    const { Account } = await import("../models/Accounts.ts");
    const valid = new Account({ user: id, platform: "twitter", handle: "@test" });
    await valid.validate();
    assert.equal(valid.status, "connected");
    await assert.rejects(new Account({ user: id, platform: "unsupported", handle: "@test" }).validate());
});

test("OAuth uses the user's saved profile and a configured callback, never the Origin header", async (t) => {
    const { generateAuthUrl } = await import("../controllers/socialAuth.controller.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    const listed = t.mock.method(zernio.profiles, "listProfiles", async () => ({ data: { profiles: [{ _id: "someone-elses-profile" }] } }));
    t.mock.method(zernio.connect, "getConnectUrl", async (options) => {
        assert.deepEqual(options.path, { platform: "instagram" });
        assert.equal(options.query.profileId, "profile-a");
        assert.equal(options.query.redirect_url, "http://localhost:5173/accounts?connection=complete&connectPlatform=instagram");
        assert.equal(options.query.forceReauth, true);
        return { data: { authUrl: "https://example.com/oauth" } };
    });
    const res = response();
    await generateAuthUrl({ user, params: { platform: "instagram" }, headers: { origin: "https://untrusted.example" } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, { url: "https://example.com/oauth" });
    assert.equal(listed.mock.callCount(), 0);
});

test("OAuth creates and stores a separate profile instead of adopting the first global profile", async (t) => {
    const { generateAuthUrl } = await import("../controllers/socialAuth.controller.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    t.mock.method(zernio.profiles, "listProfiles", async () => ({ data: { profiles: [{ _id: "someone-elses-profile" }] } }));
    t.mock.method(zernio.profiles, "createProfile", async () => ({ data: { profile: { _id: "new-profile" } } }));
    const update = t.mock.method(User, "findByIdAndUpdate", async (userId, values) => {
        assert.equal(userId, id);
        assert.deepEqual(values, { zernioProfileId: "new-profile" });
        return user;
    });
    t.mock.method(zernio.connect, "getConnectUrl", async (options) => {
        assert.equal(options.query.profileId, "new-profile");
        return { data: { authUrl: "https://example.com/oauth" } };
    });
    const res = response();
    await generateAuthUrl({ user: { ...user, zernioProfileId: undefined }, params: { platform: "twitter" }, headers: {} }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(update.mock.callCount(), 1);
});

test("OAuth reconnect refreshes only the specified account owned by this workspace", async t => {
    const { generateAuthUrl } = await import("../controllers/socialAuth.controller.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    const { Account } = await import("../models/Accounts.ts");
    const accountId = "507f1f77bcf86cd799439011";
    let account = { platform: "instagram", zernioAccountId: "remote-instagram" };
    t.mock.method(Account, "findOne", filter => {
        assert.deepEqual(filter, { _id: accountId, user: user._id });
        return { select: () => ({ lean: async () => account }) };
    });
    const connect = t.mock.method(zernio.connect, "getConnectUrl", async options => {
        assert.equal(options.path.platform, "instagram");
        assert.equal(options.query.profileId, user.zernioProfileId);
        assert.equal(options.query.reconnectAccountId, "remote-instagram");
        assert.equal(options.query.forceReauth, true);
        return { data: { authUrl: "https://example.com/oauth" } };
    });
    const req = { user, params: { platform: "instagram" }, query: { accountId } };
    const connected = response();
    await generateAuthUrl(req, connected);
    assert.equal(connected.statusCode, 200);
    account = null;
    const foreign = response();
    await generateAuthUrl(req, foreign);
    assert.equal(foreign.statusCode, 404);
    assert.equal(connect.mock.callCount(), 1);
});

test("unsupported OAuth platforms are rejected before creating profiles", async () => {
    const { generateAuthUrl } = await import("../controllers/socialAuth.controller.ts");
    const res = response();
    await generateAuthUrl({ user, params: { platform: "unsupported" }, headers: {} }, res);
    assert.equal(res.statusCode, 400);
});

test("sync scopes updates to the current user and does not expose stored tokens", async (t) => {
    const { syncAccounts } = await import("../controllers/socialAuth.controller.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    const { Account } = await import("../models/Accounts.ts");
    t.mock.method(zernio.accounts, "listAccounts", async (options) => {
        assert.equal(options.query.profileId, "profile-a");
        return { data: { accounts: [{ _id: "account-a", profileId: "profile-a", platform: "twitter", username: "@test", isActive: false }, { _id: "other-platform", profileId: "profile-a", platform: "tiktok" }] } };
    });
    const update = t.mock.method(Account, "findOneAndUpdate", async (filter, values, options) => {
        assert.deepEqual(filter, { user: id, zernioAccountId: "account-a" });
        assert.equal(values.status, "disconnected");
        assert.equal(options.runValidators, true);
        assert.equal(options.includeResultMetadata, true);
        return { value: { _id: "local-account", ...values, accessToken: "private-access", refreshToken: "private-refresh" }, lastErrorObject: { updatedExisting: true } };
    });
    const res = response();
    await syncAccounts({ user }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(update.mock.callCount(), 1);
    assert.equal(res.body.length, 1);
    assert.equal(res.body[0].accessToken, undefined);
    assert.equal(res.body[0].refreshToken, undefined);
});

test("real HTTP routes reject unauthenticated requests and malformed JSON", async () => {
    const { default: authRouter } = await import("../routes/authRoutes.ts");
    const { default: socialRouter } = await import("../routes/socialAuth.routes.ts");
    const app = express();
    app.use(express.json());
    app.use("/api/auth", authRouter);
    app.use("/api/oauth", socialRouter);
    app.use(errorHandler);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = "http://127.0.0.1:" + server.address().port;
    try {
        assert.equal((await fetch(base + "/api/oauth/sync")).status, 401);
        assert.equal((await fetch(base + "/api/oauth/twitter/url")).status, 401);
        assert.equal((await fetch(base + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" })).status, 400);
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
});

test("configuration errors name a missing variable without revealing credentials", async () => {
    const { getRequiredEnv } = await import("../config/env.ts");
    assert.throws(() => getRequiredEnv("BACKEND_TEST_MISSING_VARIABLE"), /BACKEND_TEST_MISSING_VARIABLE is not configured/);
});

test("database lookup failures return 500 rather than a misleading authentication failure", async (t) => {
    t.mock.method(User, "findOne", () => ({ select: async () => { throw new Error("private database details"); } }));
    const res = response();
    let nextCalls = 0;
    await protect({ headers: { authorization: "Bearer " + sessionToken() } }, res, () => nextCalls++);
    assert.equal(res.statusCode, 500);
    assert.ok(!res.body.message.includes("private"));
    assert.equal(nextCalls, 0);
});

for (const authUrl of ["javascript:alert(1)", "not-a-url"]) {
    test("OAuth rejects unsafe upstream authorization URLs: " + authUrl, async (t) => {
        const { generateAuthUrl } = await import("../controllers/socialAuth.controller.ts");
        const { default: zernio } = await import("../config/Zernio.ts");
        t.mock.method(zernio.connect, "getConnectUrl", async () => ({ data: { authUrl } }));
        const res = response();
        await generateAuthUrl({ user, params: { platform: "twitter" }, headers: {} }, res);
        assert.equal(res.statusCode, 502);
    });
}

test("upstream connection failures produce a safe retryable response", async (t) => {
    const { generateAuthUrl } = await import("../controllers/socialAuth.controller.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    t.mock.method(zernio.connect, "getConnectUrl", async () => { throw new Error("private provider token"); });
    const res = response();
    await generateAuthUrl({ user, params: { platform: "twitter" }, headers: {} }, res);
    assert.equal(res.statusCode, 502);
    assert.ok(!JSON.stringify(res.body).includes("private"));
});

test("sync reads subsequent cursor pages and ignores accounts from another profile", async (t) => {
    const { syncAccounts } = await import("../controllers/socialAuth.controller.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    const { Account } = await import("../models/Accounts.ts");
    const list = t.mock.method(zernio.accounts, "listAccounts", async ({ query }) => ({
        data: {
            accounts: query.cursor ? [{ _id: "foreign", profileId: "other-profile", platform: "twitter" }] : [{ _id: "own", profileId: "profile-a", platform: "twitter", username: "@test", isActive: true }],
            pagination: { nextCursor: query.cursor ? null : "next-page" },
        },
    }));
    const update = t.mock.method(Account, "findOneAndUpdate", async (_filter, values) => ({ value: { _id: "local", ...values }, lastErrorObject: { updatedExisting: true } }));
    const res = response();
    await syncAccounts({ user }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(list.mock.callCount(), 2);
    assert.equal(update.mock.callCount(), 1);
    assert.equal(res.body.length, 1);
});

test("sync fails safely if the provider repeats a pagination cursor", async (t) => {
    const { syncAccounts } = await import("../controllers/socialAuth.controller.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    const list = t.mock.method(zernio.accounts, "listAccounts", async () => ({ data: { accounts: [], pagination: { nextCursor: "same" } } }));
    const res = response();
    await syncAccounts({ user }, res);
    assert.equal(res.statusCode, 502);
    assert.equal(list.mock.callCount(), 2);
});

test("global errors hide server details while preserving client error status and messages", (t) => {
    const logger = t.mock.method(console, "error", () => {});
    const res = response();
    errorHandler({ status: 500, message: "private connection details" }, {}, res, () => {});
    assert.equal(res.statusCode, 500);
    assert.equal(res.body, "Server Error");
    assert.ok(!JSON.stringify(logger.mock.calls).includes("private connection details"));
});

for (const [error, expected] of [[{ status: 400 }, 400], [{ status: 599 }, 599], [{ status: 401, statusCode: 503 }, 401], [{ status: 200, statusCode: 422 }, 422], [{ statusCode: 429 }, 429], [{}, 500], [{ status: "404", statusCode: 409 }, 409], [{ status: 400.5, statusCode: 502 }, 502], [{ status: 399, statusCode: 600 }, 500], [{ status: Infinity, statusCode: NaN }, 500]]) {
    test("global status selection: " + JSON.stringify(error), (t) => {
        t.mock.method(console, "error", () => {});
        const res = response();
        errorHandler({ ...error, message: "outer", response: { data: { message: "nested" } } }, {}, res, () => {});
        assert.equal(res.statusCode, expected);
        assert.equal(res.body, expected >= 500 ? "Server Error" : "nested");
    });
}

test("errors after headers are sent delegate without a second response", () => {
    const error = new Error("already sent");
    let forwarded;
    errorHandler(error, {}, { headersSent: true, status() { assert.fail("must not write again"); } }, (value) => { forwarded = value; });
    assert.equal(forwarded, error);
});

test("accounts have a unique per-user remote-account index", async () => {
    const { Account } = await import("../models/Accounts.ts");
    assert.ok(Account.schema.indexes().some(([keys, options]) => keys.user === 1 && keys.zernioAccountId === 1 && options.unique));
});

for (const [override, expected] of [[{ CLERK_SECRET_KEY: "" }, "CLERK_SECRET_KEY is not configured"], [{ CLERK_PUBLISHABLE_KEY: "" }, "CLERK_PUBLISHABLE_KEY is not configured"], [{ MONGODB_URI: "" }, "MONGODB_URI is not configured"], [{ ZERNIO_API_KEY: "" }, "ZERNIO_API_KEY is not configured"], [{ PORT: "invalid" }, "PORT must be an integer"]]) {
    test("startup fails clearly for invalid configuration: " + Object.keys(override)[0], () => {
        const result = spawnSync(process.execPath, ["--import", "tsx", "server.ts"], {
            cwd: new URL("../", import.meta.url),
            env: { ...process.env, MONGODB_URI: "mongodb://127.0.0.1:1/backend_test", ZERNIO_API_KEY: "review-test-key", JWT_SECRET: "review-test-secret-that-is-at-least-32-bytes", PORT: "5000", ...override },
            encoding: "utf8",
            timeout: 10000,
            windowsHide: true,
        });
        assert.equal(result.status, 1);
        assert.ok(result.stderr.includes(expected), "startup reports the relevant configuration error");
    });
}

test("disconnect validates account IDs before querying the database", async (t) => {
    const { disconnectAccount } = await import("../controllers/account.Controller.ts");
    const { Account } = await import("../models/Accounts.ts");
    const query = t.mock.method(Account, "findOne", async () => null);
    const res = response();
    await disconnectAccount({ user, params: { id: "invalid-id" } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(query.mock.callCount(), 0);
});

test("disconnect rejects missing authentication", async () => {
    const { disconnectAccount } = await import("../controllers/account.Controller.ts");
    const res = response();
    await disconnectAccount({ params: { id: id.toString() } }, res);
    assert.equal(res.statusCode, 401);
});

test("disconnect hides missing or foreign accounts and makes no provider request", async (t) => {
    const { disconnectAccount } = await import("../controllers/account.Controller.ts");
    const { Account } = await import("../models/Accounts.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    t.mock.method(Account, "findOne", async (filter) => {
        assert.deepEqual(filter, { _id: id.toString(), user: id });
        return null;
    });
    const remote = t.mock.method(zernio.accounts, "deleteAccount", async () => { assert.fail("must not disconnect a foreign account"); });
    const remove = t.mock.method(Account, "deleteOne", async () => { assert.fail("must not delete a foreign account"); });
    const res = response();
    await disconnectAccount({ user, params: { id: id.toString() } }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(remote.mock.callCount(), 0);
    assert.equal(remove.mock.callCount(), 0);
});

for (const status of [200, 204, 404]) {
    test("disconnect removes the owned local record after provider status " + status, async (t) => {
        const { disconnectAccount } = await import("../controllers/account.Controller.ts");
        const { Account } = await import("../models/Accounts.ts");
        const { default: zernio } = await import("../config/Zernio.ts");
        const { ZernioApiError } = await import("@zernio/node");
        t.mock.method(Account, "findOne", async () => ({ _id: id, user: id, zernioAccountId: "remote-account" }));
        const order = [];
        t.mock.method(zernio.accounts, "deleteAccount", async (options) => {
            assert.deepEqual(options.path, { accountId: "remote-account" });
            order.push("provider");
            if (status === 404) throw new ZernioApiError("Already disconnected", 404);
            return { response: new globalThis.Response(null, { status }) };
        });
        t.mock.method(Account, "deleteOne", async (filter) => {
            assert.deepEqual(filter, { _id: id, user: id });
            order.push("local");
            return { deletedCount: 1 };
        });
        const res = response();
        await disconnectAccount({ user, params: { id: id.toString() } }, res);
        assert.equal(res.statusCode, 200);
        assert.deepEqual(order, ["provider", "local"]);
        assert.equal(res.body.message, "Account disconnected successfully");
    });
}

for (const failure of ["network", 401, 429, 500]) {
    test("disconnect keeps the local record when the provider fails: " + failure, async (t) => {
        const { disconnectAccount } = await import("../controllers/account.Controller.ts");
        const { Account } = await import("../models/Accounts.ts");
        const { default: zernio } = await import("../config/Zernio.ts");
        const { ZernioApiError } = await import("@zernio/node");
        t.mock.method(Account, "findOne", async () => ({ _id: id, zernioAccountId: "remote-account" }));
        t.mock.method(zernio.accounts, "deleteAccount", async () => {
            if (failure === "network") throw new Error("private provider credential details");
            throw new ZernioApiError("private provider details", failure);
        });
        const remove = t.mock.method(Account, "deleteOne", async () => { assert.fail("must preserve the local record"); });
        const res = response();
        await disconnectAccount({ user, params: { id: id.toString() } }, res);
        assert.equal(res.statusCode, 502);
        assert.equal(remove.mock.callCount(), 0);
        assert.ok(!JSON.stringify(res.body).includes("private"));
    });
}

test("local-only accounts disconnect without a provider call", async (t) => {
    const { disconnectAccount } = await import("../controllers/account.Controller.ts");
    const { Account } = await import("../models/Accounts.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    t.mock.method(Account, "findOne", async () => ({ _id: id, user: id }));
    t.mock.method(Account, "deleteOne", async () => ({ deletedCount: 1 }));
    const remote = t.mock.method(zernio.accounts, "deleteAccount", async () => { assert.fail("local account has no provider connection"); });
    const res = response();
    await disconnectAccount({ user, params: { id: id.toString() } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(remote.mock.callCount(), 0);
});

test("disconnect returns a safe database error", async (t) => {
    const { disconnectAccount } = await import("../controllers/account.Controller.ts");
    const { Account } = await import("../models/Accounts.ts");
    t.mock.method(Account, "findOne", async () => { throw new Error("private database details"); });
    const res = response();
    await disconnectAccount({ user, params: { id: id.toString() } }, res);
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.message, "Server Error");
});

test("installed Zernio SDK sends DELETE and throws a typed provider 404 for cleanup", async () => {
    const { Zernio, ZernioApiError } = await import("@zernio/node");
    const client = new Zernio({ apiKey: "review-test-key", fetch: async (request) => {
        assert.equal(request.method, "DELETE");
        assert.equal(new URL(request.url).pathname, "/api/v1/accounts/remote-account");
        return new globalThis.Response(JSON.stringify({ message: "Not found" }), { status: 404, headers: { "Content-Type": "application/json" } });
    } });
    await assert.rejects(client.accounts.deleteAccount({ path: { accountId: "remote-account" } }), (error) => error instanceof ZernioApiError && error.statusCode === 404);
});

test("DELETE /api/accounts/:id is Clerk-protected and uses the account controller", async (t) => {
    const { default: accountRouter } = await import("../routes/account.routes.ts");
    const { Account } = await import("../models/Accounts.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    t.mock.method(User, "findOne", () => ({ select: async () => user }));
    t.mock.method(Account, "findOne", async (filter) => { assert.equal(filter.user, id); return { _id: id, user: id, zernioAccountId: "remote-account" }; });
    t.mock.method(zernio.accounts, "deleteAccount", async () => ({ response: new globalThis.Response(null, { status: 200 }) }));
    const remove = t.mock.method(Account, "deleteOne", async () => ({ deletedCount: 1 }));
    const app = express();
    app.use("/api/accounts", accountRouter);
    app.use(errorHandler);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port + "/api/accounts/" + id;
    try {
        assert.equal((await fetch(url, { method: "DELETE" })).status, 401);
        assert.equal(remove.mock.callCount(), 0);
        const result = await fetch(url, { method: "DELETE", headers: { Authorization: "Bearer " + sessionToken() } });
        assert.equal(result.status, 200);
        assert.equal(remove.mock.callCount(), 1);
    } finally { await new Promise((resolve) => server.close(resolve)); }
});

test("accounts list owned records and reject manual connections after authentication", async (t) => {
    const { default: accountRouter } = await import("../routes/account.routes.ts");
    const { Account } = await import("../models/Accounts.ts");
    const listed = { _id: id.toString(), user: id.toString(), platform: "twitter", handle: "@test" };
    t.mock.method(User, "findOne", () => ({ select: async () => user }));
    const find = t.mock.method(Account, "find", (filter) => {
        assert.deepEqual(filter, { user: id });
        return { select: async (projection) => {
            assert.equal(projection, "-accessToken -refreshToken");
            return [listed];
        } };
    });
    const create = t.mock.method(Account, "create", async (data) => {
        assert.deepEqual(data, { user: id, platform: "twitter", handle: "@test", avatarUrl: "https://example.com/avatar.png" });
        return listed;
    });
    const app = express();
    app.use(express.json());
    app.use("/api/accounts", accountRouter);
    app.use(errorHandler);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port + "/api/accounts";
    const authorization = "Bearer " + sessionToken();
    try {
        assert.equal((await fetch(url)).status, 401);
        assert.equal((await fetch(url, { method: "POST" })).status, 401);
        assert.equal(find.mock.callCount(), 0);
        assert.equal(create.mock.callCount(), 0);
        const result = await fetch(url, { headers: { Authorization: authorization } });
        assert.equal(result.status, 200);
        assert.deepEqual(await result.json(), [listed]);
        const added = await fetch(url, { method: "POST", headers: { Authorization: authorization, "Content-Type": "application/json" }, body: JSON.stringify({ platform: "twitter", handle: "@test", avatarUrl: "https://example.com/avatar.png", user: "foreign-user", accessToken: "must-ignore" }) });
        assert.equal(added.status, 410);
        assert.match((await added.json()).message, /authorization flow/);
        assert.equal(create.mock.callCount(), 0);
    } finally { await new Promise((resolve) => server.close(resolve)); }
});

test("account handler errors do not expose database details", async (t) => {
    const { getAccounts } = await import("../controllers/account.Controller.ts");
    const { Account } = await import("../models/Accounts.ts");
    t.mock.method(Account, "find", () => { throw new Error("private account details"); });
    t.mock.method(Account, "create", async () => { throw new Error("private account details"); });
    for (const handler of [getAccounts]) {
        const res = response();
        await handler({ user, body: { platform: "twitter", handle: "@test" } }, res);
        assert.equal(res.statusCode, 500);
        assert.equal(res.body.message, "Server Error");
    }
});

const pollinationsTestKey = "sk_pollinations_test_key";
const generatedImageUrl = "https://media.pollinations.ai/" + "a".repeat(64);
const generatedImageData = "data:image/png;base64,iVBORw==";
const persistedImageUrl = "https://res.cloudinary.com/test/image/upload/ai-generations/coffee.png";

function setGenerationEnv(t, name, value) {
    const previous = process.env[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
    t.after(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
}

async function mockGeminiText(t, text) {
    setGenerationEnv(t, "GEMINI_API_KEY", "gemini-test-key");
    const { GoogleGenAI } = await import("@google/genai");
    const client = new GoogleGenAI({ apiKey: "gemini-test-key" });
    return t.mock.method(Object.getPrototypeOf(client.interactions), "create", async () => ({ output_text: text }));
}

async function mockGenerationCreate(t) {
    const { Generation } = await import("../models/Generations.ts");
    return t.mock.method(Generation, "create", async (data) => ({ toObject: () => ({ _id: "generation-test", ...data }) }));
}

async function mockCloudinaryUpload(t, implementation = async () => ({ secure_url: persistedImageUrl })) {
    setGenerationEnv(t, "CLOUDINARY_CLOUD_NAME", new URL(persistedImageUrl).pathname.split("/")[1]);
    const { cloudinary } = await import("../config/cloudinary.ts");
    return t.mock.method(cloudinary.uploader, "upload", implementation);
}

function pollinationsImageResponse(link = generatedImageUrl, type = "image/png") {
    return new globalThis.Response(new Uint8Array([137, 80, 78, 71]), { headers: { "Content-Type": type, ...(link ? { Link: `<${link}>; rel="enclosure"` } : {}) } });
}

test("Pollinations image requests use the documented endpoint, fixed model, and server-only header", async (t) => {
    setGenerationEnv(t, "Polination_API_KEY", pollinationsTestKey);
    const { generatePollinationsImage } = await import("../services/pollinations.service.ts");
    const deadline = t.mock.method(AbortSignal, "timeout", (milliseconds) => {
        assert.equal(milliseconds, 100000);
        return new AbortController().signal;
    });
    const prompt = "Coffee / beans? red & cream #1";
    const request = t.mock.method(globalThis, "fetch", async (input, options) => {
        const url = new URL(input);
        assert.equal(url.origin, "https://gen.pollinations.ai");
        assert.equal(decodeURIComponent(url.pathname.slice("/image/".length)), prompt);
        assert.equal(url.searchParams.get("model"), "tongyi-mai/z-image-turbo");
        assert.equal(url.searchParams.get("width"), "1024");
        assert.equal(url.searchParams.get("height"), "1024");
        assert.equal(url.searchParams.get("seed"), "0");
        for (const unsupported of ["quality", "quantity", "prompt_enhance", "public"]) {
            assert.equal(url.searchParams.has(unsupported), false);
        }
        assert.equal(url.searchParams.has("key"), false);
        assert.equal(options.method, "GET");
        assert.equal(options.headers.Authorization, "Bearer " + pollinationsTestKey);
        assert.ok(options.signal instanceof AbortSignal);
        return pollinationsImageResponse();
    });
    assert.equal(await generatePollinationsImage(prompt), generatedImageData);
    assert.equal(request.mock.callCount(), 1);
    assert.equal(deadline.mock.callCount(), 1);
});

for (const status of [401, 402, 403, 429, 500]) {
    test("Pollinations handles unsuccessful image responses: " + status, async (t) => {
        setGenerationEnv(t, "Polination_API_KEY", pollinationsTestKey);
        const { generatePollinationsImage } = await import("../services/pollinations.service.ts");
        const request = t.mock.method(globalThis, "fetch", async () => new globalThis.Response("private upstream details", { status }));
        await assert.rejects(generatePollinationsImage("Coffee beans"), new RegExp(String(status)));
        assert.equal(request.mock.callCount(), 1);
    });
}

for (const key of [undefined, "pk_app_key"]) {
    test("Pollinations requires a configured secret key before making a request: " + (key ? "app key" : "missing key"), async (t) => {
        setGenerationEnv(t, "Polination_API_KEY", key);
        const { generatePollinationsImage } = await import("../services/pollinations.service.ts");
        const request = t.mock.method(globalThis, "fetch", async () => { assert.fail("must not send an unauthenticated generation request"); });
        await assert.rejects(generatePollinationsImage("Coffee beans"));
        assert.equal(request.mock.callCount(), 0);
    });
}

for (const link of ["https://untrusted.example/image.png", generatedImageUrl + "?key=" + pollinationsTestKey, "https://media.pollinations.ai/" + pollinationsTestKey, undefined]) {
    test("Pollinations uploads bytes without using missing or untrusted provider links: " + (link ? "invalid link" : "missing link"), async (t) => {
        setGenerationEnv(t, "Polination_API_KEY", pollinationsTestKey);
        const { generatePollinationsImage } = await import("../services/pollinations.service.ts");
        t.mock.method(globalThis, "fetch", async () => pollinationsImageResponse(link || ""));
        assert.equal(await generatePollinationsImage("Coffee beans"), generatedImageData);
    });
}

test("Pollinations rejects non-image responses and propagates request timeouts", async (t) => {
    setGenerationEnv(t, "Polination_API_KEY", pollinationsTestKey);
    const { generatePollinationsImage } = await import("../services/pollinations.service.ts");
    const request = t.mock.method(globalThis, "fetch", async () => pollinationsImageResponse(generatedImageUrl, "application/json"));
    await assert.rejects(generatePollinationsImage("Coffee beans"));
    request.mock.mockImplementation(async () => { throw new DOMException("Timed out", "TimeoutError"); });
    await assert.rejects(generatePollinationsImage("Coffee beans"), { name: "TimeoutError" });
    assert.equal(request.mock.callCount(), 2);
});

test("text-only generation saves Gemini output without calling Pollinations", async (t) => {
    const { generatePost } = await import("../controllers/post.controller.ts");
    const text = await mockGeminiText(t, JSON.stringify({ content: "Fresh coffee #coffee", imagePrompt: "Roasted coffee beans" }, null, 2));
    const create = await mockGenerationCreate(t);
    const upload = await mockCloudinaryUpload(t, async () => { assert.fail("image upload is disabled"); });
    const image = t.mock.method(globalThis, "fetch", async () => { assert.fail("image generation is disabled"); });
    const res = response();
    await generatePost({ user, body: { prompt: "Coffee launch", tone: "Professional", generateImage: false, user: "foreign-user" } }, res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.content, "Fresh coffee #coffee");
    assert.equal(res.body.mediaUrl, "");
    assert.equal(create.mock.calls[0].arguments[0].user, id);
    assert.equal(text.mock.calls[0].arguments[0].model, "gemini-3.5-flash-lite");
    assert.deepEqual(JSON.parse(text.mock.calls[0].arguments[0].input), { brief: "Coffee launch", tone: "Professional" });
    assert.match(text.mock.calls[0].arguments[0].system_instruction, /source material/);
    assert.equal(text.mock.calls[0].arguments[0].tools, undefined);
    assert.equal(image.mock.callCount(), 0);
    assert.equal(upload.mock.callCount(), 0);
});

test("generation persists the Pollinations image in Cloudinary before saving its secure URL", async (t) => {
    setGenerationEnv(t, "Polination_API_KEY", pollinationsTestKey);
    const { generatePost } = await import("../controllers/post.controller.ts");
    await mockGeminiText(t, JSON.stringify({ content: "Fresh coffee #coffee", imagePrompt: "Red cup of coffee" }, null, 2));
    const create = await mockGenerationCreate(t);
    const upload = await mockCloudinaryUpload(t, async (source, options) => {
        assert.equal(source, generatedImageData);
        assert.equal(options.folder, "ai-generations");
        assert.equal(create.mock.callCount(), 0);
        return { secure_url: persistedImageUrl };
    });
    t.mock.method(globalThis, "fetch", async (input) => {
        assert.match(decodeURIComponent(new URL(input).pathname.slice("/image/".length)), /Coffee launch$/);
        return pollinationsImageResponse();
    });
    const res = response();
    await generatePost({ user, body: { prompt: "Coffee launch", tone: "Creative", generateImage: true } }, res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.mediaUrl, persistedImageUrl);
    assert.equal(res.body.mediaType, "image");
    assert.equal(upload.mock.callCount(), 1);
    assert.equal(create.mock.calls[0].arguments[0].mediaUrl, persistedImageUrl);
    assert.equal(create.mock.calls[0].arguments[0].content, "Fresh coffee #coffee");
    assert.equal(res.body.imageWarning, undefined);
    assert.ok(!JSON.stringify(res.body).includes(pollinationsTestKey));
});

test("image quota failures still save and return the Gemini text with a warning", async (t) => {
    setGenerationEnv(t, "Polination_API_KEY", pollinationsTestKey);
    const { generatePost } = await import("../controllers/post.controller.ts");
    await mockGeminiText(t, JSON.stringify({ content: "Fresh coffee", imagePrompt: "Coffee beans" }));
    await mockGenerationCreate(t);
    const upload = await mockCloudinaryUpload(t, async () => { assert.fail("no image is available to upload"); });
    t.mock.method(console, "warn", () => {});
    t.mock.method(globalThis, "fetch", async () => new globalThis.Response("private provider details", { status: 402 }));
    const res = response();
    await generatePost({ user, body: { prompt: "Coffee", generateImage: true } }, res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.content, "Fresh coffee");
    assert.equal(res.body.mediaUrl, "");
    assert.equal(typeof res.body.imageWarning, "string");
    assert.ok(!JSON.stringify(res.body).includes("private provider details"));
    assert.equal(upload.mock.callCount(), 0);
});

for (const failure of ["upload error", "missing secure URL"]) {
    test("Cloudinary " + failure + " saves text without persisting the temporary image URL", async (t) => {
        setGenerationEnv(t, "Polination_API_KEY", pollinationsTestKey);
        const { generatePost } = await import("../controllers/post.controller.ts");
        await mockGeminiText(t, JSON.stringify({ content: "Fresh coffee", imagePrompt: "Coffee beans" }));
        const create = await mockGenerationCreate(t);
        const upload = await mockCloudinaryUpload(t, async () => {
            if (failure === "upload error") throw new Error("private Cloudinary credential details");
            return { secure_url: "" };
        });
        t.mock.method(globalThis, "fetch", async () => pollinationsImageResponse());
        t.mock.method(console, "warn", () => {});
        const res = response();
        await generatePost({ user, body: { prompt: "Coffee", generateImage: true } }, res);
        assert.equal(res.statusCode, 201);
        assert.equal(res.body.content, "Fresh coffee");
        assert.equal(create.mock.calls[0].arguments[0].mediaUrl, "");
        assert.equal(create.mock.calls[0].arguments[0].mediaType, undefined);
        assert.equal(typeof res.body.imageWarning, "string");
        assert.equal(upload.mock.callCount(), 1);
        assert.ok(!JSON.stringify(res.body).includes(generatedImageUrl));
        assert.ok(!JSON.stringify(res.body).includes("private Cloudinary"));
    });
}

test("plain Gemini text falls back to the original prompt for image generation", async (t) => {
    setGenerationEnv(t, "Polination_API_KEY", pollinationsTestKey);
    const { generatePost } = await import("../controllers/post.controller.ts");
    await mockGeminiText(t, "Fresh coffee #coffee");
    await mockGenerationCreate(t);
    await mockCloudinaryUpload(t);
    t.mock.method(globalThis, "fetch", async input => { assert.match(decodeURIComponent(new URL(input).pathname.slice("/image/".length)), /Coffee launch$/); return pollinationsImageResponse(); });
    const res = response();
    await generatePost({ user, body: { prompt: "Coffee launch", generateImage: true } }, res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.content, "Fresh coffee #coffee");
    assert.equal(res.body.mediaUrl, persistedImageUrl);
});

for (const body of [undefined, {}, { prompt: " " }, { prompt: { $ne: null } }, { prompt: "Coffee", generateImage: "false" }]) {
    test("generation rejects invalid input before provider calls: " + JSON.stringify(body), async (t) => {
        const { generatePost } = await import("../controllers/post.controller.ts");
        const text = await mockGeminiText(t, "must not run");
        const res = response();
        await generatePost({ user, body }, res);
        assert.equal(res.statusCode, 400);
        assert.equal(text.mock.callCount(), 0);
    });
}

test("generation rejects unauthenticated requests and empty Gemini output", async (t) => {
    const { generatePost } = await import("../controllers/post.controller.ts");
    await mockGeminiText(t, "");
    const create = await mockGenerationCreate(t);
    const unauthorized = response();
    await generatePost({ body: { prompt: "Coffee" } }, unauthorized);
    assert.equal(unauthorized.statusCode, 401);
    const res = response();
    await generatePost({ user, body: { prompt: "Coffee" } }, res);
    assert.equal(res.statusCode, 502);
    assert.equal(create.mock.callCount(), 0);
});

test("generation errors return a safe response instead of leaving a request open", async (t) => {
    const { generatePost } = await import("../controllers/post.controller.ts");
    const text = await mockGeminiText(t, "Fresh coffee");
    text.mock.mockImplementation(async () => { throw new Error("private Gemini credential details"); });
    const res = response();
    await generatePost({ user, body: { prompt: "Coffee" } }, res);
    assert.equal(res.statusCode, 500);
    assert.ok(!JSON.stringify(res.body).includes("private"));
});

test("generation and scheduled posts register separate Mongoose models", async () => {
    const { Generation } = await import("../models/Generations.ts");
    const { post } = await import("../models/post.model.ts");
    assert.equal(Generation.modelName, "Generation");
    assert.equal(post.modelName, "Post");
});

test("POST /api/posts/generate is protected and returns a saved generation", async (t) => {
    const { default: postRouter } = await import("../routes/postRoutes.ts");
    await mockGeminiText(t, JSON.stringify({ content: "Fresh coffee", imagePrompt: "Coffee beans" }));
    const create = await mockGenerationCreate(t);
    t.mock.method(User, "findOne", () => ({ select: async () => user }));
    const app = express();
    app.use(express.json());
    app.use("/api/posts", postRouter);
    app.use(errorHandler);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port + "/api/posts/generate";
    try {
        assert.equal((await fetch(url, { method: "POST" })).status, 401);
        const result = await fetch(url, { method: "POST", headers: { Authorization: "Bearer " + sessionToken(), "Content-Type": "application/json" }, body: JSON.stringify({ prompt: "Coffee launch", generateImage: false }) });
        assert.equal(result.status, 201);
        assert.equal((await result.json()).content, "Fresh coffee");
        assert.equal(create.mock.callCount(), 1);
    } finally { await new Promise((resolve) => server.close(resolve)); }
});

async function postApi(t) {
    setGenerationEnv(t, "CLOUDINARY_CLOUD_NAME", new URL(persistedImageUrl).pathname.split("/")[1]);
    const { limitPostWrites } = await import("../middlewares/providerLimits.ts");
    t.after(() => limitPostWrites.resetKey(id.toString()));
    const { default: postRouter } = await import("../routes/postRoutes.ts");
    const { post: Post } = await import("../models/post.model.ts");
    const { cloudinary } = await import("../config/cloudinary.ts");
    const { Account } = await import("../models/Accounts.ts");
    t.mock.method(Account, "find", async filter => {
        assert.equal(filter.user, id);
        assert.equal(filter.status, "connected");
        return [{ _id: new mongoose.Types.ObjectId(), platform: "twitter", zernioAccountId: "provider-twitter", handle: "@coffee" }];
    });
    t.mock.method(User, "findOne", () => ({ select: async () => user }));
    const create = t.mock.method(Post, "create", async (data) => {
        await new Post(data).validate();
        return { _id: "scheduled-post-test", ...data };
    });
    const upload = t.mock.method(cloudinary.uploader, "upload_stream", () => { assert.fail("unexpected Cloudinary upload"); });
    const app = express();
    app.use(express.json());
    app.use("/api/posts", postRouter);
    app.use(errorHandler);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise((resolve) => server.close(resolve)));
    return {
        url: "http://127.0.0.1:" + server.address().port + "/api/posts",
        headers: { Authorization: "Bearer " + sessionToken() },
        create, upload, Post,
    };
}

function scheduleFields(overrides = {}) {
    return { content: "Coffee launch", platforms: ["twitter"], scheduledFor: new Date(Date.now() + 3600000).toISOString(), ...overrides };
}

function scheduleForm(fields = scheduleFields(), type = "image/png", bytes = new Uint8Array([137, 80, 78, 71]), field = "media") {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.set(key, typeof value === "string" ? value : JSON.stringify(value));
    form.append(field, new Blob([bytes], { type }), "upload.bin");
    return form;
}

function mockUploadStream(upload, result = { secure_url: persistedImageUrl, resource_type: "image" }, failure) {
    const chunks = [];
    upload.mock.mockImplementation((_options, done) => new Writable({
        write(chunk, _encoding, next) { chunks.push(Buffer.from(chunk)); next(); },
        final(next) { done(failure, result); next(); },
    }));
    return chunks;
}

test("post routes require authentication before processing uploads", async (t) => {
    const api = await postApi(t);
    for (const [method, path] of [["GET", ""], ["GET", "/generations"], ["GET", "/one/insights"], ["POST", ""], ["POST", "/generate"], ["GET", "/media"], ["POST", "/media"], ["POST", "/drafts"], ["PATCH", "/drafts/one"], ["POST", "/drafts/one/schedule"], ["POST", "/rewrite"], ["PATCH", "/one/schedule"], ["POST", "/one/destinations/two/retry"]]) {
        const result = await fetch(api.url + path, { method, ...(method === "POST" ? { body: scheduleForm(scheduleFields(), "text/plain") } : {}) });
        assert.equal(result.status, 401);
        await result.arrayBuffer();
    }
    assert.equal(api.create.mock.callCount(), 0);
    assert.equal(api.upload.mock.callCount(), 0);
});

test("generation and rewrite share one AI budget per authenticated user", async t => {
    const { limitAiRequests } = await import("../middlewares/providerLimits.ts");
    const app = express();
    const actor = new mongoose.Types.ObjectId();
    const secondActor = new mongoose.Types.ObjectId();
    const handler = t.mock.fn((_req, res) => res.sendStatus(204));
    app.post(["/generate", "/rewrite"], (req, _res, next) => {
        req.user = { _id: req.headers["x-test-actor"] === "second" ? secondActor : actor };
        next();
    }, limitAiRequests, handler);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise(resolve => server.close(resolve)));
    const base = "http://127.0.0.1:" + server.address().port;
    for (let index = 0; index < 8; index++) {
        const result = await fetch(base + (index % 2 ? "/rewrite" : "/generate"), { method: "POST" });
        assert.equal(result.status, 204);
    }
    const limited = await fetch(base + "/generate", { method: "POST" });
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get("retry-after")) > 0);
    await limited.arrayBuffer();
    assert.equal(handler.mock.callCount(), 8);
    const independent = await fetch(base + "/rewrite", { method: "POST", headers: { "x-test-actor": "second" } });
    assert.equal(independent.status, 204);
});

test("post routes list only the current user's posts and generations", async (t) => {
    const api = await postApi(t);
    const { Generation } = await import("../models/Generations.ts");
    t.mock.method(api.Post, "find", async (filter) => { assert.deepEqual(filter, { user: id }); return [{ content: "Scheduled coffee" }]; });
    t.mock.method(Generation, "find", (filter) => {
        assert.deepEqual(filter, { user: id });
        return { sort: async (order) => { assert.deepEqual(order, { createdAt: -1 }); return [{ content: "Generated coffee" }]; } };
    });
    for (const [path, expected] of [["", "Scheduled coffee"], ["/generations", "Generated coffee"]]) {
        const result = await fetch(api.url + path + "?user=foreign-user", { headers: api.headers });
        assert.equal(result.status, 200);
        assert.equal((await result.json())[0].content, expected);
    }
});

test("post route saves a text-only schedule with its date and authenticated owner", async (t) => {
    const api = await postApi(t);
    const fields = scheduleFields({ user: "foreign-user" });
    const result = await fetch(api.url, { method: "POST", headers: { ...api.headers, "Content-Type": "application/json" }, body: JSON.stringify(fields) });
    assert.equal(result.status, 201);
    const saved = await result.json();
    assert.equal(saved.user, id.toString());
    assert.equal(saved.status, "scheduled");
    assert.equal(saved.scheduledfor, fields.scheduledFor);
    assert.equal(saved.destinations[0].zernioAccountId, "provider-twitter");
    assert.equal(api.create.mock.calls[0].arguments[0].user, id);
    assert.equal(api.upload.mock.callCount(), 0);
});

test("post route reuses an owned generation image without uploading it again", async (t) => {
    const api = await postApi(t);
    const { Generation } = await import("../models/Generations.ts");
    t.mock.method(Generation, "exists", async filter => {
        assert.deepEqual(filter, { user: id, mediaUrl: persistedImageUrl, mediaType: "image" });
        return { _id: id };
    });
    const result = await fetch(api.url, { method: "POST", headers: { ...api.headers, "Content-Type": "application/json" }, body: JSON.stringify(scheduleFields({ mediaUrl: persistedImageUrl, mediaType: "image" })) });
    assert.equal(result.status, 201);
    assert.equal((await result.json()).mediaUrl, persistedImageUrl);
    assert.equal(api.upload.mock.callCount(), 0);
});

test("post route rejects third-party attachments and managed attachments outside the user's library", async t => {
    const api = await postApi(t);
    const { Generation } = await import("../models/Generations.ts");
    const { MediaAsset } = await import("../models/MediaAsset.ts");
    const generations = t.mock.method(Generation, "exists", async () => null);
    t.mock.method(MediaAsset, "exists", async () => null);
    for (const mediaUrl of ["https://example.test/photo.jpg", persistedImageUrl]) {
        const result = await fetch(api.url, { method: "POST", headers: { ...api.headers, "Content-Type": "application/json" },
            body: JSON.stringify(scheduleFields({ mediaUrl, mediaType: "image" })) });
        assert.equal(result.status, 400);
        await result.arrayBuffer();
    }
    assert.equal(generations.mock.callCount(), 1);
    assert.equal(api.create.mock.callCount(), 0);
    assert.equal(api.upload.mock.callCount(), 0);
});

for (const [mime, mediaType] of [["image/png", "image"], ["video/mp4", "video"]]) {
    test("post route uploads " + mediaType + " from memory before saving the post", async (t) => {
        const api = await postApi(t);
        const mediaUrl = mediaType === "video" ? persistedImageUrl.replace("/image/upload/", "/video/upload/").replace(/\.[^/.]+$/, ".mp4") : persistedImageUrl;
        const chunks = mockUploadStream(api.upload, { secure_url: mediaUrl, resource_type: mediaType });
        const fields = scheduleFields();
        const result = await fetch(api.url, { method: "POST", headers: api.headers, body: scheduleForm(fields, mime) });
        assert.equal(result.status, 201);
        const saved = await result.json();
        assert.equal(saved.mediaUrl, mediaUrl);
        assert.equal(saved.mediaType, mediaType);
        assert.equal(saved.scheduledfor, fields.scheduledFor);
        assert.deepEqual(Buffer.concat(chunks), Buffer.from([137, 80, 78, 71]));
        assert.equal(api.upload.mock.calls[0].arguments[0].resource_type, "auto");
        assert.equal(api.upload.mock.calls[0].arguments[0].folder, "SocialSyncAI");
        assert.equal(api.upload.mock.callCount(), 1);
        assert.equal(api.create.mock.calls[0].arguments[0].mediaUrl, mediaUrl);
    });
}

for (const invalid of [{ content: " " }, { platforms: [] }, { platforms: ["unknown"] }, { platforms: {} }, { scheduledFor: "invalid" }, { scheduledFor: "2000-01-01T00:00:00Z" }, { status: "published" }, { content: "x".repeat(281) }, { mediaUrl: "javascript:alert(1)", mediaType: "image" }, { mediaUrl: persistedImageUrl, mediaType: "audio" }]) {
    test("post route rejects invalid scheduling fields: " + JSON.stringify(invalid), async (t) => {
        const api = await postApi(t);
        const result = await fetch(api.url, { method: "POST", headers: { ...api.headers, "Content-Type": "application/json" }, body: JSON.stringify(scheduleFields(invalid)) });
        assert.equal(result.status, 400);
        await result.arrayBuffer();
        assert.equal(api.create.mock.callCount(), 0);
        assert.equal(api.upload.mock.callCount(), 0);
    });
}

test("post route validates multipart scheduling fields before Cloudinary is called", async (t) => {
    const api = await postApi(t);
    const result = await fetch(api.url, { method: "POST", headers: api.headers, body: scheduleForm(scheduleFields({ scheduledFor: "invalid" })) });
    assert.equal(result.status, 400);
    await result.arrayBuffer();
    assert.equal(api.upload.mock.callCount(), 0);
    assert.equal(api.create.mock.callCount(), 0);
});

for (const [kind, status] of [["unsupported type", 415], ["unexpected field", 400], ["multiple files", 400], ["oversized file", 413]]) {
    test("post route rejects " + kind + " without reaching Cloudinary or MongoDB", async (t) => {
        const api = await postApi(t);
        const form = scheduleForm(scheduleFields(), kind === "unsupported type" ? "text/plain" : "image/png", kind === "oversized file" ? new Uint8Array(10 * 1024 * 1024 + 1) : undefined, kind === "unexpected field" ? "attachment" : "media");
        if (kind === "multiple files") form.append("media", new Blob(["second"], { type: "image/png" }), "second.png");
        const result = await fetch(api.url, { method: "POST", headers: api.headers, body: form });
        assert.equal(result.status, status);
        await result.arrayBuffer();
        assert.equal(api.upload.mock.callCount(), 0);
        assert.equal(api.create.mock.callCount(), 0);
    });
}

test("post route does not save a post when its Cloudinary upload fails", async (t) => {
    const api = await postApi(t);
    mockUploadStream(api.upload, undefined, new Error("private Cloudinary credentials"));
    const result = await fetch(api.url, { method: "POST", headers: api.headers, body: scheduleForm() });
    assert.equal(result.status, 500);
    assert.ok(!(await result.text()).includes("private"));
    assert.equal(api.create.mock.callCount(), 0);
});

test("post route reports database failures without exposing their details", async (t) => {
    const api = await postApi(t);
    api.create.mock.mockImplementation(async () => { throw new Error("private MongoDB details"); });
    const result = await fetch(api.url, { method: "POST", headers: { ...api.headers, "Content-Type": "application/json" }, body: JSON.stringify(scheduleFields()) });
    assert.equal(result.status, 500);
    assert.ok(!(await result.text()).includes("private"));
});

for (const path of ["", "/generations"]) {
    test("post route hides database errors while listing " + (path || "posts"), async (t) => {
        const api = await postApi(t);
        const { Generation } = await import("../models/Generations.ts");
        t.mock.method(path ? Generation : api.Post, "find", () => { throw new Error("private MongoDB details"); });
        const result = await fetch(api.url + path, { headers: api.headers });
        assert.equal(result.status, 500);
        assert.ok(!(await result.text()).includes("private"));
    });
}

for (const kind of ["empty", "declared oversized", "streamed oversized"]) {
    test("Pollinations rejects " + kind + " image data", async t => {
        setGenerationEnv(t, "Polination_API_KEY", pollinationsTestKey);
        const { generatePollinationsImage } = await import("../services/pollinations.service.ts");
        t.mock.method(globalThis, "fetch", async () => new globalThis.Response(
            kind === "empty" ? null : new Uint8Array(kind === "streamed oversized" ? 10 * 1024 * 1024 + 1 : 4),
            { headers: { "Content-Type": "image/png", ...(kind === "declared oversized" ? { "Content-Length": String(10 * 1024 * 1024 + 1) } : {}) } },
        ));
        await assert.rejects(generatePollinationsImage("Coffee beans"), /image data|10 MB/);
    });
}

test("OAuth reports an inaccessible saved profile without accepting another workspace", async t => {
    const { generateAuthUrl } = await import("../controllers/socialAuth.controller.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    const request = t.mock.method(zernio.connect, "getConnectUrl", async () => {
        throw Object.assign(new Error("Private profile details"), { statusCode: 404 });
    });
    const list = t.mock.method(zernio.profiles, "listProfiles", async ({ query }) => {
        assert.equal(query.externalId, String(id));
        return { data: { profiles: [{ _id: "foreign-profile", externalId: "foreign-user" }] } };
    });
    const create = t.mock.method(zernio.profiles, "createProfile", async () => assert.fail("Unexpected remote profile creation"));
    const update = t.mock.method(User, "updateOne", async () => assert.fail("Unexpected profile reassignment"));
    const res = response();
    await generateAuthUrl({ user, params: { platform: "instagram" } }, res);
    assert.equal(res.statusCode, 409);
    assert.equal(res.body.code, "ZERNIO_PROFILE_UNAVAILABLE");
    assert.match(res.body.message, /check that the backend API key/i);
    assert.ok(!JSON.stringify(res.body).includes("Private"));
    assert.equal(request.mock.callCount(), 1);
    assert.equal(list.mock.callCount(), 1);
    assert.equal(create.mock.callCount(), 0);
    assert.equal(update.mock.callCount(), 0);
});

test("OAuth recovers only an accessible profile linked to the same local user", async t => {
    const { generateAuthUrl } = await import("../controllers/socialAuth.controller.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    t.mock.method(zernio.profiles, "listProfiles", async () => ({ data: { profiles: [
        { _id: "foreign-profile", externalId: "foreign-user" }, { _id: "replacement", externalId: String(id) },
    ] } }));
    const request = t.mock.method(zernio.connect, "getConnectUrl", async ({ query }) => {
        if (query.profileId === "profile-a") throw Object.assign(new Error("Profile not found"), { statusCode: 404 });
        assert.equal(query.profileId, "replacement");
        return { data: { authUrl: "https://example.com/oauth" } };
    });
    const update = t.mock.method(User, "updateOne", async (filter, changes) => {
        assert.deepEqual(filter, { _id: id, zernioProfileId: "profile-a" });
        assert.deepEqual(changes, { $set: { zernioProfileId: "replacement" } });
        return { matchedCount: 1 };
    });
    const res = response();
    await generateAuthUrl({ user, params: { platform: "instagram" } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, { url: "https://example.com/oauth" });
    assert.equal(update.mock.callCount(), 1);
    assert.equal(request.mock.callCount(), 2);
});

test("sync reports an inaccessible profile and preserves saved account records", async t => {
    const { syncAccounts } = await import("../controllers/socialAuth.controller.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    const { Account } = await import("../models/Accounts.ts");
    t.mock.method(zernio.accounts, "listAccounts", async () => { throw Object.assign(new Error("Profile not found"), { statusCode: 404 }); });
    const reconcile = t.mock.method(Account, "updateMany", async () => assert.fail("Account list was not verified"));
    const res = response();
    await syncAccounts({ user }, res);
    assert.equal(res.statusCode, 409);
    assert.equal(res.body.code, "ZERNIO_PROFILE_UNAVAILABLE");
    assert.equal(reconcile.mock.callCount(), 0);
});
