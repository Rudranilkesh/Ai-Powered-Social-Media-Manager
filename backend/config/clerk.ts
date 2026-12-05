import { createClerkClient } from "@clerk/backend";
import { getRequiredEnv } from "./env.js";

export function getClerkConfig() {
    const production = process.env.NODE_ENV === "production";
    const demoMode = process.env.CLERK_DEMO_MODE === "true";
    const secretKey = getRequiredEnv("CLERK_SECRET_KEY").trim();
    const publishableKey = getRequiredEnv("CLERK_PUBLISHABLE_KEY").trim();
    const keyType = publishableKey.match(/^pk_(test|live)_/);
    if (!keyType || !secretKey.startsWith(`sk_${keyType[1]}_`)) {
        throw new Error("Clerk keys must be valid keys for the same instance type");
    }
    const domain = Buffer.from(publishableKey.slice(keyType[0].length), "base64url").toString("utf8");
    if (!/^[a-z0-9]+(?:[.-][a-z0-9]+)*\$$/i.test(domain)) throw new Error("CLERK_PUBLISHABLE_KEY is invalid");
    const configuredOrigin = process.env.FRONTEND_URL?.trim() || (production || demoMode ? "" : "http://localhost:5173");
    let url: URL;
    try { url = new URL(configuredOrigin); }
    catch { throw new Error("FRONTEND_URL must be a valid frontend origin"); }
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
        throw new Error("FRONTEND_URL must be a frontend origin without a path or credentials");
    }
    if (demoMode) {
        if (url.protocol !== "https:" || url.port || !url.hostname.endsWith(".vercel.app") || keyType[1] !== "test") {
            throw new Error("Clerk demo mode requires an HTTPS vercel.app frontend origin and Clerk test keys");
        }
    } else if (production && (url.protocol !== "https:" || keyType[1] !== "live")) {
        throw new Error("Production requires HTTPS and live Clerk keys");
    }
    return { secretKey, publishableKey, frontendOrigin: url.origin, issuer: `https://${domain.slice(0, -1)}` };
}

let cachedClient: ReturnType<typeof createClerkClient> | undefined;
let cachedSecret: string | undefined;
function client() {
    const config = getClerkConfig();
    if (!cachedClient || cachedSecret !== config.secretKey) {
        cachedClient = createClerkClient({ secretKey: config.secretKey, publishableKey: config.publishableKey });
        cachedSecret = config.secretKey;
    }
    return cachedClient;
}

export const clerkService = {
    async authenticate(token: string) {
        const config = getClerkConfig();
        // Forward only the explicit bearer token. Cookies cannot authenticate this API.
        return client().authenticateRequest(new Request(config.frontendOrigin, {
            headers: { Authorization: `Bearer ${token}` },
        }), {
            acceptsToken: "session_token",
            authorizedParties: [config.frontendOrigin],
            issuer: config.issuer,
            ...(process.env.CLERK_JWT_KEY ? { jwtKey: process.env.CLERK_JWT_KEY.replace(/\\n/g, "\n") } : {}),
        });
    },
    getUser(userId: string) { return client().users.getUser(userId); },
};
