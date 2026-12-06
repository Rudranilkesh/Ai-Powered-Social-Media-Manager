# SocialSync AI system design

Source reviewed at commit `256756f7` on December 6, 2026. The Vercel frontend and Render API both reported active deployments from that commit. High-Level Design (HLD) describes the system structure. The Software Development Life Cycle (SDLC) describes how the project is delivered.

| Order | Figure | What it explains |
| --- | --- | --- |
| 1 | [System architecture and HLD](01_System_Architecture.png) | The browser, Vercel, Render, MongoDB, and provider boundaries in one picture |
| 2 | [DFD Level 0](02_DFD_Level_0.png) | The application boundary and exchanged data |
| 3 | [DFD Level 1](03_DFD_Level_1.png) | Six internal processes, their inputs and outputs, and workspace data |
| 4 | [MongoDB ER diagram](04_MongoDB_ERD.png) | Collection ownership, cardinalities, and embedded documents |
| 5 | [SDLC diagram](05_SDLC.png) | The iterative development and release cycle |

## 1. System architecture and High-Level Design

The application uses a **layered client–server architecture**. The React and TypeScript single-page application runs in the browser and is served by Vercel. The Node.js and Express API on Render handles authorization, validation, persistence, provider calls, and scheduling. MongoDB is the persistent data store, and Mongoose defines the document models. API and scheduler code run in the same backend process.

| Layer | Responsibility |
| --- | --- |
| Presentation | React Router selects screens. React Query manages owner-scoped server state. Axios sends Clerk bearer tokens to the configured API origin and path. [Routes](../../../frontend/src/App.tsx) · [API client](../../../frontend/src/api/axios.ts) · [Queries](../../../frontend/src/api/queries.ts) |
| API boundary | Express exposes auth, accounts, OAuth, posts, activity, dashboard, and health routes. Clerk validation and ownership checks protect workspace operations. [Server](../../../backend/server.ts) · [Clerk configuration](../../../backend/config/clerk.ts) · [Auth middleware](../../../backend/middlewares/auth.middlewares.ts) |
| Application logic | Controllers validate requests and call local services. Services handle text and images, account synchronization, publishing, and insights normalization. [Post routes](../../../backend/routes/postRoutes.ts) · [Scheduler](../../../backend/services/schedulerService.ts) |
| Persistence | MongoDB stores workspace records, scheduling and destination state, and temporary insights snapshots. Cloudinary hosts uploaded and generated media bytes. MongoDB stores media metadata and URLs. [Database connection](../../../backend/config/db.ts) · [Media controller](../../../backend/controllers/media.controller.ts) · [Media model](../../../backend/models/MediaAsset.ts) |
| Providers | Clerk handles identity. Gemini generates and rewrites text, Pollinations generates optional images, and Zernio handles social account consent, publishing, status, and analytics. [Post generation](../../../backend/services/postGeneration.ts) · [Pollinations](../../../backend/services/pollinations.service.ts) · [Social authorization](../../../backend/controllers/socialAuth.controller.ts) · [Insights provider](../../../backend/services/postInsights.ts) |

The hosted demo uses Clerk Development credentials for its Vercel origin. Render accepts the configured frontend origin and checks the signed token's authorized party. The frontend can display stored Cloudinary media through its HTTPS URL. Render startup connects to MongoDB before accepting requests. Scheduled jobs depend on the Render process being awake and able to reach MongoDB and Zernio. [Deployment guide](../../RENDER_DEPLOYMENT.md) · [Server startup](../../../backend/server.ts)

## 2. DFD Level 0

Process `0` represents SocialSync AI, including browser and backend behavior. External entities are the creator, Clerk, Zernio, Gemini, Pollinations, and Cloudinary. Each connection has two arrows showing the actual direction of the data. MongoDB is internal and appears in Level 1. Social networks appear in the architecture picture at the Zernio boundary. The application sends social operations to Zernio, which handles the provider handoff.

| Entity | Level 0 arrows | Level 1 processes |
| --- | --- | --- |
| E1 Creator | 1a and 1b | 1.0 through 6.0 |
| E2 Clerk | 2a and 2b | 1.0 |
| E3 Zernio | 3a and 3b | 2.0, 5.0, 6.0 |
| E4 Gemini | 4a and 4b | 3.0 |
| E5 Pollinations | 5a and 5b | 3.0 |
| E6 Cloudinary | 6a and 6b | 3.0, 4.0 |

## 3. DFD Level 1

`D1` is the same MongoDB workspace store wherever it appears. The numbers next to arrows are local to each process panel. For example, `5.0 / 2a` sends a publication, retry, or status request to Zernio, and `5.0 / 2b` carries the provider IDs and outcomes back.

