import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { clerkUserId, sessionToken } from "./helpers/clerk.mjs";
import { User } from "../models/User.ts";
import { protect } from "../middlewares/auth.middlewares.ts";
import { clerkService, getClerkConfig } from "../config/clerk.ts";
import { getCurrentUser, linkAccount } from "../controllers/authController.ts";
import { resolveUser } from "../services/authService.ts";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import express from "express";
import { once } from "node:events";

function response() {
    return { statusCode: 200, body: undefined,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
    };
}

test("Clerk session resolves the existing MongoDB user", async (t) => {
    const user = { _id: "mongo-user", clerkUserId, name: "Test User", email: "test@example.com" };
    t.mock.method(User, "findOne", (query) => {
        assert.deepEqual(query, { clerkUserId });
        return { select: async () => user };
    });
    const req = { headers: { authorization: `Bearer ${sessionToken()}` } };
    const res = response();
    let next = false;
    await protect(req, res, () => { next = true; });
    assert.equal(next, true);
    assert.equal(req.user, user);
});

test("legacy JWTs cannot bypass Clerk authentication", async (t) => {
    process.env.JWT_SECRET = "legacy-test-secret-that-is-long-enough";
    t.mock.method(User, "findById", () => ({ select: async () => ({ _id: "legacy-user" }) }));
    const token = jwt.sign({ id: "000000000000000000000001" }, process.env.JWT_SECRET);
    const res = response();
    let next = false;
    await protect({ headers: { authorization: `Bearer ${token}` } }, res, () => { next = true; });
    assert.equal(next, false);
    assert.equal(res.statusCode, 401);
});

for (const [name, claims, options] of [
    ["expired", {}, { expiresIn: -30 }],
    ["not active", {}, { notBefore: 30 }],
    ["future issue time", { iat: Math.floor(Date.now() / 1000) + 30 }, { notBefore: -30 }],
    ["wrong instance", {}, { issuer: "https://other-instance.clerk.accounts.dev" }],
    ["wrong frontend", { azp: "https://attacker.example" }],
    ["missing authorized party", { azp: undefined }],
    ["pending session", { sts: "pending" }],
    ["missing session", { sid: undefined }],
    ["missing user", { sub: undefined }],
    ["machine token", { sub: "mch_attacker" }],
    ["OAuth token", {}, { header: { typ: "at+jwt", cat: "cl_B7d4PD111AAA" } }],
    ["JWT template", {}, { header: { cat: "cl_B7d4PD222AAA" } }],
]) {
    test(`rejects ${name} tokens before looking up user data`, async (t) => {
        const query = t.mock.method(User, "findOne", () => assert.fail("unauthenticated database query"));
        const res = response();
        await protect({ headers: { authorization: `Bearer ${sessionToken(claims, options)}` } }, res, () => assert.fail("unauthenticated access"));
        assert.equal(res.statusCode, 401);
        assert.equal(query.mock.callCount(), 0);
    });
}

test("forged signatures fail closed", async (t) => {
    const token = sessionToken().split("."); token[2] = "a".repeat(token[2].length);
    t.mock.method(User, "findOne", () => assert.fail("unauthenticated database query"));
    const res = response();
    await protect({ headers: { authorization: `Bearer ${token.join(".")}` } }, res, () => assert.fail("forged access"));
    assert.equal(res.statusCode, 401);
});

test("cookies alone and oversized bearer headers cannot authenticate the API", async (t) => {
    const verify = t.mock.method(clerkService, "authenticate", () => assert.fail("should reject before verification"));
    for (const headers of [{ cookie: `__session=${sessionToken()}` }, { authorization: `Bearer ${"a".repeat(8193)}` }]) {
        const res = response();
        await protect({ headers }, res, () => assert.fail("unauthenticated access"));
        assert.equal(res.statusCode, 401);
    }
    assert.equal(verify.mock.callCount(), 0);
});

test("Clerk outages return 503 without exposing provider errors", async (t) => {
    t.mock.method(clerkService, "authenticate", async () => { throw new Error("private key / provider details"); });
    const res = response();
    await protect({ headers: { authorization: "Bearer test" } }, res, () => assert.fail("outage access"));
    assert.equal(res.statusCode, 503);
    assert.ok(!JSON.stringify(res.body).includes("private"));
});

const mongoId = new mongoose.Types.ObjectId();
const profile = { id: clerkUserId, primaryEmailAddressId: "email_verified", firstName: "Test", lastName: "User", emailAddresses: [
    { id: "email_verified", emailAddress: "TEST@EXAMPLE.COM", verification: { status: "verified" } },
] };

