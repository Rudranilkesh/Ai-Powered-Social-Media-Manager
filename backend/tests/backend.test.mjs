import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawnSync } from "node:child_process";
import { Writable } from "node:stream";
import express from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { User } from "../models/User.ts";
import { registerUser, loginUser } from "../controllers/authController.ts";
import { protect } from "../middlewares/auth.middlewares.ts";
import { errorHandler } from "../middlewares/error.middlewares.ts";

process.env.JWT_SECRET = "backend-review-test-secret-not-for-real-sessions";
process.env.ZERNIO_API_KEY = "backend-review-test-key";
process.env.FRONTEND_URL = "http://localhost:5173";

const id = new mongoose.Types.ObjectId();
const user = { _id: id, id: id.toString(), name: "Test User", email: "test@example.com", zernioProfileId: "profile-a" };
const password = "test-password-123";
const passwordHash = await bcrypt.hash(password, 4);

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
    t.mock.method(User, "findById", () => ({ select: async () => user }));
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
        const result = await fetch(url, { headers: { Authorization: "Bearer " + jwt.sign({ id: id.toString() }, process.env.JWT_SECRET) } });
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

for (const body of [undefined, {}, { name: " ", email: "bad", password }, { name: "Test", email: { $ne: null }, password }, { name: "Test", email: "test@example.com", password: "short" }, { name: "Test", email: "test@example.com", password: "a".repeat(73) }]) {
    test("registration rejects invalid input before a database query: " + JSON.stringify(body), async (t) => {
        const query = t.mock.method(User, "findOne", async () => null);
        const create = t.mock.method(User, "create", async () => user);
        const res = response();
        await registerUser({ body }, res);
        assert.equal(res.statusCode, 400);
        assert.equal(query.mock.callCount(), 0);
        assert.equal(create.mock.callCount(), 0);
    });
}

test("registration normalizes email, hashes the password, and signs a verifiable JWT", async (t) => {
    t.mock.method(User, "findOne", async (filter) => {
        assert.deepEqual(filter, { email: "test@example.com" });
        return null;
    });
    t.mock.method(User, "create", async (data) => {
        assert.equal(data.name, "Test User");
        assert.equal(data.email, "test@example.com");
        assert.notEqual(data.password, password);
        assert.ok(await bcrypt.compare(password, data.password));
        return { ...user, password: data.password };
    });
    const res = response();
    await registerUser({ body: { name: " Test User ", email: " TEST@EXAMPLE.COM ", password } }, res);
    assert.equal(res.statusCode, 201);
    assert.equal(jwt.verify(res.body.token, process.env.JWT_SECRET).id, id.toString());
    assert.equal(res.body.password, undefined);
});

