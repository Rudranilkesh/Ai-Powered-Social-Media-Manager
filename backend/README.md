# SocialSync AI backend

The backend is under development. It currently provides MongoDB-backed password authentication and JWT-protected Zernio account connection and synchronization routes.

## Run locally

1. Install dependencies with `npm install` in this directory.
2. Use `.env.example` to configure the ignored `.env` file. Set your MongoDB URI, Zernio API key, and a cryptographically random JWT secret of at least 32 bytes. Never commit real credentials.
3. Run `npm run server` for development or `npm start` to run the TypeScript entry point once.
4. Run `npm run build`, then `npm run start:prod` to use the compiled JavaScript.

The default port is `5000`, matching the frontend Vite proxy. `FRONTEND_URL` defaults to `http://localhost:5173` and determines the `/accounts` OAuth callback; request Origin headers do not control it. The server waits for MongoDB before listening. Missing credentials and invalid port settings fail startup explicitly.

The development command uses `tsx watch` to restart on source changes. Nodemon was removed because its minimatch dependency was affected by [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249); the existing tsx dependency provides the required watcher.

## Current routes

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | Server status |
| POST | `/api/auth/register` | Register with name, email, and password |
| POST | `/api/auth/login` | Return a signed JWT for valid credentials |
| GET | `/api/oauth/:platform/url` | Generate an OAuth URL; requires a bearer JWT |
| GET | `/api/oauth/sync` | Sync the current user's accounts; requires a bearer JWT |
| GET | `/api/accounts` | List the current user's accounts without stored access/refresh tokens; requires a bearer JWT |
| POST | `/api/accounts` | Add a local account using platform, handle, and optional avatarUrl; requires a bearer JWT |
| POST | `/api/posts/generate` | Save and return Gemini text with an optional Pollinations image; requires a bearer JWT |
| DELETE | `/api/accounts/:id` | Disconnect an owned account; requires a bearer JWT and the local MongoDB account ID |

Supported OAuth platforms are `twitter`, `linkedin`, `facebook`, and `instagram`. Registration requires a nonblank name, a valid email, and a password of at least eight characters and no more than 72 UTF-8 bytes. Email addresses are trimmed and normalized to lowercase.

JWTs expire after 30 days. Rotating `JWT_SECRET` invalidates existing backend tokens. The middleware rejects expired, malformed, incorrectly signed tokens and tokens whose user no longer exists.

Disconnecting a Zernio-linked account disconnects it at the provider before deleting the owned MongoDB record. A provider 404 means it is already disconnected, so local cleanup can continue; other provider failures return 502 and keep the local record for retry. Local-only accounts created by `addAccount` can be removed without a Zernio call. Invalid account IDs return 400; missing or foreign accounts return 404.

## AI generation

Send `{ "prompt": "Launch our new coffee", "tone": "Professional", "generateImage": true }` to `/api/posts/generate` with a backend bearer JWT. Prompts must contain 1–2000 characters; tone is optional and defaults to Professional. Set `generateImage` to false or omit it for text-only generation.

Text uses your existing Gemini model through the [Interactions API](https://ai.google.dev/gemini-api/docs/text-generation), with `input` and `output_text`. Images use only Pollinations' documented `GET /image/{prompt}` endpoint and the `tongyi-mai/z-image-turbo` model. Configure `GEMINI_API_KEY` and the existing case-sensitive `Polination_API_KEY` in the ignored backend `.env`; Pollinations requires an `sk_` secret key.

The image helper authenticates with a backend Authorization header and returns the provider's public `Link: ...; rel="enclosure"` media URL. It does not put the key in a returned URL. Pollinations owns the stored image's lifetime; expired media URLs can return 404. The model is not paid-only, but account Pollen balance, key permissions, and quota still apply. Image failures, including quota errors, preserve the text generation and add `imageWarning` to the 201 response. Successful generations are stored in the Generation collection.

### Image credit settings

The image helper requests one 1024×1024 image using Z-Image Turbo and a fixed seed of 0. Identical requests can reuse the provider cache when available. Each call sends one generation request with a 100-second timeout; it does not retry failed generation calls or poll the image-generation endpoint. Text-only requests do not call Pollinations.

Leonardo's settings are a reference, not Pollinations parameters. The supplied Pollinations API documents `quality` for GPT Image and specific Grok models, not Z-Image Turbo; sending `quality: LOW` would not configure this model. It also does not document `quantity`, `prompt_enhance`, or `public` for this endpoint. The returned stored media URL is public, so this implementation does not provide Leonardo's `public: false` behavior. Cache use and Pollen billing remain controlled by Pollinations; a new prompt can consume credits.

## Review fixes

- Corrected syntax errors, variable misspellings, Zernio request/response shapes, and the stored `zernioProfileId` field.
- Corrected account platform validation and the `connected` status default.
- Reused only the current user's Zernio profile. New profiles use the MongoDB user ID as their external ID and an idempotency key for safe retries.
- Scoped account updates to the current user, checked upstream account ownership, followed pagination, and excluded access/refresh tokens from responses.
- Removed fallback credentials, validated registration/login inputs before database queries, handled duplicate-email races, and masked internal server errors.
- Added a unique compound account index to prevent duplicate remote accounts for the same user. Existing duplicates must be resolved before MongoDB can build this index; review checks found none.
- Corrected the default port and package entry point. TypeScript no longer emits output on a failed build.

## Validation

Run `npm test` and `npm run build`. Tests use isolated model/provider fixtures and temporary HTTP servers; they do not create real database users or provider profiles. Coverage includes authentication success/failure paths, ownership checks, account validation, provider pagination/errors, global error handling, and startup configuration failures.

Live connectivity checks use MongoDB ping and read-only Zernio profile/account requests. A complete social OAuth flow still requires a user to authorize the platform in a browser; these tests do not simulate that consent or publish posts.

## Remaining integration work

The frontend still uses Clerk. Per the current development decision, this backend continues to accept its own JWTs; a Clerk session does not authenticate these routes. The unused legacy frontend Axios client also defaults to `/api/v1`, while these routes use `/api/auth` and `/api/oauth`. Frontend API integration must choose a consistent authentication method and base path before wiring the real account UI. Existing frontend demos are unchanged.
