# SocialSync AI Backend

The Express API verifies Clerk sessions and uses the resolved MongoDB user to authorize workspace access. It manages connected social accounts through Zernio, creates and saves generations, receives scheduling requests, and reads dashboard data. A minute-based cron task in the same Node process submits due posts and reconciles accepted provider jobs.

## Local setup

Install dependencies with `npm install` in this directory. Use the ignored `.env` file for configuration. Start the development watcher with `npm run server`. Run `npm start` for the TypeScript entry point without watching, or run `npm run build` followed by `npm run start:prod` to run compiled JavaScript. The default port is 5000.

| Environment variable | Role |
| --- | --- |
| `MONGODB_URI` | MongoDB connection and database selection |
| `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY` | Keys for the same Clerk instance used by the frontend |
| `FRONTEND_URL` | Exact frontend origin for CORS, token authorized party, and account return location |
| `CLERK_JWT_KEY` | Optional PEM public key for local session verification |
| `ZERNIO_API_KEY` | Server-side provider profile, connection, account, and publication requests |
| `GEMINI_API_KEY` | Gemini text generation |
| `Polination_API_KEY` | Pollinations image generation using the existing case-sensitive variable name |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Image and video persistence. Ensure the provider key has upload access. |
| `PORT` | Optional backend HTTP port |

The backend explicitly builds User indexes after connecting to MongoDB and before listening. Use live Clerk keys and an HTTPS frontend origin in production. The Clerk publishable key can be configured in the browser; server credentials belong in server environment configuration.

Use a dedicated MongoDB user with `readWrite` on the database named in `MONGODB_URI`.

## Mounted API

| Method and route | Current behavior |
| --- | --- |
| `GET /` | Process liveness message |
| `POST /api/auth/login`, `POST /api/auth/register` | Retired with HTTP 410. Clerk handles normal sign-in and registration. |
| `GET /api/auth/me` | Verify a Clerk session and resolve the local user |
| `POST /api/auth/link` | Prove legacy workspace ownership using a verified Clerk identity and the old password |
| `GET /api/oauth/:platform/url` | Request a Zernio-managed authorization URL |
| `GET /api/oauth/sync` | Synchronize provider accounts for the owned Zernio profile |
| `GET /api/accounts` | List owned account metadata without access or refresh tokens |
| `POST /api/accounts` | Protected retired action, HTTP 410 |
| `DELETE /api/accounts/:id` | Disconnect a provider account and remove the owned local record |
| `POST /api/posts/generate` | Save Gemini text and an optional Cloudinary-hosted Pollinations image |
| `GET /api/posts/generations` | List owned saved generations, newest first |
| `POST /api/posts/rewrite` | Return an AI caption suggestion |
| `GET /api/posts/media`, `POST /api/posts/media` | Read the owned media library or upload an attachment |
| `POST /api/posts/drafts`, `PATCH /api/posts/drafts/:id` | Create or update an owned draft |
| `POST /api/posts/drafts/:id/schedule` | Schedule the expected revision of an owned draft |
| `POST /api/posts` | Save a future schedule from JSON or multipart with optional `media` file |
| `GET /api/posts` | List owned posts and their publication states |
| `PATCH /api/posts/:id/schedule` | Reschedule an eligible owned post |
| `POST /api/posts/:id/destinations/:destinationId/retry` | Queue one failed destination for retry |
| `GET /api/posts/:id/insights` | Read metrics for an owned published post. Send `refresh=true` to check the provider again. |
| `GET /api/activity` | List the latest ten owned activity records |
| `GET /api/dashboard` | Read owned counts and recent activity |

Business endpoints require a Clerk bearer session. Linking verifies Clerk identity before local account resolution. The other protected endpoints also resolve a MongoDB user.

Optional generated image bytes go from Pollinations to the server to Cloudinary. MongoDB stores the returned media URL. Image failures can preserve valid generated text and return `imageWarning`. Manual scheduling uploads are limited to one 10 MiB raster image or video. Scheduling accepts uploads and saved media owned by the user. The scheduler only submits upload URLs from the configured Cloudinary cloud.

Per-user limits in each process allow 8 AI requests, 12 uploads or scheduling actions, and 30 OAuth or Insights requests per minute. These limits are separate from the provider quotas. The current limits use process memory, so deployments with multiple backend replicas need a shared rate-limit store.

Review the [system and module documentation](../docs/README.md) for implementation details and source-backed diagrams. Run `npm test` and `npm run build` from this directory. The tests use controlled provider and database fixtures. Live social authorization and delivery require authorized accounts and provider permissions.
