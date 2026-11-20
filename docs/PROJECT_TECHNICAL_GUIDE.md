# SocialSync AI Technical Guide

Implementation reference for the current repository, reviewed on 20 November 2026. This guide explains what the application implements, how its data moves, and what remains to be built. The Word documents in this folder present these topics separately for project explanation and assessment. The diagrams cover application business data; provider internals, DNS, transport acknowledgements, and optional third-party telemetry are outside their boundary.

## 0 Documentation Index

Read Project Overview first, then System Architecture, Data Flow Diagrams, and Database Design. Module Documentation is the route and code map. The interview guide turns these implementation details into spoken explanations and deeper follow-up answers.

| Word document | Purpose |
| --- | --- |
| 00_Documentation_Index.docx | Reading order and document navigation |
| 01_PRD.docx | Current product requirements and remaining scope |
| 02_Project_Overview.docx | Explain the product and its implemented stack |
| 03_Data_Flow_Diagrams.docx | Context and detailed flows with a symbol key |
| 04_System_Architecture.docx | Runtime boundaries, integrations, and failure behavior |
| 05_Database_Design.docx | Actual Mongoose models, fields, indexes, and references |
| 06_Module_Documentation.docx | Frontend modules and mounted HTTP API contracts |
| 07_Development_Work_Plan.docx | Implemented capabilities and prioritized remaining work |
| 08_Interview_Questions_and_Answers.docx | Project-specific interview and viva preparation |

The diagram flow register maps each arrow to its source and destination, payload, and code evidence. Diagram source files are supplied so that future code changes can be reflected without guessing. LOGIN_RESILIENCE_REVIEW.md is a dated review of the authentication boundary, not a certificate that the whole application is production ready.

## 1 Product Requirements

### Product purpose

SocialSync AI helps an individual creator connect social accounts, generate a caption with optional imagery, choose a publishing time, and inspect the resulting publication status. The user reviews the text and explicitly schedules a post. Generating content alone never publishes it.

The application is a working development implementation with external service dependencies. It has individual user workspaces. It does not yet implement team membership, organization roles, paid subscription enforcement, or a separate administrator application.

### Implemented functional requirements

| Requirement | Current behavior | Evidence |
| --- | --- | --- |
| Sign in and sign up | Styled Clerk forms, backend session verification, MongoDB user resolution | Login.tsx, AuthContext.tsx, auth.middlewares.ts, authService.ts |
| Keep data owned by its user | Controllers filter by the authenticated MongoDB user ID | Backend controllers and connectedAccounts.ts |
| Connect social accounts | Obtain a Zernio authorization URL, navigate to consent, then sync trusted account metadata | Accountss.tsx and socialAuth.controller.ts |
| Disconnect an account | Check ownership, disconnect remotely, then delete the local account record | account.Controller.ts |
| Generate content | Gemini produces caption text and an image prompt; optional Pollinations image is uploaded to Cloudinary | post.controller.ts and pollinations.service.ts |
| Save generation history | Save and list Generation documents separately from scheduled Post documents | Generations.ts and post.controller.ts |
| Schedule content | Validate content, future time, connected platforms, and media; save a Post | Scheduler.tsx and schedulePost |
| Publish due posts | An in-process cron task submits due posts through Zernio and reconciles accepted asynchronous jobs | schedulerService.ts |
| Read queue and history | API-backed upcoming, published, and needs-attention panels | queries.ts, Scheduler.tsx, PostQueuePanel.tsx |
| Read dashboard and activity | Owner-scoped counts and the latest ten activity records | dashboardController.ts and activityController.ts |
| Display plan choices | Public billing preview with checkout disabled for paid plans | Billing.tsx and config/plans.ts |

### Scope boundaries

Post APIs currently support creating and listing records. They do not provide PATCH, DELETE, cancel, or reschedule endpoints for posts. The backend accepts a draft status when creating a post, but there is no complete draft editing workflow. There are no separate scheduleJobs, postTargets, analyticsSnapshots, subscription, or organization collections.

