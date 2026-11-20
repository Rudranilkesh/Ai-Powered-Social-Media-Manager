import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import bcrypt from "bcrypt";
import { MemoryStore } from "express-rate-limit";
import { User } from "../models/User.ts";
import { clerkService } from "../config/clerk.ts";
import { errorHandler } from "../middlewares/error.middlewares.ts";

let fixtureId = 0;

// Exercise the real router and limiter with fictional identities and mocked services.
// Query-qualified imports give each simulated replica its own actual MemoryStore.
async function replica(t) {
    const module = new URL("../routes/authRoutes.ts", import.meta.url);
    module.searchParams.set("offlineReview", String(++fixtureId));
    const { default: router } = await import(module.href);
    const app = express();
    app.use(express.json({ limit: "100kb" }));
    app.use("/api/auth", router);
    app.use(errorHandler);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(async () => {
        server.closeAllConnections();
        await new Promise(resolve => server.close(resolve));
    });
    return async (options = {}) => {
        const { id = "user_fictional_a", authorization, path = "link", headers = {} } = options;
        const password = Object.hasOwn(options, "password") ? options.password : "fictional-wrong-password";
        const response = await fetch(`http://127.0.0.1:${server.address().port}/api/auth/${path}`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: authorization ?? `Bearer ${id}`, ...headers },
            body: JSON.stringify({ password }),
            signal: AbortSignal.timeout(5000),
        });
        return { status: response.status, headers: response.headers, text: await response.text() };
    };
}

function dependencies(t) {
    const state = { matches: false };
    const authenticate = t.mock.method(clerkService, "authenticate", async id => ({
        isAuthenticated: true,
        toAuth: () => ({ userId: id, sessionId: `session_${id}`, sessionClaims: {} }),
    }));
    const profile = t.mock.method(clerkService, "getUser", async id => ({
        id, firstName: "Fictional", lastName: "User", primaryEmailAddressId: "email_fictional",
        emailAddresses: [{ id: "email_fictional", emailAddress: `${id}@example.test`, verification: { status: "verified" } }],
    }));
    const query = t.mock.method(User, "findOne", () => ({
        select: async () => ({ _id: "mongo_fictional_a", password: "synthetic-hash-never-used-by-bcrypt" }),
    }));
    const compare = t.mock.method(bcrypt, "compare", async () => state.matches);
    const update = t.mock.method(User, "findOneAndUpdate", () => ({
        select: async () => ({ _id: "mongo_fictional_a", name: "Fictional User", email: "fictional@example.test" }),
    }));
    return { state, authenticate, profile, query, compare, update };
}

test("linking rejects invalid bearer headers before verification, profile lookup, or bcrypt", async t => {
    const spies = dependencies(t);
    const send = await replica(t);
    for (const authorization of ["", "Basic fictional", "Bearer a b", `Bearer ${"a".repeat(8193)}`]) {
        const result = await send({ authorization, headers: { Cookie: "__session=fictional-cookie" } });
        assert.equal(result.status, 401);
        assert.equal(result.headers.get("set-cookie"), null);
    }
    for (const spy of Object.values(spies).filter(value => value?.mock)) assert.equal(spy.mock.callCount(), 0);
});

test("linking validates password type and UTF-8 byte length before provider, database, or bcrypt", async t => {
    const spies = dependencies(t);
    const send = await replica(t);
    for (const [index, password] of [undefined, null, 123, {}, [], "", "a".repeat(73), "é".repeat(37)].entries()) {
        assert.equal((await send({ id: `user_fictional_invalid_${index}`, password })).status, 400);
    }
    assert.equal(spies.profile.mock.callCount(), 0);
    assert.equal(spies.query.mock.callCount(), 0);
    assert.equal(spies.compare.mock.callCount(), 0);
    assert.equal(spies.update.mock.callCount(), 0);
    for (const password of ["a".repeat(72), "é".repeat(36)]) {
        assert.equal((await send({ id: "user_fictional_boundary", password })).status, 401);
    }
    assert.equal(spies.compare.mock.callCount(), 2);
});

