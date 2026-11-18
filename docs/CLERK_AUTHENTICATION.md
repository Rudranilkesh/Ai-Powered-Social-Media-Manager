# SocialSync AI authentication

Clerk handles sign-in, sign-up, verification, and sign-out. The Express API verifies Clerk session tokens and maps the verified Clerk user ID to a MongoDB user. Posts, accounts, generations, and activity continue to reference the MongoDB `_id`.

## Local configuration

Use keys from the same Clerk instance in both applications. Keep the values in ignored environment files.

`frontend/.env.local`:

```dotenv
VITE_CLERK_PUBLISHABLE_KEY=your_publishable_key
VITE_API_BASE_URL=/api
```

`backend/.env`:

```dotenv
CLERK_PUBLISHABLE_KEY=your_publishable_key
CLERK_SECRET_KEY=your_server_secret_key
FRONTEND_URL=http://localhost:5173
MONGODB_URI=your_database_connection
```

Retain the existing provider configuration from `backend/.env.example`. Never put a Clerk secret key in a `VITE_` variable. Restart both servers after changing their environment files. The Vite proxy forwards `/api` to port 5000. A direct backend URL can also be configured as `http://localhost:5000/api` in local development.

Production requires live Clerk keys, an HTTPS `FRONTEND_URL`, and an HTTPS API URL. `FRONTEND_URL` is one exact origin without a path. It controls both CORS and the allowed token `azp` claim. The expected issuer is derived from the configured publishable key. Configure Clerk's production domains and redirect URLs to match the deployed frontend.

## Frontend use

`main.tsx` nests the application as follows:

```tsx
<BrowserRouter>
  <AuthProvider> {/* Existing Clerk provider and brand appearance */}
    <AuthContextProvider>
      <App />
    </AuthContextProvider>
  </AuthProvider>
</BrowserRouter>
```

Inside a component:

```tsx
import { useAuthContext } from "../context/auth-context";

const { user, api, isLoading, error, refreshUser, logout } = useAuthContext();
// After authentication, use this client for protected endpoints:
const { data } = await api.get("/posts");
```

The context exposes the backend user, authenticated API client, loading/error state, retry, account linking, sign-out, and Clerk's token getter. It does not expose a custom login method that accepts arbitrary user data. Each API request obtains a current Clerk token; application code never writes tokens or passwords to localStorage or sessionStorage. Old local-storage credentials are removed. Clerk manages its own session cookies.

The API client rejects destinations outside its configured API origin and path before obtaining a token. Clients from an old session cannot obtain tokens for a replacement session. Aborted and obsolete profile requests cannot repopulate a previous account's UI. Protected routes wait for backend account synchronization; public pages and Clerk forms remain accessible during backend outages. Clerk initialization errors have a separate reload state.

The workspace pages now use the authenticated client for account connections, dashboard counts, generation history, and scheduling. See [Frontend and backend integration](FRONTEND_BACKEND_INTEGRATION.md) for the API contracts and verification steps. Billing remains a frontend preview.

## Backend endpoints

| Endpoint | Behavior |
| --- | --- |
| `GET /api/auth/me` | Requires a verified Clerk session; resolves or creates the MongoDB user from Clerk's verified primary email and returns `_id`, `name`, and `email`. |
| `POST /api/auth/link` | Requires a Clerk session and `{ "password": "existing account password" }`; links an existing password account after verifying ownership. Limited to five attempts per Clerk user per 15 minutes. |
| `POST /api/auth/login` | Returns HTTP 410 directing callers to Clerk. No legacy token is issued. |
| `POST /api/auth/register` | Returns HTTP 410 directing callers to Clerk. No legacy account is created. |

All existing protected API routers use the same Clerk boundary. Only explicit bearer session tokens are accepted. Cookie-only requests, expired or forged tokens, another issuer/frontend, pending sessions, machine tokens, and JWT templates are rejected. Controller ownership filters continue to use the authenticated MongoDB user rather than request body/query user IDs. Backend profiles are read through Clerk's server SDK, not supplied by the browser.

The backend creates the user indexes before listening, including the unique sparse `clerkUserId` index. If database permissions or conflicting records prevent index creation, resolve that condition before serving requests. This operation adds declared indexes and does not drop unrelated indexes.

API responses disable caching. CORS allows only the configured frontend. JSON payloads are capped at 100 KB; the existing multipart upload limits remain separate. Authentication-provider failures and database failures return safe errors without credentials or connection details.

## Existing password accounts

An email match does **not** automatically link a Clerk identity to an existing workspace. First sign into Clerk with the same verified primary email, then use the linking screen and the original SocialSync AI password. The server atomically attaches the Clerk ID to the original MongoDB user, preserving post/account ownership, and removes the old password hash after successful linking.

If the old password is lost, or the email belongs to an account already linked to a different Clerk identity, use a separately verified administrative recovery process. This implementation deliberately has no email-only recovery shortcut. Back up existing data before a production migration; rollback to legacy password login requires password recovery for linked users. `JWT_SECRET` is no longer used for authentication and may be removed from local configuration.

## Verification and operating limits

Run `npm test` and `npm run build` inside `backend`; run `npm test`, `npm run lint`, and `npm run build` inside `frontend`. Tests use generated RSA keys and mocked persistence/provider operations. They do not publish social posts or consume generation credits.

For a live check, restart both servers, sign in through `/login`, verify the workspace loads, refresh it, then sign out. A request to `/api/auth/me` without a bearer token must return 401. Test linking against a dedicated legacy test account before deploying that migration.

Token verification follows Clerk's short-lived session JWT validity period; it does not promise immediate revocation of every already-issued token. Optional `CLERK_JWT_KEY` enables networkless verification and must track Clerk's signing-key rotation. The linking limiter is process-local; use a shared limiter store or gateway policy when running multiple backend instances. Deploy behind TLS, keep secrets in the deployment secret store, and enable the desired Clerk MFA/session policies. These controls are not a claim that the entire unfinished application has undergone a production security audit.

References: [Clerk backend authentication](https://clerk.com/docs/reference/backend/authenticate-request), [authenticated frontend requests](https://clerk.com/docs/guides/development/making-requests).
