import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import mongoose from "mongoose";
import cron from "node-cron";
import "./helpers/clerk.mjs";
import { User } from "../models/User.ts";

test("server imports resolve and all API routers are mounted", async (t) => {
    const overrides = {
        CLERK_DEMO_MODE: "false",
        JWT_SECRET: "server-wiring-test-secret-that-is-at-least-32-bytes",
        ZERNIO_API_KEY: "server-wiring-fake-provider-key",
        MONGODB_URI: "mongodb://127.0.0.1:1/server-wiring-test",
        PORT: "5000",
    };
    for (const [name, value] of Object.entries(overrides)) {
        const previous = process.env[name];
        process.env[name] = value;
        t.after(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
    }
    let connected = false;
    const connect = t.mock.method(mongoose, "connect", async () => { connected = true; return mongoose; });
    const indexes = t.mock.method(User, "createIndexes", async () => { assert.equal(connected, true); return []; });
    const schedule = t.mock.method(cron, "schedule", () => {
        assert.equal(connected, true);
        return { stop() {}, destroy() {} };
    });
    t.mock.method(console, "log", () => {});
    t.mock.method(console, "error", () => {});
    const listen = express.application.listen;
    let server;
    t.mock.method(express.application, "listen", function (_port, callback) {
        server = listen.call(this, 0, "127.0.0.1", callback);
        return server;
    });
    await import("../server.ts");
    assert.ok(server);
    try {
        if (!server.listening) await once(server, "listening");
        const base = "http://127.0.0.1:" + server.address().port;
        const health = await fetch(base + "/");
        assert.equal(health.status, 200);
        assert.equal(await health.text(), "Server is Live!");
        const monitor = await fetch(base + "/health");
        assert.equal(monitor.status, 200);
        assert.deepEqual(await monitor.json(), { status: "ok" });
        for (const path of ["/api/auth/register", "/api/auth/login"]) {
            const result = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
            assert.equal(result.status, 410, path);
            await result.arrayBuffer();
        }
        const protectedRoutes = [
            ["GET", "/api/dashboard"],
            ["GET", "/api/auth/me"], ["POST", "/api/auth/link"],
            ["GET", "/api/oauth/twitter/url"], ["GET", "/api/oauth/sync"],
            ["GET", "/api/accounts"], ["POST", "/api/accounts"], ["DELETE", "/api/accounts/000000000000000000000001"],
            ["GET", "/api/posts"], ["GET", "/api/posts/generations"], ["POST", "/api/posts"], ["POST", "/api/posts/generate"],
            ["GET", "/api/posts/media"], ["POST", "/api/posts/media"], ["POST", "/api/posts/rewrite"],
            ["GET", "/api/posts/000000000000000000000001/insights"], ["POST", "/api/posts/drafts"],
            ["PATCH", "/api/posts/drafts/000000000000000000000001"], ["POST", "/api/posts/drafts/000000000000000000000001/schedule"],
            ["PATCH", "/api/posts/000000000000000000000001/schedule"],
            ["POST", "/api/posts/000000000000000000000001/destinations/000000000000000000000002/retry"],
            ["GET", "/api/activity"],
        ];
        for (const [method, path] of protectedRoutes) {
            const result = await fetch(base + path, { method });
            assert.equal(result.status, 401, method + " " + path);
            await result.arrayBuffer();
        }
        const malformed = await fetch(base + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" });
        assert.equal(malformed.status, 400);
        assert.equal(malformed.headers.get("X-Content-Type-Options"), "nosniff");
        assert.equal(malformed.headers.get("X-Frame-Options"), "DENY");
        assert.match(malformed.headers.get("Content-Security-Policy"), /frame-ancestors 'none'/);
        await malformed.arrayBuffer();
        assert.equal(connect.mock.callCount(), 1);
        assert.equal(indexes.mock.callCount(), 1);
        assert.equal(schedule.mock.callCount(), 1);
        assert.equal(mongoose.connection.readyState, 0);
        const deniedOrigin = await fetch(base + "/api/auth/me", { headers: { Origin: "https://attacker.example" } });
        assert.equal(deniedOrigin.status, 403);
        assert.equal(deniedOrigin.headers.get("Access-Control-Allow-Origin"), null);
        const allowedOrigin = await fetch(base + "/api/auth/me", { headers: { Origin: "http://localhost:5173" } });
        assert.equal(allowedOrigin.status, 401);
        assert.equal(allowedOrigin.headers.get("Access-Control-Allow-Origin"), "http://localhost:5173");
        assert.equal(allowedOrigin.headers.get("Cache-Control"), "no-store");
        assert.equal(allowedOrigin.headers.get("X-Powered-By"), null);
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
});