| Process | Actual data movement |
| --- | --- |
| **1.0 Authenticate and resolve user** | The browser signs in with Clerk and receives a session. An authenticated call such as `GET /api/auth/me` sends a bearer token. The API checks the token and resolves or creates the MongoDB user from the verified profile. The legacy account-linking route requires proof of the legacy password. [Auth controller](../../../backend/controllers/authController.ts) · [User resolution](../../../backend/services/authService.ts) |
| **2.0 Manage social accounts** | The API requests a consent URL for the user's Zernio profile. The browser opens consent, then returns to `/accounts`. The browser calls `/api/oauth/sync`. The API reads the profile's accounts from Zernio and reconciles the user's MongoDB records. [Social routes](../../../backend/routes/socialAuth.routes.ts) · [Accounts screen](../../../frontend/src/pages/Accountss.tsx) · [Social controller](../../../backend/controllers/socialAuth.controller.ts) |
| **3.0 Generate or rewrite content** | AI Studio submits the prompt, tone, and image choice. Gemini returns text, with caption deltas available in the streaming flow. If image generation is requested, Pollinations returns image bytes and Cloudinary returns the hosted URL. The completed generation is saved in MongoDB and returned to the browser. [Generation controller](../../../backend/controllers/post.controller.ts) · [Generation service](../../../backend/services/postGeneration.ts) |
| **4.0 Compose and schedule** | Compose Post sends manual content, a media reference, and any draft destinations. Draft saves use a revision, and scheduling validates ownership, destination selection, content and time. The API stores the scheduled post and its destination snapshots for the worker. Media uploads send bytes to Cloudinary and store the resulting asset reference. [Compose screen](../../../frontend/src/pages/ComposePost.tsx) · [Draft controller](../../../backend/controllers/draft.controller.ts) · [Media controller](../../../backend/controllers/media.controller.ts) |
| **5.0 Publish and reconcile** | The in-process scheduler ticks once per minute and finds due or in-progress posts. It claims destinations before submission and uses idempotency keys for publication requests. It submits due content to Zernio, checks accepted jobs by provider ID, records the outcome, and exposes results through the posts API. [Scheduler](../../../backend/services/schedulerService.ts) · [Destination publishing](../../../backend/services/destinationPublishing.ts) |
| **6.0 Read dashboard and insights** | Dashboard gets owned counts and activity from MongoDB. Post Insights loads ownership-checked publishing destinations and any valid cache, asks Zernio for analytics when a refresh is needed, and saves a time-limited snapshot. A LinkedIn-specific Zernio endpoint can supply newer metrics. [Dashboard controller](../../../backend/controllers/dashboardController.ts) · [Insights controller](../../../backend/controllers/postInsights.controller.ts) · [Analytics service](../../../backend/services/postInsights.ts) |

Direct Instagram and Facebook Insights through a separate Meta OAuth integration are a proposed extension. The implemented Insights service calls Zernio. A pending, unavailable, or permission-limited metric is represented as an availability state.

## 4. MongoDB ER diagram

```mermaid
erDiagram
    USER ||--o{ ACCOUNT : owns
    USER ||--o{ POST : owns
    USER ||--o{ GENERATION : owns
    USER ||--o{ MEDIA_ASSET : owns
    USER ||--o{ ACTIVITY_LOG : owns
    USER ||--o{ POST_INSIGHTS : owns
    POST ||--o{ DRAFT_TARGET : embeds
    POST ||--o{ PUBLISHING_DESTINATION : embeds
    ACCOUNT ||--o{ DRAFT_TARGET : referenced_by
    ACCOUNT ||--o{ PUBLISHING_DESTINATION : referenced_by
    POST ||--o| POST_INSIGHTS : caches
    POST o|--o{ ACTIVITY_LOG : related_to
    MEDIA_ASSET o|..o{ POST : supplies_media
    POST_INSIGHTS ||--o{ INSIGHT_ROW : embeds
```

| Relationship | Cardinality and storage |
| --- | --- |
| User → Account, Post, Generation, MediaAsset, ActivityLog, PostInsights | One user owns zero or more records in each collection. Child documents store `user` as an ObjectId. |
| Post → DraftTarget and Destination | One post embeds zero or more entries in each array. Draft targets carry `accountId` and optional caption overrides. Publishing destinations record snapshots and outcomes. |
| DraftTarget or Destination → Account | Each entry stores one `accountId` reference. Many entries may refer to the same account. |
| Post → PostInsights | One post can have zero or one current cached snapshot. The snapshot uses the post's `_id`, embeds rows and metric maps, and expires through a TTL index. |
| Post → ActivityLog | A post can have zero or more related events. `ActivityLog.relatedPost` is optional. |
| Post → MediaAsset | Library media is an optional application-level link. `Post.mediaId` is a string and `mediaUrl` is an HTTPS URL. |
| Generation → Post | A generation may seed a draft through a copy operation. The draft model has no persistent generation foreign key. |

Mongoose `ref` fields identify documents for application-level lookups. MongoDB does not enforce foreign-key constraints. Provider IDs such as `clerkUserId`, `zernioAccountId`, and `providerPostId` identify objects in their respective external systems. [Mongoose models](../../../backend/models/) · [Draft creation](../../../backend/controllers/draft.controller.ts)

## 5. SDLC model and architecture classification

**Best fit: iterative and incremental SDLC.** The repository history shows an initial backend, frontend iterations, hosting changes, an authentication styling fix, and a health-check increment. The diagram maps those increments to requirements, design, implementation, verification, release, and feedback. This is a classification based on the observed development pattern.

**Architecture: layered client–server with a modular backend.** A Vercel frontend calls a separately deployed Render API. Inside the API, controllers, services, middleware, models, and the scheduler run together. Clerk, Gemini, Pollinations, Cloudinary, and Zernio are external services.

For the project presentation, trace one example from draft to analytics: **Compose Post → Express REST → MongoDB scheduled post → Render scheduler → Zernio → social network → persisted result → Scheduler and Post Insights**.

The five images can be regenerated from the repository root with `python scripts/current_system_diagrams.py` using Pillow.
