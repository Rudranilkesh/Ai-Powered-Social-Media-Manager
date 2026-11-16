import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawnSync } from "node:child_process";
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
