import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import express from "express";
import { clerkUserId, sessionToken } from "./helpers/clerk.mjs";
import metaRouter from "../routes/meta.routes.ts";
import { MetaConnection } from "../models/MetaConnection.ts";
import { User } from "../models/User.ts";
import { ActivityLog } from "../models/Activitylog.ts";
import { buildMetaAuthUrl, signMetaOAuthState, verifyMetaOAuthState } from "../services/metaGraph.service.ts";

function setEnv(t, overrides) {
    for (const [key, value] of Object.entries(overrides)) {
        const prev = process.env[key];
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
        t.after(() => {
            if (prev === undefined) delete process.env[key];
            else process.env[key] = prev;
        });
    }
}

function createTestApp() {
    const app = express();
    app.use(express.json({
        limit: "100kb",
        verify: (req, _res, buf) => {
            if (req.url?.startsWith("/api/meta/webhook")) {
                req.rawBody = buf;
            }
        },
    }));
    app.use("/api/meta", metaRouter);
    return app;
}

test("buildMetaAuthUrl builds exact callback URL from BACKEND_URL and verifies signed state", (t) => {
    setEnv(t, {
        META_APP_ID: "1234567890",
        META_APP_SECRET: "super-secret-meta-app-secret",
        BACKEND_URL: "https://socialsync-api.onrender.com",
        FRONTEND_URL: "https://socialsync.netlify.app",
        NODE_ENV: "production",
    });

    const { url, callbackUrl } = buildMetaAuthUrl("507f1f77bcf86cd799439011");
    assert.equal(callbackUrl, "https://socialsync-api.onrender.com/api/meta/oauth/callback");

    const parsed = new URL(url);
    assert.equal(parsed.origin, "https://www.facebook.com");
    assert.equal(parsed.pathname, "/v22.0/dialog/oauth");
    assert.equal(parsed.searchParams.get("client_id"), "1234567890");
    assert.equal(parsed.searchParams.get("redirect_uri"), "https://socialsync-api.onrender.com/api/meta/oauth/callback");

    const state = parsed.searchParams.get("state");
    assert.ok(state);
    const verified = verifyMetaOAuthState(state, "super-secret-meta-app-secret");
    assert.equal(verified?.userId, "507f1f77bcf86cd799439011");
    assert.equal(verifyMetaOAuthState(state + "tampered", "super-secret-meta-app-secret"), null);
    assert.equal(verifyMetaOAuthState(state, "wrong-secret"), null);
});

test("meta routes enforce auth on protected endpoints and handle OAuth callback safely", async (t) => {
    setEnv(t, {
        META_APP_ID: "1234567890",
        META_APP_SECRET: "super-secret-meta-app-secret",
        BACKEND_URL: "http://localhost:5000",
        FRONTEND_URL: "http://localhost:5173",
        NODE_ENV: "test",
    });

    const app = createTestApp();
    const server = await new Promise((resolve) => {
        const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });

    try {
        const base = `http://127.0.0.1:${server.address().port}`;
        for (const [method, path] of [
            ["GET", "/api/meta/oauth/url"],
            ["GET", "/api/meta/status"],
            ["DELETE", "/api/meta/disconnect"],
            ["GET", "/api/meta/insights/facebook/123"],
            ["GET", "/api/meta/insights/instagram"],
            ["GET", "/api/meta/insights/instagram/456"],
        ]) {
            const res = await fetch(`${base}${path}`, { method });
            assert.equal(res.status, 401, `${method} ${path} should require auth`);
        }

        const invalidCallback = await fetch(`${base}/api/meta/oauth/callback?code=abc&state=bad.state`, {
            redirect: "manual",
        });
        assert.equal(invalidCallback.status, 302);
        assert.equal(
            invalidCallback.headers.get("location"),
            "http://localhost:5173/accounts?meta_connection=error&reason=invalid_or_expired_state",
        );

        const validState = signMetaOAuthState("507f1f77bcf86cd799439011", "super-secret-meta-app-secret");
        const originalFetch = globalThis.fetch;
        t.after(() => { globalThis.fetch = originalFetch; });

        globalThis.fetch = async (input, init) => {
            const url = String(input);
            if (url.startsWith("https://graph.facebook.com/v22.0/oauth/access_token")) {
                const u = new URL(url);
                if (u.searchParams.get("grant_type") === "fb_exchange_token") {
                    return new Response(JSON.stringify({ access_token: "long_token_123", expires_in: 5184000 }), { status: 200 });
                }
                return new Response(JSON.stringify({ access_token: "short_token_123", expires_in: 3600 }), { status: 200 });
            }
            if (url.includes("/me?")) {
                return new Response(JSON.stringify({ id: "meta_user_1", name: "Ritam" }), { status: 200 });
            }
            if (url.includes("/me/accounts?")) {
                return new Response(JSON.stringify({
                    data: [{
                        id: "page_1",
                        name: "SocialSync Page",
                        access_token: "page_token_1",
                        instagram_business_account: { id: "ig_1", username: "socialsync_ig" },
                    }],
                }), { status: 200 });
            }
            return originalFetch(input, init);
        };

        let savedPayload = null;
        t.mock.method(MetaConnection, "findOneAndUpdate", async (_filter, update) => {
            savedPayload = update;
            return update;
        });
        t.mock.method(ActivityLog, "create", async () => ({}));
        t.mock.method(User, "findOne", async () => null);

        const okCallback = await fetch(`${base}/api/meta/oauth/callback?code=valid_code&state=${encodeURIComponent(validState)}`, {
            redirect: "manual",
        });
        assert.equal(okCallback.status, 302);
        assert.equal(okCallback.headers.get("location"), "http://localhost:5173/accounts?meta_connection=complete");
        assert.equal(savedPayload?.metaUserId, "meta_user_1");
        assert.equal(savedPayload?.pages?.length, 1);
        assert.equal(savedPayload?.pages?.[0]?.instagramBusinessAccountId, "ig_1");
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
});

test("GET and POST /api/meta/webhook verify hub.verify_token and X-Hub-Signature-256", async (t) => {
    setEnv(t, {
        META_APP_SECRET: "webhook_app_secret_123",
        META_WEBHOOK_VERIFY_TOKEN: undefined,
    });

    const app = createTestApp();
    const server = await new Promise((resolve) => {
        const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });

    try {
        const base = `http://127.0.0.1:${server.address().port}`;

        const unconfigured = await fetch(`${base}/api/meta/webhook?hub.mode=subscribe&hub.verify_token=any&hub.challenge=123`);
        assert.equal(unconfigured.status, 503);

        process.env.META_WEBHOOK_VERIFY_TOKEN = "my_render_verify_token";

        const mismatch = await fetch(`${base}/api/meta/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=123`);
        assert.equal(mismatch.status, 403);

        const badMode = await fetch(`${base}/api/meta/webhook?hub.mode=unsubscribe&hub.verify_token=my_render_verify_token&hub.challenge=123`);
        assert.equal(badMode.status, 403);

        const matched = await fetch(`${base}/api/meta/webhook?hub.mode=subscribe&hub.verify_token=my_render_verify_token&hub.challenge=987654321`);
        assert.equal(matched.status, 200);
        assert.equal(await matched.text(), "987654321");

        const payload = JSON.stringify({ object: "instagram", entry: [] });
        const badSig = await fetch(`${base}/api/meta/webhook`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Hub-Signature-256": "sha256=deadbeef" },
            body: payload,
        });
        assert.equal(badSig.status, 403);

        const validSig = "sha256=" + crypto.createHmac("sha256", "webhook_app_secret_123").update(payload).digest("hex");
        const okEvent = await fetch(`${base}/api/meta/webhook`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Hub-Signature-256": validSig },
            body: payload,
        });
        assert.equal(okEvent.status, 200);
        assert.equal(await okEvent.text(), "EVENT_RECEIVED");
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
});