test("registration handles a concurrent duplicate email without leaking database details", async (t) => {
    t.mock.method(User, "findOne", async () => null);
    t.mock.method(User, "create", async () => { throw Object.assign(new Error("private index details"), { code: 11000 }); });
    const res = response();
    await registerUser({ body: { name: user.name, email: user.email, password } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.message, "User already exists");
});

for (const body of [undefined, {}, { email: { $ne: null }, password }, { email: user.email, password: {} }]) {
    test("login rejects invalid input before a database query: " + JSON.stringify(body), async (t) => {
        const query = t.mock.method(User, "findOne", async () => null);
        const res = response();
        await loginUser({ body }, res);
        assert.equal(res.statusCode, 400);
        assert.equal(query.mock.callCount(), 0);
    });
}

test("login verifies the password and does not return its hash", async (t) => {
    t.mock.method(User, "findOne", async () => ({ ...user, password: passwordHash }));
    const res = response();
    await loginUser({ body: { email: user.email, password } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(jwt.verify(res.body.token, process.env.JWT_SECRET).id, id.toString());
    assert.equal(res.body.password, undefined);
});

test("wrong passwords are rejected", async (t) => {
    t.mock.method(User, "findOne", async () => ({ ...user, password: passwordHash }));
    const res = response();
    await loginUser({ body: { email: user.email, password: "wrong-password" } }, res);
    assert.equal(res.statusCode, 401);
});

test("database errors are not exposed in login responses", async (t) => {
    t.mock.method(User, "findOne", async () => { throw new Error("private database hostname"); });
    const res = response();
    await loginUser({ body: { email: user.email, password } }, res);
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.message, "Server Error");
});

test("valid bearer tokens load a user without the password", async (t) => {
    t.mock.method(User, "findById", () => ({ select: async (selection) => {
        assert.equal(selection, "-password");
        return user;
    } }));
    const req = { headers: { authorization: "Bearer " + jwt.sign({ id: id.toString() }, process.env.JWT_SECRET) } };
    let nextCalls = 0;
    await protect(req, response(), () => nextCalls++);
    assert.equal(nextCalls, 1);
    assert.equal(req.user, user);
});

test("tokens for deleted users never enter protected routes", async (t) => {
    t.mock.method(User, "findById", () => ({ select: async () => null }));
    const res = response();
    let nextCalls = 0;
    await protect({ headers: { authorization: "Bearer " + jwt.sign({ id: id.toString() }, process.env.JWT_SECRET) } }, res, () => nextCalls++);
    assert.equal(res.statusCode, 401);
    assert.equal(nextCalls, 0);
});

for (const token of ["invalid", jwt.sign({ id: id.toString() }, process.env.JWT_SECRET, { expiresIn: -1 }), jwt.sign({ id: { $ne: null } }, process.env.JWT_SECRET), jwt.sign({ id: id.toString() }, process.env.JWT_SECRET, { algorithm: "HS384" })]) {
    test("invalid, expired, or malformed JWTs fail closed: " + token.slice(0, 12), async (t) => {
        const query = t.mock.method(User, "findById", () => ({ select: async () => user }));
        const res = response();
        let nextCalls = 0;
        await protect({ headers: { authorization: "Bearer " + token } }, res, () => nextCalls++);
        assert.equal(res.statusCode, 401);
        assert.equal(nextCalls, 0);
        assert.equal(query.mock.callCount(), 0);
    });
}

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
        assert.deepEqual(options.path, { platform: "twitter" });
        assert.equal(options.query.profileId, "profile-a");
        assert.equal(options.query.redirect_url, "http://localhost:5173/accounts");
        return { data: { authUrl: "https://example.com/oauth" } };
    });
    const res = response();
    await generateAuthUrl({ user, params: { platform: "twitter" }, headers: { origin: "https://untrusted.example" } }, res);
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
        return { _id: "local-account", ...values, accessToken: "private-access", refreshToken: "private-refresh" };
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
    t.mock.method(User, "findById", () => ({ select: async () => { throw new Error("private database details"); } }));
    const res = response();
    let nextCalls = 0;
    await protect({ headers: { authorization: "Bearer " + jwt.sign({ id: id.toString() }, process.env.JWT_SECRET) } }, res, () => nextCalls++);
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.message, "Server Error");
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
    const update = t.mock.method(Account, "findOneAndUpdate", async (_filter, values) => ({ _id: "local", ...values }));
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