test("the sixth linking attempt returns 429 without invoking profile, database, or bcrypt", async t => {
    const spies = dependencies(t);
    const send = await replica(t);
    for (let attempt = 0; attempt < 5; attempt++) assert.equal((await send()).status, 401);
    const result = await send();
    assert.equal(result.status, 429);
    assert.ok(Number(result.headers.get("retry-after")) > 0);
    assert.ok(Number(result.headers.get("retry-after")) <= 900);
    assert.equal(result.headers.get("set-cookie"), null);
    assert.equal(spies.profile.mock.callCount(), 5);
    assert.equal(spies.query.mock.callCount(), 5);
    assert.equal(spies.compare.mock.callCount(), 5);
    assert.equal(spies.update.mock.callCount(), 0);
});

test("fictional users on the same loopback network have independent linking budgets", async t => {
    const spies = dependencies(t);
    const send = await replica(t);
    for (let attempt = 0; attempt < 5; attempt++) assert.equal((await send()).status, 401);
    assert.equal((await send()).status, 429);
    assert.equal((await send({ id: "user_fictional_office_b" })).status, 401);
    assert.equal(spies.compare.mock.callCount(), 6);
});

test("two router instances each allow five attempts for the same fictional user", async t => {
    const spies = dependencies(t);
    const [first, second] = await Promise.all([replica(t), replica(t)]);
    for (let attempt = 0; attempt < 5; attempt++) {
        assert.equal((await first()).status, 401);
        assert.equal((await second()).status, 401);
    }
    assert.equal((await first()).status, 429);
    assert.equal((await second()).status, 429);
    assert.equal(spies.compare.mock.callCount(), 10);
});

test("a fictional user can link after the 15-minute window expires", async t => {
    const spies = dependencies(t);
    t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 0, 1) });
    const send = await replica(t);
    for (let attempt = 0; attempt < 5; attempt++) assert.equal((await send()).status, 401);
    assert.equal((await send()).status, 429);
    t.mock.timers.tick(900001);
    spies.state.matches = true;
    const result = await send();
    assert.equal(result.status, 200);
    assert.equal(JSON.parse(result.text)._id, "mongo_fictional_a");
    assert.equal(result.headers.get("set-cookie"), null);
    assert.equal(spies.compare.mock.callCount(), 6);
    assert.equal(spies.update.mock.callCount(), 1);
});

test("a limiter-store failure blocks linking before bcrypt and omits secrets from logs and response", async t => {
    const spies = dependencies(t);
    const logs = [];
    t.mock.method(console, "error", (...args) => logs.push(args));
    t.mock.method(MemoryStore.prototype, "increment", async () => { throw new Error("fictional-private-store-detail"); });
    const send = await replica(t);
    const result = await send({ id: "fictional-private-token", password: "fictional-private-password" });
    assert.equal(result.status, 500);
    assert.equal(result.text, "Server Error");
    assert.equal(result.headers.get("set-cookie"), null);
    assert.equal(spies.profile.mock.callCount(), 0);
    assert.equal(spies.query.mock.callCount(), 0);
    assert.equal(spies.compare.mock.callCount(), 0);
    assert.equal(spies.update.mock.callCount(), 0);
    assert.ok(logs.length > 0);
    for (const sensitive of ["fictional-private-token", "fictional-private-password", "fictional-private-store-detail"]) {
        assert.ok(!JSON.stringify(logs).includes(sensitive));
        assert.ok(!result.text.includes(sensitive));
    }
});

test("retired password login and registration never call a password verifier or create a session", async t => {
    const spies = dependencies(t);
    const send = await replica(t);
    for (const path of ["login", "register"]) {
        const result = await send({ path });
        assert.equal(result.status, 410);
        assert.equal(result.headers.get("set-cookie"), null);
        assert.equal(JSON.parse(result.text).token, undefined);
    }
    assert.equal(spies.authenticate.mock.callCount(), 0);
    assert.equal(spies.compare.mock.callCount(), 0);
    assert.equal(spies.update.mock.callCount(), 0);
});