Billing is a frontend preview. Prices in the plan configuration do not start a trial or collect payment. AI_REPLY exists in the ActivityLog schema and a display label, but there is no implemented automatic reply service. Dashboard counters describe saved workspace records; they are not social engagement analytics such as impressions or likes.

### Validation and acceptance criteria

A generation request requires a nonblank prompt of at most 2000 characters, a nonblank tone of at most 50 characters, and a boolean generateImage when supplied. The default tone is Professional and images are off by default. Empty text from Gemini returns an error. If optional image generation or its Cloudinary upload fails, valid text is still saved and returned with imageWarning.

A scheduled post requires nonblank content, at least one supported platform, a valid future scheduledFor string, and draft or scheduled status. Every selected platform must have an owned connected account with a nonempty provider account ID. Instagram requires media. Uploaded media is limited to one file of 10 MiB; the upload filter accepts image or video MIME types, and the controller checks Cloudinary's returned resource type.

The server enforces 280 JavaScript string units for Twitter content. The frontend additionally applies 2200 for Instagram and 3000 otherwise. Those additional frontend limits are not equivalent backend guarantees. They also do not constitute a complete implementation of each social platform's weighted character, codec, duration, or media rules.

### Nonfunctional expectations

Authentication and owned-data access are implemented controls. Production additionally requires deployment TLS, correctly configured live Clerk keys and frontend origin, provider permissions, recovery procedures, capacity planning, and operational monitoring.

The earlier proposed requirement of common reads under two seconds at a small demo scale is an unvalidated performance goal, excluding provider latency. No authenticated login latency SLO, concurrency capacity, or measured production availability target is established by this codebase. Transport timeouts must not be presented as performance measurements.

The current scheduler and linking limiter are designed for one backend process. Multiple scheduler-enabled instances require distributed coordination. Activity logging is best effort and is not a transactional security audit trail.

## 2 Project Overview

### Explain the project in one minute

SocialSync AI is a web application for creating and scheduling social media content. A user signs in through Clerk, connects supported social accounts through Zernio, and writes a post or generates one with Gemini. Optional AI images come from Pollinations and are stored in Cloudinary. The backend saves content and scheduling metadata in MongoDB. A cron task inside the Express server checks due posts every minute, sends publication requests through Zernio, and updates the visible status. The dashboard displays the user's own saved counts and recent activity.

### Technology map

| Technology | Actual responsibility |
| --- | --- |
| React 19 and TypeScript | Browser UI and typed frontend contracts |
| Vite 8 and Tailwind CSS 4 | Development/build tooling and styling |
| React Router | Public and protected page navigation |
| Clerk React and Clerk backend SDK | Hosted identity flow and server-side session verification |
| TanStack Query and Axios | Server data cache, mutations, refresh, and authenticated HTTP |
| Node.js, Express 5, and TypeScript | HTTP application and server-side integration logic |
| MongoDB and Mongoose | Five document models and owner-scoped persistence |
| Google Gemini via @google/genai | Text generation and complementary image-prompt generation |
| Pollinations | Optional image generation only |
| Cloudinary and Multer | Persistent media hosting and bounded in-memory uploads |
| Zernio | Social authorization URLs, account metadata, and publication/status operations |
| node-cron | Minute-based checks inside the same backend process |
| Node test runner, Vitest, and Testing Library | Local model, provider, API, and frontend fixtures |

These are repository dependencies and responsibilities. Their presence does not imply all available library capabilities are used. There is no OpenAI client in the implemented generation path, and no Redis or BullMQ worker in the scheduler.

### A complete user journey

