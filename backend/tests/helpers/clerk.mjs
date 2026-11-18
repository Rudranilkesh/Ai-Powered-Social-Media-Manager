import { generateKeyPairSync } from "node:crypto";
import jwt from "jsonwebtoken";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
export const clerkUserId = "user_backend_test";
export const frontendOrigin = "http://localhost:5173";
export const issuer = "https://saved-hen-8200.clerk.accounts.dev";

process.env.CLERK_SECRET_KEY = "sk_test_backend_test_not_a_real_key";
process.env.CLERK_PUBLISHABLE_KEY = "pk_test_" + Buffer.from("saved-hen-8200.clerk.accounts.dev$").toString("base64url");
process.env.CLERK_JWT_KEY = publicKey.export({ type: "spki", format: "pem" });
process.env.FRONTEND_URL = frontendOrigin;

export function sessionToken(claims = {}, options = {}) {
    return jwt.sign({ sub: clerkUserId, sid: "sess_backend_test", azp: frontendOrigin, v: 2, sts: "active", ...claims }, privateKey, {
        algorithm: "RS256", issuer, expiresIn: "60s", notBefore: 0, keyid: "test-key", header: { cat: "cl_B7d4PD111AAA" }, ...options,
    });
}
