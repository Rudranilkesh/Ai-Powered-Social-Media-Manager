# Frontend and backend integration

The workspace uses the Express API and MongoDB for its application data. Browser state is no longer used as the source of truth for accounts, generations, or the publishing queue.

## Features and endpoints

| Screen or action | Backend integration |
| --- | --- |
| Dashboard and signed-in landing preview | `GET /api/dashboard`: owner-scoped counts and the newest 10 activity events |
| Accounts | `GET /api/accounts`, `GET /api/oauth/:platform/url`, `GET /api/oauth/sync`, `DELETE /api/accounts/:id` |
| AI Studio | `POST /api/posts/generate`, `GET /api/posts/generations` |
| Scheduler | `POST /api/posts`, `GET /api/posts` |
| Activity API | `GET /api/activity`; the dashboard also includes activity in its aggregate response |
| Sign-in and sign-up | Clerk session, then `GET /api/auth/me` to resolve the MongoDB user |
| Billing | Frontend preview at `/billing`; no payment provider, checkout, trial, or plan-changing API |

Static descriptions, navigation labels, and planned billing copy remain static. Landing metrics and activity use the signed-in user's API data. Signed-out visitors see a sign-in prompt instead of sample results. Fabricated testimonials and application dummy fixtures have been removed.

## Authentication and data refresh

The application is wrapped in Clerk, the application AuthContext, and an account-scoped TanStack Query provider. API requests obtain a fresh Clerk session token. The API validates that session and scopes queries to the resolved MongoDB user ID.

Each user receives a separate query client. Leaving a session cancels its queries and clears its cache. Queries pass cancellation signals to Axios. Successful mutations refresh the affected lists and dashboard; failed operations do not create local success records. Mutations are not retried automatically.

The dashboard and queue refresh every 30 seconds while the page is active. There are also manual refresh controls. Initial loading, empty data, retained stale data, and retryable request errors have separate visible states.

## Account connections

A connection opens the backend-supplied HTTPS authorization URL. The backend creates/reuses a Zernio profile owned by the current user. The callback returns to `/accounts?connection=complete`, which syncs the verified provider accounts.

Sync fetches all provider pages before reconciling local records. It ignores foreign profiles and unsupported platforms, and marks remotely absent accounts disconnected. Only connected records with a provider account ID are eligible for scheduling.

The old manual `POST /api/accounts` endpoint returns 410 with instructions to use OAuth. It cannot create an unverified connected account.

Disconnect requires confirmation in the UI and a successful backend/provider result before removing the account from the visible list.

## Generation and media

Gemini generates text. Pollinations is used only when an image is requested. The image toggle defaults to off.

One optional image is requested with the configured fixed model, 1024 by 1024 dimensions, and seed 0. There is no automatic image retry or batch generation. Provider usage limits and costs still apply; the billing preview does not grant AI credits.

Generated image bytes are sent directly to Cloudinary before the generation is saved in MongoDB. Cloudinary receives the image directly instead of fetching a provider media URL. The provider response is capped at 10 MB; its data URI stays on the backend. If an optional image fails, the text is still saved and the UI explains that the image was unavailable. Failed text generation reports an error instead of adding a fake history card.

Scheduling a saved generation reuses its permanent media URL and allows editing the caption first. Manual media uploads use multipart form data under the `media` field, with a 10 MB limit. Previews show the whole image using `object-contain`.

## Scheduling and publication

The browser sends `content`, `platforms`, and an ISO UTC `scheduledFor`. The MongoDB schema retains its existing `scheduledfor` field; the frontend normalizes that field when reading records.

Both client and server validate nonblank content, selected connected platforms, and a future date/time. The backend enforces the 280-unit JavaScript string length limit for Twitter. The frontend also applies a limit of 2200 for Instagram and 3000 otherwise. Both layers require media for Instagram. Browser date/time inputs use the user's displayed local timezone.

The normal server initializes the scheduler once. Every minute it evaluates due jobs and checks accepted pending publications:

- `scheduled`: saved locally and awaiting its publishing time.
- `publishing`: accepted by the provider; its persisted provider ID is polled without creating another post.
- `published`: provider-confirmed publication, with a local confirmation timestamp.
- `failed`: visible under Needs attention, with a safe explanation.
- `draft`: retained for existing API records and shown under Needs attention.

All selected platforms must still be connected at publication time. Partial publication is not labelled fully published. Publication requests use a stable provider idempotency key based on the stored post ID.