test("HTTP registration, login, JWT authorization, and OAuth URL generation work together", async (t) => {
    const { default: authRouter } = await import("../routes/authRoutes.ts");
    const { default: socialRouter } = await import("../routes/socialAuth.routes.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    let stored;
    t.mock.method(User, "findOne", async () => stored || null);
    t.mock.method(User, "create", async (data) => { stored = { ...user, ...data }; return stored; });
    t.mock.method(User, "findById", () => ({ select: async () => user }));
    t.mock.method(zernio.connect, "getConnectUrl", async () => ({ data: { authUrl: "https://example.com/oauth" } }));
    const app = express();
    app.use(express.json());
    app.use("/api/auth", authRouter);
    app.use("/api/oauth", socialRouter);
    app.use(errorHandler);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = "http://127.0.0.1:" + server.address().port;
    const post = (path, body) => fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try {
        const registered = await post("/api/auth/register", { name: user.name, email: user.email, password });
        assert.equal(registered.status, 201);
        assert.equal((await post("/api/auth/register", { name: user.name, email: user.email, password })).status, 400);
        const loggedIn = await post("/api/auth/login", { email: user.email, password });
        assert.equal(loggedIn.status, 200);
        const { token } = await loggedIn.json();
        const connected = await fetch(base + "/api/oauth/twitter/url", { headers: { Authorization: "Bearer " + token } });
        assert.equal(connected.status, 200);
        assert.deepEqual(await connected.json(), { url: "https://example.com/oauth" });
    } finally { await new Promise((resolve) => server.close(resolve)); }
});

for (const [override, expected] of [[{ JWT_SECRET: "" }, "JWT_SECRET is not configured"], [{ JWT_SECRET: "short" }, "JWT_SECRET must be at least 32 bytes"], [{ MONGODB_URI: "" }, "MONGODB_URI is not configured"], [{ ZERNIO_API_KEY: "" }, "ZERNIO_API_KEY is not configured"], [{ PORT: "invalid" }, "PORT must be an integer"]]) {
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

test("DELETE /api/accounts/:id is JWT-protected and uses the account controller", async (t) => {
    const { default: accountRouter } = await import("../routes/account.routes.ts");
    const { Account } = await import("../models/Accounts.ts");
    const { default: zernio } = await import("../config/Zernio.ts");
    t.mock.method(User, "findById", () => ({ select: async () => user }));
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
        const result = await fetch(url, { method: "DELETE", headers: { Authorization: "Bearer " + jwt.sign({ id: id.toString() }, process.env.JWT_SECRET) } });
        assert.equal(result.status, 200);
        assert.equal(remove.mock.callCount(), 1);
    } finally { await new Promise((resolve) => server.close(resolve)); }
});

test("GET and POST /api/accounts require JWTs and use the current user's records", async (t) => {
    const { default: accountRouter } = await import("../routes/account.routes.ts");
    const { Account } = await import("../models/Accounts.ts");
    const listed = { _id: id.toString(), user: id.toString(), platform: "twitter", handle: "@test" };
    t.mock.method(User, "findById", () => ({ select: async () => user }));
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
    const authorization = "Bearer " + jwt.sign({ id: id.toString() }, process.env.JWT_SECRET);
    try {
        assert.equal((await fetch(url)).status, 401);
        assert.equal((await fetch(url, { method: "POST" })).status, 401);
        assert.equal(find.mock.callCount(), 0);
        assert.equal(create.mock.callCount(), 0);
        const result = await fetch(url, { headers: { Authorization: authorization } });
        assert.equal(result.status, 200);
        assert.deepEqual(await result.json(), [listed]);
        const added = await fetch(url, { method: "POST", headers: { Authorization: authorization, "Content-Type": "application/json" }, body: JSON.stringify({ platform: "twitter", handle: "@test", avatarUrl: "https://example.com/avatar.png", user: "foreign-user", accessToken: "must-ignore" }) });
        assert.equal(added.status, 201);
        assert.deepEqual(await added.json(), listed);
    } finally { await new Promise((resolve) => server.close(resolve)); }
});

test("account handler errors do not expose database details", async (t) => {
    const { getAccounts, addAccount } = await import("../controllers/account.Controller.ts");
    const { Account } = await import("../models/Accounts.ts");
    t.mock.method(Account, "find", () => { throw new Error("private account details"); });
    t.mock.method(Account, "create", async () => { throw new Error("private account details"); });
    for (const handler of [getAccounts, addAccount]) {
        const res = response();
        await handler({ user, body: { platform: "twitter", handle: "@test" } }, res);
        assert.equal(res.statusCode, 500);
        assert.equal(res.body.message, "Server Error");
    }
});

const pollinationsTestKey = "sk_pollinations_test_key";
const generatedImageUrl = "https://media.pollinations.ai/" + "a".repeat(64);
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
    assert.equal(await generatePollinationsImage(prompt), generatedImageUrl);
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
    test("Pollinations rejects missing, untrusted, or credential-bearing image links: " + (link ? "invalid link" : "missing link"), async (t) => {
        setGenerationEnv(t, "Polination_API_KEY", pollinationsTestKey);
        const { generatePollinationsImage } = await import("../services/pollinations.service.ts");
        t.mock.method(globalThis, "fetch", async () => pollinationsImageResponse(link || ""));
        await assert.rejects(generatePollinationsImage("Coffee beans"));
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
    assert.equal(text.mock.calls[0].arguments[0].model, "gemini-4-hydrogen");
    assert.ok(text.mock.calls[0].arguments[0].input.includes("Coffee launch"));
    assert.equal(image.mock.callCount(), 0);
    assert.equal(upload.mock.callCount(), 0);
});

test("generation persists the Pollinations image in Cloudinary before saving its secure URL", async (t) => {
    setGenerationEnv(t, "Polination_API_KEY", pollinationsTestKey);
    const { generatePost } = await import("../controllers/post.controller.ts");
    await mockGeminiText(t, JSON.stringify({ content: "Fresh coffee #coffee", imagePrompt: "Red cup of coffee" }, null, 2));
    const create = await mockGenerationCreate(t);
    const upload = await mockCloudinaryUpload(t, async (source, options) => {
        assert.equal(source, generatedImageUrl);
        assert.equal(options.folder, "ai-generations");
        assert.equal(create.mock.callCount(), 0);
        return { secure_url: persistedImageUrl };
    });
    t.mock.method(globalThis, "fetch", async (input) => {
        assert.equal(decodeURIComponent(new URL(input).pathname.slice("/image/".length)), "Red cup of coffee");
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
    t.mock.method(globalThis, "fetch", async (input) => { assert.equal(decodeURIComponent(new URL(input).pathname.slice("/image/".length)), "Coffee launch"); return pollinationsImageResponse(); });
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
    t.mock.method(User, "findById", () => ({ select: async () => user }));
    const app = express();
    app.use(express.json());
    app.use("/api/posts", postRouter);
    app.use(errorHandler);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port + "/api/posts/generate";
    try {
        assert.equal((await fetch(url, { method: "POST" })).status, 401);
        const result = await fetch(url, { method: "POST", headers: { Authorization: "Bearer " + jwt.sign({ id: id.toString() }, process.env.JWT_SECRET), "Content-Type": "application/json" }, body: JSON.stringify({ prompt: "Coffee launch", generateImage: false }) });
        assert.equal(result.status, 201);
        assert.equal((await result.json()).content, "Fresh coffee");
        assert.equal(create.mock.callCount(), 1);
    } finally { await new Promise((resolve) => server.close(resolve)); }
});

async function postApi(t) {
    const { default: postRouter } = await import("../routes/postRoutes.ts");
    const { post: Post } = await import("../models/post.model.ts");
    const { cloudinary } = await import("../config/cloudinary.ts");
    t.mock.method(User, "findById", () => ({ select: async () => user }));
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
        headers: { Authorization: "Bearer " + jwt.sign({ id: id.toString() }, process.env.JWT_SECRET) },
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
    for (const [method, path] of [["GET", ""], ["GET", "/generations"], ["POST", ""], ["POST", "/generate"]]) {
        const result = await fetch(api.url + path, { method, ...(method === "POST" ? { body: scheduleForm(scheduleFields(), "text/plain") } : {}) });
        assert.equal(result.status, 401);
        await result.arrayBuffer();
    }
    assert.equal(api.create.mock.callCount(), 0);
    assert.equal(api.upload.mock.callCount(), 0);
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
    assert.equal(api.create.mock.calls[0].arguments[0].user, id);
    assert.equal(api.upload.mock.callCount(), 0);
});

test("post route reuses an existing HTTPS media URL without uploading it again", async (t) => {
    const api = await postApi(t);
    const result = await fetch(api.url, { method: "POST", headers: { ...api.headers, "Content-Type": "application/json" }, body: JSON.stringify(scheduleFields({ mediaUrl: persistedImageUrl, mediaType: "image" })) });
    assert.equal(result.status, 201);
    assert.equal((await result.json()).mediaUrl, persistedImageUrl);
    assert.equal(api.upload.mock.callCount(), 0);
});

for (const [mime, mediaType] of [["image/png", "image"], ["video/mp4", "video"]]) {
    test("post route uploads " + mediaType + " from memory before saving the post", async (t) => {
        const api = await postApi(t);
        const chunks = mockUploadStream(api.upload, { secure_url: persistedImageUrl, resource_type: mediaType });
        const fields = scheduleFields();
        const result = await fetch(api.url, { method: "POST", headers: api.headers, body: scheduleForm(fields, mime) });
        assert.equal(result.status, 201);
        const saved = await result.json();
        assert.equal(saved.mediaUrl, persistedImageUrl);
        assert.equal(saved.mediaType, mediaType);
        assert.equal(saved.scheduledfor, fields.scheduledFor);
        assert.deepEqual(Buffer.concat(chunks), Buffer.from([137, 80, 78, 71]));
        assert.equal(api.upload.mock.calls[0].arguments[0].resource_type, "auto");
        assert.equal(api.upload.mock.calls[0].arguments[0].folder, "SocialSyncAI");
        assert.equal(api.upload.mock.callCount(), 1);
        assert.equal(api.create.mock.calls[0].arguments[0].mediaUrl, persistedImageUrl);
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