test("Instagram insights safely read META_INSTAGRAM_ACCESS_TOKEN via Bearer header", async (t) => {
    setEnv(t, {
        META_INSTAGRAM_ACCESS_TOKEN: "EAA_test_instagram_env_token",
        META_INSTAGRAM_ACCOUNT_ID: undefined,
    });

    const userDoc = { _id: "507f1f77bcf86cd799439011", clerkUserId, email: "test@example.com", name: "Ritam" };
    t.mock.method(User, "findOne", () => ({ select: async () => userDoc }));
    t.mock.method(MetaConnection, "findOne", () => ({
        select: () => ({ lean: async () => null }),
    }));

    const app = createTestApp();
    const server = await new Promise((resolve) => {
        const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });

    try {
        const base = `http://127.0.0.1:${server.address().port}`;
        const originalFetch = globalThis.fetch;
        t.after(() => { globalThis.fetch = originalFetch; });

        const seenAuthHeaders = [];
        globalThis.fetch = async (input, init) => {
            const url = String(input);
            if (!url.startsWith("https://graph.facebook.com/")) {
                return originalFetch(input, init);
            }
            assert.equal(new URL(url).searchParams.get("access_token"), null, "token must not be placed in query string");
            seenAuthHeaders.push(init?.headers?.Authorization);

            if (url.includes("/me/accounts?")) {
                return new Response(JSON.stringify({
                    data: [{
                        id: "fb_page_1",
                        name: "My Page",
                        access_token: "EAA_page_token",
                        instagram_business_account: { id: "ig_biz_99", username: "ritam_ig" },
                    }],
                }), { status: 200 });
            }
            if (url.includes("/ig_biz_99?")) {
                return new Response(JSON.stringify({ id: "ig_biz_99", username: "ritam_ig", followers_count: 1500 }), { status: 200 });
            }
            if (url.includes("/ig_biz_99/insights?")) {
                return new Response(JSON.stringify({ data: [{ name: "reach", total_value: { value: 420 } }] }), { status: 200 });
            }
            if (url.includes("/ig_biz_99/media?")) {
                return new Response(JSON.stringify({ data: [{ id: "media_1", like_count: 55 }] }), { status: 200 });
            }
            return new Response(JSON.stringify({ error: { message: "Not found" } }), { status: 404 });
        };

        const token = sessionToken();
        const res = await fetch(`${base}/api/meta/insights/instagram`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(body.source, "env");
        assert.equal(body.profile.id, "ig_biz_99");
        assert.equal(body.accountInsights[0].name, "reach");
        assert.equal(body.recentMedia[0].id, "media_1");
        assert.equal(seenAuthHeaders[0], "Bearer EAA_test_instagram_env_token");

        const foreignRes = await fetch(`${base}/api/meta/insights/instagram/ig_foreign_999`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        assert.equal(foreignRes.status, 404);
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
});