If a request outcome is uncertain, check the queue and social accounts before scheduling another copy. There is no automatic user-facing retry of a failed publication. Run one scheduler-enabled server instance in this development setup; distributed worker locking and durable job infrastructure are outside this integration.

## Local configuration and startup

Keep actual credentials in ignored environment files. Do not place backend secrets in any `VITE_` variable.

Frontend configuration:

- `VITE_CLERK_PUBLISHABLE_KEY`
- `VITE_API_BASE_URL` (for example `http://localhost:5000`; the API client adds `/api` to a root URL)

Backend configuration:

- `FRONTEND_URL=http://localhost:5173` for this local setup
- `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` for the same Clerk instance
- `MONGODB_URI`
- `ZERNIO_API_KEY`
- `GEMINI_API_KEY`
- `Polination_API_KEY` (the existing project spelling)
- Cloudinary configuration from `backend/config/cloudinary.ts`; the key needs upload/create access to `ai-generations` and `SocialSyncAI`
- Optional `PORT` (defaults to 5000)

Run in separate terminals:

```powershell
cd E:\final-year-project\Ai-Powered-Social-Media-Manager\backend
npm.cmd run server
```

```powershell
cd E:\final-year-project\Ai-Powered-Social-Media-Manager\frontend
npm.cmd run dev
```

Use `http://localhost:5173` consistently with the configured Clerk authorized origin. Backend `npm.cmd start` runs without watching, and `npm.cmd run build` followed by `npm.cmd run start:prod` uses compiled JavaScript. Production hosting also needs an SPA route fallback for browser refreshes.

## Validation

Automated tests exercise authenticated API contracts, multipart uploads, owner scoping, provider failures, asynchronous publishing, dashboard counts, OAuth callbacks, UI mutation timing, and query-cache isolation under React StrictMode. Tests use fake provider responses and do not publish to real social accounts.

Run:

```powershell
# backend
npm.cmd test
npm.cmd run build

# frontend
npm.cmd test
npm.cmd run lint
npm.cmd run build
```

Manual browser checks require the account owner:

1. Sign in and open Dashboard. A new workspace correctly has zero counts.
2. Connect a social account and complete the provider's authorization. Sync and refresh; the account should remain present.
3. Generate a caption with the image toggle off. Refresh AI Studio and confirm it remains in history.
4. Optionally request one image and verify the saved preview.
5. Schedule a post only when ready for it to publish to the selected social account. Refresh the queue, then observe provider-confirmed publication or a visible failure.
6. Sign out and sign in with a different account; the earlier workspace's records must not appear.
7. Open Billing preview and confirm checkout is unavailable and no payment is requested.

Real social authorization and publication cannot be proven by mocks or read-only provider checks. Completion of those browser steps depends on the owner's accounts, provider permissions, and quota.

## Live verification on 18 November 2026

The owner confirmed that the signed-in dashboard loads successfully. Live controller checks passed for Gemini text, one optional Pollinations image, direct upload to Cloudinary, an HTTP 200 image preview, and generation history saved in MongoDB.

Scheduling a saved generation reused its permanent Cloudinary URL. A local HTTP fixture passed a real multipart file through the production Multer middleware and scheduling controller, uploaded it to Cloudinary, and saved the queued post in MongoDB. Queue reads were verified against the fixture owner, and a different owner received no fixture records. These business-flow tests used an isolated test owner; real Clerk sign-in was confirmed separately in the browser.

Cloudinary upload/create and deletion checks now pass for both `ai-generations` and `SocialSyncAI`, following the owner's key-role update. All temporary database records and Cloudinary assets were removed. Test schedules used the year 2099 and were deleted; no real social publication was performed. Social OAuth consent and publication still require the owner's social accounts.

Automated validation passed: 160 backend tests, 41 frontend tests, frontend lint, and both production builds. Frontend assets were checked for backend credentials. Vite still reports its existing JavaScript chunk-size warning.

Dependency audit: the backend runtime audit reports zero vulnerabilities. The frontend audit reports four high-severity dependency entries from [GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf), affecting `picomatch` 4.0.7 through the build tooling. The advisory currently lists no patched version, and 4.0.7 remains the latest published 4.x release. No application source imports `picomatch`, `tinyglobby`, or `fast-glob`; this does not prove the development tooling is unaffected. Keep this advisory open for an upstream patch.

## Implementation references

- [TanStack Query quick start](https://tanstack.com/query/latest/docs/framework/react/quick-start)
- [Pollinations image API](https://gen.pollinations.ai/docs)
- [Zernio posts API](https://docs.zernio.com/posts/list-posts)
- [Project Clerk integration](CLERK_AUTHENTICATION.md)