1. The user opens the public home page and chooses sign in or sign up.
2. Clerk handles credentials and verification in the browser. The app obtains a Clerk session token.
3. The browser calls GET /api/auth/me. The backend verifies the session and resolves the local MongoDB user.
4. In Accounts, the user chooses a platform. The API asks Zernio for a connection URL scoped to that user's provider profile.
5. The browser navigates to the provider-managed authorization flow. Returning to /accounts?connection=complete triggers a protected sync, not an automatic assumption that authorization succeeded.
6. The user generates content or writes it manually, reviews it, selects connected platforms, and chooses a future date and time.
7. The backend saves a Post. The queue displays the saved API response and refreshes from the server.
8. When the server is running, cron finds due scheduled posts, checks the accounts again, and requests publication through Zernio.
9. Confirmed results update the Post and attempt to write an activity record. The queue and dashboard reload those stored results.

### Public and protected pages

The public routes are /, /login/*, /signup/*, and /billing. Dashboard, Accounts, Scheduler, and AI Composer are nested inside ProtectedRoute. A signed-in Clerk session is followed by backend account synchronization before workspace access is granted. An account requiring legacy linking sees the linking screen.

The landing page's marketing text and plan definitions are static. Its workspace summary uses the signed-in user's dashboard API data; signed-out visitors see placeholders and a sign-in prompt, not fabricated activity or other users' statistics.

## 3 Data Flow Diagrams

### Diagram boundary and notation

The context view treats SocialSync AI as one process and shows its user and external services. MongoDB is internal to that system boundary and therefore appears in the detailed data flow view, not as an external actor in the context view.

The DFDs use Yourdon and DeMarco notation consistently: a circle represents a process, a rectangle an external entity, two parallel lines a data store, and a labelled one-way arrow a data flow. A DFD describes data transformation and movement. It is not a control-flow chart; it does not use decision diamonds to represent validation decisions.

The level one model may aggregate the five MongoDB collections into one workspace data store to keep the overview readable. The database document expands that store into the actual models. Detailed feature views expand generation and publishing without inventing an additional queue or database.

### Reading the flows

Authentication exchanges between the browser and Clerk are distinct from backend profile or signing-key lookups. A normal sign-in password is not sent to the SocialSync AI Express login endpoint. Legacy account linking is the exceptional password-proof request and is separately protected and rate limited.

Generation has a text branch and an optional image branch. Gemini returns caption text and, when parseable, imagePrompt. Pollinations receives the image prompt and returns image bytes. The backend uploads those bytes to Cloudinary and stores the returned mediaUrl in Generation. The browser later requests the hosted image for display.

Scheduling has two media inputs: a new file or an existing HTTPS media URL. New files enter the backend's bounded Multer buffer before the controller uploads them to Cloudinary. Reusing a saved generation's mediaUrl does not regenerate or reupload the image. The Post stores the content copy and media reference independently of Generation.

Publishing reads due posts and eligible accounts from MongoDB. It sends content, account IDs, and an optional media URL to Zernio. It writes returned provider references and normalized status into the Post. Subsequent status checks for accepted asynchronous jobs do not send a second create request.

The flow register supplied with the diagrams states the source, destination, payload, and code evidence for every arrow. A reverse arrow is a separate return-data flow; proximity or crossing without a junction does not connect unrelated flows.

### Data exposed outside the application

| Destination | Business data sent there |
| --- | --- |
| Clerk | Browser sign-in/verification data; backend profile and signing-key requests |
| Gemini | User prompt, selected tone, and generation instructions |
| Pollinations | Complementary image prompt, model and dimension settings |
| Cloudinary | Generated image bytes or user-uploaded image/video bytes |
| Zernio | Per-user provider profile metadata, connection requests, account identifiers, post text, selected destinations, and optional media URL |
| Media host | Browser requests for media URLs displayed in the workspace |

The application supplies server-side provider credentials through its SDK or Authorization headers; it does not return those secret keys in generation or account responses. A reused HTTPS media URL can point outside Cloudinary, so the browser or publishing provider can also depend on that external media host.

## 4 System Architecture

### Runtime structure

The application has a React single-page frontend and one modular Express backend. It is not a microservice deployment. Routes delegate to controllers, shared services perform identity/account/publication operations, and Mongoose models define persistence. The cron callback runs in the same Node process as the HTTP server. There is no separate worker process, message broker, or Redis connection in the implementation.

In local development, Vite listens on 5173 and proxies /api to the backend on 5000. In production, the frontend build needs SPA route fallback, an HTTPS API location, and a frontend origin matching both CORS and Clerk's authorized-party configuration. These are deployment requirements, not a claim that a production host is provisioned.

The container diagram identifies applications, data stores, external systems, and communication protocols. The detailed architecture views show browser requests, backend persistence, the scheduler, and the provider-managed handoff from Zernio to connected social platforms. They do not imply that C4 containers are Docker containers or that separate boxes are separate deployed microservices.

### Startup and request handling

The server loads environment configuration, validates Clerk settings and the port, awaits the MongoDB connection, and explicitly builds User indexes before it listens. It then registers CORS, a 100 KB JSON parser, no-store/nosniff API headers, mounted routers, the cron task, and the global error handler. GET / returns a liveness message; it is not a complete database readiness probe after startup.

Authenticated requests carry an explicit Bearer session token. Cookie-only API authentication is rejected. Clerk's backend SDK checks the configured issuer and authorized frontend and only accepts session tokens. An optional CLERK_JWT_KEY enables local verification; otherwise signing keys can be fetched or cached by the SDK. User profile retrieval is a distinct Clerk API operation.

### Identity and ownership

Clerk's user ID is a string. User._id is a MongoDB ObjectId. The verified Clerk ID is mapped to a User and all normal business records use that MongoDB ID as their owner. Existing users are resolved locally; first-time resolution obtains the verified primary email and name from Clerk. A matching old email does not silently transfer an existing workspace.

Legacy linking requires an authenticated Clerk identity with the matching verified primary email and the original workspace password. Bcrypt compares the old hash, and a conditional MongoDB update attaches clerkUserId while removing password. This path has five attempts per Clerk user per fifteen minutes in one process. Normal Clerk sign-in does not use that bcrypt path. POST /api/auth/login and /register return 410 and issue no legacy token.

The frontend gets a fresh token for each authenticated API request and limits the destination to its configured API origin and base path before attaching the token. Old profile requests are cancelled when the session changes. Application code removes old local-storage demo credentials rather than writing replacement JWTs there. Clerk manages its own browser session state.

### Frontend data synchronization

The provider order is BrowserRouter, Clerk AuthProvider, backend AuthContextProvider, and ApiQueryProvider. Query clients are scoped to the backend user ID; unmounting cancels queries and clears cached data. Requests use AbortSignal where supplied. Queries have a 15-second stale time and at most one configured retry for eligible failures. Mutations do not automatically retry.

Posts and dashboard queries poll every 30 seconds. Successful generation, scheduling, synchronization, and disconnect actions update or invalidate the corresponding query cache. Toasts report pending and actual success/error outcomes; they are feedback, not persistence. There are no WebSocket or server-sent-event channels in this flow.

### Social account connection

The backend reuses a saved Zernio profile ID or finds/creates a profile whose externalId is the user's MongoDB ID. Profile creation carries a stable idempotency key. The requested callback is derived from FRONTEND_URL and returns to /accounts?connection=complete. Zernio manages platform authorization. Its returned URL can lead to the platform's own consent page or to a hosted provider flow. Express supplies the URL and handles synchronization after the browser returns.

After return, the frontend calls GET /api/oauth/sync. The server fetches all account pages for the current provider profile, rejects repeated cursors and foreign-profile records, upserts owned records, and marks missing remote accounts disconnected after a complete fetch. Fetch failure occurs before reconciliation writes. The overall operation is not a database transaction, so a later database write failure is not an all-or-nothing sync guarantee.

Disconnect validates the local ObjectId and ownership. A linked provider account is deleted remotely before the local record is removed. A provider 404 permits local cleanup; other provider failures retain the local record and return 502. Manual account creation through POST /api/accounts is retired with 410.

### Text image and media storage

The current Gemini call uses GoogleGenAI.interactions.create with model string gemini-4-hydrogen and a 45-second SDK HTTP timeout. That is the configured identifier in this revision, not a guarantee of availability or quota for every provider account. The prompt requests JSON containing content and imagePrompt. The controller attempts to parse it and falls back to raw text when parsing fails; it does not enforce a strict JSON response schema.

The optional Pollinations request is GET https://gen.pollinations.ai/image/{encodedPrompt}, with model tongyi-mai/z-image-turbo, width 1024, height 1024, and seed 0. It sends one request with a 100-second timeout and checks JPEG/PNG/WebP content type, nonempty data, and a 10 MiB streamed response limit. It does not use Leonardo parameters, generate video, poll an image job, or retry the image endpoint automatically. Provider pricing, caching, and free-tier availability are external policies.

Generated bytes become a server-only data URI and are uploaded to Cloudinary's ai-generations folder. Uploaded scheduling files use a memory buffer and Cloudinary upload_stream with resource_type auto in SocialSyncAI. Only the resulting URL and media type are persisted in MongoDB. Cloudinary secure_url means HTTPS; it does not by itself mean private or authenticated media delivery. Cloudinary public IDs are not stored in a dedicated asset model, and automatic orphan-asset cleanup is absent.

### Time and publication lifecycle

The browser interprets date/time input in its local timezone and sends an ISO instant using toISOString. The request field is scheduledFor. The MongoDB schema field is scheduledfor, and the frontend normalizes it back to scheduledFor. There is no separate persisted IANA timezone field.

Cron uses * * * * * and noOverlap true. Each run finds due scheduled posts and publishing posts. Drafts are not submitted. Before a new publication request it resolves owned connected accounts again, including supported legacy platform aliases. It can send to multiple matching account IDs for the selected platforms; it is not restricted by a one-account-per-platform database rule.

For a due post, Zernio receives publishNow true, content, account IDs, and optional mediaItems containing a media URL. The request carries Idempotency-Key socialsync-post-{MongoPostId}. This is a provider request key, not a separate MongoDB job record or a proven exactly-once guarantee.

| Condition | Local result |
| --- | --- |
| Provider confirms published | published, publishedAt set from application time, activity attempted |
| Provider accepts scheduled or publishing with an ID | publishing; later runs get the existing provider post status |
| Provider returns partial or another failure status | failed with a safe explanation; some destinations may already have published |
| New create request has an uncertain/error outcome | failed; no automatic second create request |
| Transient status-check error | Keep publishing for later reconciliation |
| Accepted job is missing remotely with 404 | failed with a safe explanation |
| Publishing record has no provider reference | failed without sending another copy |
| A selected account is no longer eligible | failed before creating a provider publication |

If the server is down at the chosen time, it cannot publish then. Persisted overdue scheduled posts can be found after the server resumes and a cron run occurs. There is no guarantee of execution at the exact requested second or within one minute under load. Processing is sequential, remote calls can be slow, and noOverlap is local to one process. Distributed claims, leases, and durable worker infrastructure are future work.

### Failures security and known gaps

Provider and database errors are generally converted into safe client messages. The global handler preserves valid 400-599 statuses, maps upload errors, and hides 5xx details. Activity writes are best effort; their failure does not undo a confirmed generation or publication. File hosting and MongoDB writes are not an atomic transaction, so upload success followed by a database failure can leave an orphan asset.

The authentication review reproduced a frontend race: an old account-linking POST response can replace the result for a newer session and leave the UI loading. The current session guard prevents displaying the old user's workspace; the obsolete mutation completion still needs a guard. This documentation change does not fix that runtime behavior.

Other remaining gaps include deployment-wide rate limits, a defined legacy recovery procedure, stricter generation-output validation, backend enforcement of all platform-specific constraints, pagination for history/list endpoints, per-user generation budgets, operational metrics, and verified production provider settings. No administrator roles, automated AI replies, subscription enforcement, or platform engagement analytics should be claimed as implemented.

## 5 Database Design

### Actual persistence model

There are five Mongoose models: User, Account, Generation, Post, and ActivityLog. Their default collection names are users, accounts, generations, posts, and activitylogs. The database name comes from MONGODB_URI; it is not hardcoded by a model. All five schemas enable createdAt and updatedAt timestamps and use MongoDB ObjectIds as document IDs.

The accompanying schema tables are generated from the actual Mongoose schemas. ObjectId ref describes a logical relationship used by application queries and populate. It is not a relational foreign-key constraint, cascading delete rule, or guarantee that MongoDB rejects dangling references.

### Ownership and references

User has zero or more Accounts, Generations, Posts, and ActivityLogs; each of those child records requires its user reference. An ActivityLog may refer to one Post through optional relatedPost; one Post can have many related activity records. There is no direct Generation-to-Post reference. Scheduling a generation copies content and media fields into a new Post.

User.email is normalized and unique. User.clerkUserId has a unique sparse index so legacy records can exist without it. Account has a unique partial compound index on user and zernioAccountId when the provider ID is a string. Other proposed compound indexes and worker lease fields from the earlier design are not present in these schemas.

### Important field details

User.password is optional, excluded from normal selection, and used only for legacy password proof. Current Clerk-created users have no application password hash. User.zernioProfileId is a provider reference. Account still declares legacy accessToken, refreshToken, and tokenExpiresAt fields, but the implemented Zernio sync writes metadata rather than those tokens, and account responses exclude access and refresh tokens. No application encryption implementation should be inferred from the legacy field names.

Post has content, platforms, required scheduledfor, optional mediaUrl/mediaType, providerPostId, publishedAt, and publishError. Its statuses are draft, scheduled, publishing, published, and failed. It has one aggregate publication status and provider post ID, not a separate status document per destination.

Generation stores prompt, content, tone, and optional mediaUrl/mediaType. Its declared mediaType enum is image and capitalized Video, although the implemented generation path only produces image. Post's video enum is lowercase video. This schema inconsistency is a maintenance issue, not an implemented video-generation feature.

ActivityLog declares POST_PUBLISHED, AI_REPLY, POST_SCHEDULED, POST_GENERATED, ACCOUNT_CONNECTED, ACCOUNT_DISCONNECTED, and POST_FAILED. The current activity service writes the six non-AI_REPLY actions. Optional platform and aiGeneratedText schema fields do not establish an AI reply workflow. Draft creation currently uses the POST_SCHEDULED activity action as well.

### Retention and privacy

MongoDB stores prompt and post text, user/profile identifiers, account metadata, schedules, media URLs, and activity descriptions. Multer's uploaded file buffer and generated image bytes are transient process memory. Media files reside at Cloudinary or another supplied HTTPS media host rather than inside MongoDB documents.

There is no implemented TTL policy, account-wide deletion cascade, dedicated media cleanup service, or automated Clerk-user webhook synchronization. Existing local names and emails are not continuously refreshed from Clerk after the User has been resolved. Retention, provider deletion, access policy for hosted media, and administrative recovery must be defined before sensitive production use.

## 6 Module Documentation

### Frontend module map

| Module | Responsibility | Main source |
| --- | --- | --- |
| Authentication providers | Clerk session, local user synchronization, loading/error/linking states | main.tsx, AuthProvider.tsx, context/AuthContext.tsx, ProtectedRoute.tsx |
| Server data | Owner-scoped query keys, cache reset, API mutations, invalidation | ApiQueryProvider.tsx, api/queries.ts, api/axios.ts |
| Home | Marketing sections and authenticated live summary | pages/Home.tsx and components/Home |
| Accounts | Provider redirect, sync, disconnect, real connected-account list | pages/Accountss.tsx |
| AI Composer | Prompt/tone/image controls, saved history, schedule dialog | pages/AiComposer.tsx, RecentGenerations.tsx, GenerationScheduleDialog.tsx |
| Scheduler | Local input validation, file preview/upload, persisted queue panels | pages/Scheduler.tsx, PostQueuePanel.tsx |
| Dashboard | Stored counts and recent activity | pages/Dashboard.tsx |
| Billing | Selected-plan preview with unavailable paid checkout | pages/Billing.tsx and config/plans.ts |

### Mounted backend HTTP API

All business paths below include the /api prefix. Except retired login/register and root liveness, routes require a verified Clerk session. The linking route requires Clerk authentication before local account resolution; the other protected business routes also require a resolved MongoDB user. See the generated route register for method, exact mounted path, controller, and authentication mode.

Generation input is JSON with prompt, optional tone, and optional boolean generateImage. Success is 201 with the saved generation and optional imageWarning. Scheduling accepts JSON or multipart data. It uses content, platforms, scheduledFor, and optional status. Multipart uploads use the exact media field name. Existing media reuse uses mediaUrl plus mediaType. Success is 201 with the saved Post using schema field scheduledfor.

GET /api/posts lists owned posts without backend pagination or guaranteed sort order. The frontend sorts the panels. GET /api/posts/generations lists owned generations newest first. GET /api/activity and the dashboard's activity portion return the latest ten records and populate relatedPost with content. Dashboard counts are separate database operations run with Promise.all; they are not a transactionally consistent snapshot across all collections.

GET /api/oauth/sync changes local account metadata despite being a GET endpoint. It is the current implementation, not an example of a side-effect-free read. A future API revision should consider an explicit mutation method. There are no backend billing, post update/delete, provider webhook, administrator, or AI reply routes.

### Errors and operational feedback

Validation errors use 400, unauthenticated access 401, unverified primary email can use 403, missing/foreign owned account lookup 404, required legacy linking 409, retired endpoints 410, oversized files 413, disallowed media 415, and linking throttling 429. Provider operations can return safe 502 or 503 errors; unexpected server failures use 500. Error payloads are not one universal schema: controllers commonly return JSON message, some auth paths add code, and the global handler can send plain text.

The frontend uses safe error helpers and inline form validation. Toasts show operation progress and confirmed outcomes. It does not invent a successful connection or queued post after an error. Query refresh can preserve the last successfully loaded data while showing a retry control.

### Local configuration and commands

The backend needs MONGODB_URI, CLERK_SECRET_KEY, CLERK_PUBLISHABLE_KEY, ZERNIO_API_KEY, and the appropriate FRONTEND_URL. Generation additionally needs GEMINI_API_KEY and the existing case-sensitive Polination_API_KEY. Cloudinary media persistence needs CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET, even though the current backend example file does not list those Cloudinary entries. PORT defaults to 5000. CLERK_JWT_KEY is an optional public signing key for local token verification.

The frontend needs VITE_CLERK_PUBLISHABLE_KEY and optionally VITE_API_BASE_URL, which defaults to /api. Server secret keys must never use a VITE_ name. Use ignored local environment files and keys from the same Clerk instance. The application checks key environment format and configured issuer/origin; that does not replace checking the actual provider instance configuration.

Run npm.cmd install in backend and frontend. Run npm.cmd run server inside backend and npm.cmd run dev inside frontend for local development. Backend production commands are npm.cmd run build followed by npm.cmd run start:prod. Frontend commands are npm.cmd run build and npm.cmd run preview for local build preview. The root dev:backend helper currently references a backend dev script that does not exist; use the explicit backend server command until that helper is corrected.

Backend TypeScript uses NodeNext imports with .js extensions that resolve to .ts during development and to compiled .js in dist. Editing source .ts files rather than emitted dist files avoids losing changes on rebuild.

## 7 Development Work Plan

### Implemented development foundation

The project has a routed React interface, Clerk authentication on both sides, owner-scoped MongoDB data, API-backed workspace pages, provider account connection/sync/disconnect, Gemini text generation, optional persisted imagery, upload-backed scheduling, cron publication reconciliation, and activity/dashboard views. These features depend on valid external credentials, quotas, permissions, and reachable services; implementation is not the same as a fresh live connectivity test.

### Prioritized remaining work

| Priority | Work | Completion evidence to require |
| --- | --- | --- |
| High | Guard obsolete legacy-link mutation responses | Old-session completion cannot replace a newer workspace; regression probe passes |
| High before migration | Define verified legacy recovery procedure and support route | Documented ownership checks and recovery access without email-only takeover |
| High before scaling | Distributed scheduler claims and shared linking limits | Two-instance tests avoid duplicate work and enforce the intended combined budget |
| High before paid or public scale | Generation budgets, quotas, and monitoring | Measured usage and safe behavior on provider/store failure |
| Medium | Enforce complete platform constraints on the server | Direct API calls cannot bypass the frontend's intended limits |
| Medium | Strong Gemini output schema and input safety controls | Malformed output is handled predictably without saving an unusable caption |
| Medium | Paginated post and generation history | Large fictional histories load within an agreed measured target |
| Medium | Draft editing, cancellation, and rescheduling contracts | Explicit owned state transitions and tests |
| Medium | Media ownership/retention and orphan cleanup | Confirmed file lifecycle with safe deletion and private delivery where required |
| Medium | Production readiness, metrics, and recovery drills | Defined SLOs, alerting, database/provider failure tests, and deployment runbook |
| Future product scope | Billing, teams, AI replies, engagement analytics | Actual models, routes, integrations, and acceptance tests before marketing as available |

### Testing and demonstration

Backend tests use the Node test runner with tsx. They exercise auth boundaries, account ownership, provider profiles and pagination, generation/media persistence, mounted routes, and scheduler state reconciliation with mocks and local fixtures. Frontend tests use Vitest, jsdom, and Testing Library for API destinations, auth transitions, query isolation, real response rendering, validation, notifications, and plan-preview behavior.

Use npm.cmd test and npm.cmd run build inside backend, and npm.cmd test, npm.cmd run lint, and npm.cmd run build inside frontend. These are commands to run against a configured checkout, not claims that every full-suite check was run during this documentation edit. The separate login resilience runner provides an offline scoped review and an opt-in known-failing mutation-race reproduction.

For a demonstration, first verify sign-in and an empty owned workspace, then connect a dedicated social test account, sync it, generate text, optionally generate one image, schedule a reviewed post, and inspect the actual provider outcome. Live AI generation or publishing can consume credits or post publicly, so it must be an explicit demonstration step rather than part of document generation. Do not use a simulated result as evidence of real social delivery.

### Explaining the diagrams in an interview

Start with the user, then browser, then API, then MongoDB. Explain authentication before discussing owned business data. Follow a text generation through Gemini; follow optional image bytes through Pollinations and Cloudinary. Show how scheduling creates a Post and how cron later reads it. Finish with Zernio's returned status and the dashboard reading stored results. State the current single-process and provider-dependency limits directly. Explain proposed scaling changes only after the implemented flow is clear.

### Diagram references

The DFD symbol and process/store rules follow the Yourdon and DeMarco convention described in IIT Kharagpur's Software Engineering Virtual Lab material and IBM's data flow diagram introduction. The architecture view follows the C4 container abstraction and its recommendation to label element types, relationships, technologies, scope, and legend. These sources explain notation; the application content comes from this repository.

- https://vlabs.iitkgp.ac.in/sevl/Exp8/theory.html
- https://www.ibm.com/think/topics/data-flow-diagram
- https://c4model.com/diagrams/container
- https://c4model.com/diagrams/notation