test("first login creates a user only from Clerk's verified profile", async (t) => {
    t.mock.method(User, "findOne", () => ({ select: async () => null }));
    t.mock.method(User, "exists", async filter => { assert.deepEqual(filter, { email: "test@example.com" }); return null; });
    t.mock.method(clerkService, "getUser", async subject => { assert.equal(subject, clerkUserId); return profile; });
    t.mock.method(User, "create", async data => {
        assert.deepEqual(data, { clerkUserId, name: "Test User", email: "test@example.com" });
        return { _id: mongoId, ...data };
    });
    const req = { headers: { authorization: `Bearer ${sessionToken()}` }, body: { email: "attacker@example.com", user: "other-user" } };
    await protect(req, response(), () => {});
    assert.equal(req.user._id, mongoId);
    const res = response(); getCurrentUser(req, res);
    assert.deepEqual(res.body, { _id: mongoId.toString(), name: "Test User", email: "test@example.com" });
    assert.equal(res.body.password, undefined); assert.equal(res.body.token, undefined);
});

test("unverified email cannot create a MongoDB user", async (t) => {
    t.mock.method(User, "findOne", () => ({ select: async () => null }));
    t.mock.method(clerkService, "getUser", async () => ({ ...profile, emailAddresses: [] }));
    t.mock.method(User, "create", () => assert.fail("must not create an unverified user"));
    await assert.rejects(resolveUser(clerkUserId), error => error.status === 403 && error.code === "EMAIL_VERIFICATION_REQUIRED");
});

test("matching emails require explicit legacy account linking", async (t) => {
    t.mock.method(User, "findOne", () => ({ select: async () => null }));
    t.mock.method(User, "exists", async () => ({ _id: mongoId }));
    t.mock.method(clerkService, "getUser", async () => profile);
    t.mock.method(User, "create", () => assert.fail("must not adopt an existing email"));
    await assert.rejects(resolveUser(clerkUserId), error => error.status === 409 && error.code === "ACCOUNT_LINK_REQUIRED");
});

test("concurrent first-login requests resolve to the same unique Clerk account", async (t) => {
    const existing = { _id: mongoId, clerkUserId };
    let lookups = 0;
    t.mock.method(User, "findOne", () => ({ select: async () => ++lookups === 1 ? null : existing }));
    t.mock.method(User, "exists", async () => null);
    t.mock.method(clerkService, "getUser", async () => profile);
    t.mock.method(User, "create", async () => { throw { code: 11000 }; });
    assert.equal(await resolveUser(clerkUserId), existing);
});

test("linking proves the old password and preserves the original MongoDB user ID", async (t) => {
    const password = "legacy-password";
    const hash = await bcrypt.hash(password, 4);
    t.mock.method(clerkService, "getUser", async () => profile);
    t.mock.method(User, "findOne", filter => {
        assert.deepEqual(filter, { email: "test@example.com", clerkUserId: { $exists: false } });
        return { select: async () => ({ _id: mongoId, password: hash }) };
    });
    const update = t.mock.method(User, "findOneAndUpdate", (filter, update) => {
        assert.deepEqual(filter, { _id: mongoId, password: hash, clerkUserId: { $exists: false } });
        assert.deepEqual(update, { $set: { clerkUserId }, $unset: { password: 1 } });
        return { select: async () => ({ _id: mongoId, name: "Original name", email: "test@example.com", clerkUserId, password: hash }) };
    });
    const res = response();
    await linkAccount({ clerkUserId, body: { password, email: "attacker@example.com", user: "other-user" } }, res);
    assert.equal(update.mock.callCount(), 1);
    assert.deepEqual(res.body, { _id: mongoId.toString(), name: "Original name", email: "test@example.com" });
});

test("wrong linking passwords do not alter any account", async (t) => {
    t.mock.method(clerkService, "getUser", async () => profile);
    t.mock.method(User, "findOne", () => ({ select: async () => ({ password: await bcrypt.hash("correct", 4) }) }));
    const update = t.mock.method(User, "findOneAndUpdate", () => assert.fail("must not link"));
    const res = response();
    await linkAccount({ clerkUserId, body: { password: "wrong" } }, res);
    assert.equal(res.statusCode, 401); assert.equal(update.mock.callCount(), 0);
});

test("linking requires a Clerk session and limits password attempts", async (t) => {
    const { default: authRouter } = await import("../routes/authRoutes.ts");
    t.mock.method(clerkService, "getUser", async () => profile);
    t.mock.method(User, "findOne", () => ({ select: async () => null }));
    const app = express(); app.use(express.json()); app.use("/api/auth", authRouter);
    const server = app.listen(0, "127.0.0.1"); await once(server, "listening");
    try {
        const url = `http://127.0.0.1:${server.address().port}/api/auth/link`;
        assert.equal((await fetch(url, { method: "POST" })).status, 401);
        for (let attempt = 0; attempt < 6; attempt++) {
            const result = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${sessionToken()}`, "Content-Type": "application/json" }, body: JSON.stringify({ password: "wrong" }) });
            assert.equal(result.status, attempt < 5 ? 401 : 429);
            await result.arrayBuffer();
        }
    } finally { await new Promise(resolve => server.close(resolve)); }
});

test("Clerk identity is uniquely indexed and legacy hashes are excluded by default", () => {
    assert.ok(User.schema.indexes().some(([keys, options]) => keys.clerkUserId === 1 && options.unique && options.sparse));
    assert.equal(User.schema.path("password").options.select, false);
});

test("HTTP profile uses the verified subject and returns no credentials or provider IDs", async (t) => {
    const { default: authRouter } = await import("../routes/authRoutes.ts");
    t.mock.method(User, "findOne", filter => {
        assert.deepEqual(filter, { clerkUserId });
        return { select: async () => ({ _id: mongoId, name: "Test User", email: "test@example.com", password: "hidden-hash", zernioProfileId: "private-provider-id" }) };
    });
    const app = express(); app.use(express.json()); app.use("/api/auth", authRouter);
    const server = app.listen(0, "127.0.0.1"); await once(server, "listening");
    try {
        const base = `http://127.0.0.1:${server.address().port}/api/auth`;
        const result = await fetch(base + "/me?user=foreign-user", { headers: { Authorization: `Bearer ${sessionToken()}` } });
        assert.equal(result.status, 200);
        assert.deepEqual(await result.json(), { _id: mongoId.toString(), name: "Test User", email: "test@example.com" });
        for (const path of ["/register", "/login"]) {
            const retired = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
            assert.equal(retired.status, 410);
            assert.equal((await retired.json()).token, undefined);
        }
    } finally { await new Promise(resolve => server.close(resolve)); }
});

test("a JWKS service failure is retryable instead of pretending the user is signed out", async (t) => {
    t.mock.method(clerkService, "authenticate", async () => ({ isAuthenticated: false, reason: "jwk-remote-failed-to-load", toAuth: () => null }));
    const res = response();
    await protect({ headers: { authorization: "Bearer test" } }, res, () => assert.fail("outage access"));
    assert.equal(res.statusCode, 503);
});

for (const override of [
    { FRONTEND_URL: "https://app.example.com/path" },
    { FRONTEND_URL: "https://user:pass@app.example.com" },
    { NODE_ENV: "production", FRONTEND_URL: "http://localhost:5173" },
    { NODE_ENV: "production", FRONTEND_URL: "https://app.example.com" },
    { NODE_ENV: "production", FRONTEND_URL: "https://demo.vercel.app", CLERK_DEMO_MODE: "false" },
    { NODE_ENV: "production", FRONTEND_URL: "http://demo.vercel.app", CLERK_DEMO_MODE: "true" },
    { NODE_ENV: "production", FRONTEND_URL: "https://demo.vercel.app:444", CLERK_DEMO_MODE: "true" },
    { NODE_ENV: "production", FRONTEND_URL: "https://demo.vercel.app.example.com", CLERK_DEMO_MODE: "true" },
    { NODE_ENV: "production", FRONTEND_URL: "", CLERK_DEMO_MODE: "true" },
    { CLERK_SECRET_KEY: "sk_live_fake_mismatched_instance_type" },
]) {
    test("rejects unsafe authentication configuration: " + JSON.stringify(override), t => {
        for (const [key, value] of Object.entries(override)) {
            const previous = process.env[key]; process.env[key] = value;
            t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
        }
        assert.throws(() => getClerkConfig());
    });
}

test("explicit demo mode accepts test keys for one HTTPS Vercel origin", async t => {
    const origin = "https://demo.vercel.app";
    for (const [key, value] of Object.entries({ NODE_ENV: "production", FRONTEND_URL: origin, CLERK_DEMO_MODE: "true" })) {
        const previous = process.env[key]; process.env[key] = value;
        t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
    }
    assert.equal(getClerkConfig().frontendOrigin, origin);
    const allowed = await clerkService.authenticate(sessionToken({ azp: origin }));
    const denied = await clerkService.authenticate(sessionToken({ azp: "https://other.vercel.app" }));
    assert.equal(allowed.isAuthenticated, true);
    assert.equal(denied.isAuthenticated, false);
});
