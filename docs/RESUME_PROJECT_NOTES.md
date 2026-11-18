# SocialSync AI: Project Details and Resume Content

**Repository:** [AI-Powered Social Media Manager](https://github.com/Rudranilkesh/Ai-Powered-Social-Media-Manager)

**Project type:** MERN application with TypeScript; active development.

**Code snapshot reviewed:** 16 November 2026.

**Authentication update, 17 November 2026:** Clerk sessions now authenticate both the frontend and backend through a completed AuthContext. Legacy JWT login is retired, and existing password accounts have an explicit ownership-verified linking flow. See [the current authentication guide](CLERK_AUTHENTICATION.md); authentication details below describe the earlier snapshot.

This document describes the 16 November snapshot. The React workspace and backend APIs exist, but several workspace interactions still use demo data rather than calling those APIs. Automatic social publishing was still pending in that snapshot. The resume wording below reflects that distinction.

> Current integration update (18 November 2026): Clerk sessions now authenticate the frontend and backend, and the dashboard, accounts, AI Studio, and scheduler use persisted API data. The scheduler handles provider-confirmed publishing. Billing remains a frontend preview. See [current integration details](FRONTEND_BACKEND_INTEGRATION.md); the snapshot below is historical.

## 1. Short version for a resume

### Project title

**SocialSync AI | AI-Assisted Social Media Management Platform**

### Short description

A MERN and TypeScript project with a React workspace for composing and scheduling social posts, alongside Express APIs for AI content generation, media uploads, account management, and MongoDB persistence.

### Resume bullets

- Developed a React and TypeScript workspace for composing posts, selecting social platforms, previewing media, and viewing upcoming and published post queues.
- Implemented JWT-protected Express APIs using Gemini for post text and Pollinations for optional images, with Cloudinary media storage and MongoDB persistence.
- Added Multer image/video uploads, scheduling validation, user-scoped account and post access, and a backend regression suite with 122 passing tests in the verified development snapshot.

**Resume tech stack:** React, TypeScript, Tailwind CSS, Node.js, Express.js, MongoDB, Mongoose, Clerk, JWT, Gemini, Pollinations, Cloudinary, Multer.

### One-line version when space is limited

Built social content composition and scheduling interfaces with React/TypeScript and Express APIs for AI text/image generation, media uploads, and MongoDB storage.

These bullets describe the project. For an individual resume, retain the work you personally contributed to and can explain; the repository identifies this as a team project.

## 2. Detailed project overview

SocialSync AI is a social media management application intended for creators, students, and small teams that need to prepare content for several social platforms. It brings post composition, AI-assisted drafting, media previews, account management, and scheduling controls into one workspace.

The frontend uses React and TypeScript to provide a public landing page, Clerk sign-in and sign-up pages, a dashboard, an accounts page, a post scheduler, and an AI composer. The workspace includes platform selection, tone selection, image generation controls, recent generation cards, media previews, and upcoming/published queue panels.

The backend uses Node.js, Express, TypeScript, MongoDB, and Mongoose. It provides its own email/password authentication with JWTs, authenticated account-management routes, Zernio social-account connection and synchronization handlers, AI generation endpoints, and persistent post scheduling records.

Text and images have separate providers. Gemini generates social post text and a descriptive image prompt. When an image is requested, Pollinations generates it, and the backend uploads the resulting image to Cloudinary before storing the generation in MongoDB. User-uploaded images and videos follow a separate Multer-to-Cloudinary flow.

The backend integrations are implemented independently of several frontend demo flows. Connecting the active workspace pages to the APIs, resolving the authentication boundary between Clerk and backend JWTs, and implementing a publishing worker remain development tasks.

## 3. Current feature status

| Area | What exists now | Current boundary |
|---|---|---|
| Public website | Landing page with navigation, features, setup steps, testimonials, pricing, calls to action, and footer | Marketing UI does not establish live billing or customer usage |
| Frontend authentication | Styled Clerk sign-in/sign-up, protected workspace routes, redirects, and sign-out controls | Separate from the backend's JWT authentication |
| Dashboard | Summary cards and recent activity interface | Uses demo fixtures rather than live analytics |
| Accounts interface | Account cards, a platform picker, connection/loading states, and disconnect interactions | Active page updates local React state |
| AI composer interface | Prompt field, five tones, image toggle, generation state, recent cards, and scheduling dialog | Current Generate handler creates a local demo result |
| Scheduler interface | Content/platform selection, image/video preview, date/time controls, validation, and queue panels | Current scheduling action adds a post to shared local state |
| AI backend | Gemini text generation, optional Pollinations image generation, Cloudinary persistence, and saved generation history | Active AI composer has not yet been connected to this endpoint |
| Scheduling backend | Validated post creation with owner, platform list, date, status, and optional media | Saves schedule records; does not dispatch them to social platforms |
| Social-account backend | Zernio connection URL generation, per-user profiles, account synchronization, and disconnect handling | Active accounts page has not yet been connected to these routes |
| Automatic publishing | Post schema includes publishing-related statuses | No background publishing worker is implemented in the current backend |

## 4. Technology stack

| Layer | Technology | Actual use |
|---|---|---|
| Frontend | React 19, TypeScript | Components, forms, local state, typed posts/generations, and workspace UI |
| Frontend build | Vite 8 | Development server and production bundle |
| Routing | React Router 7 | Public pages, nested workspace layout, and protected routes |
| Styling | Tailwind CSS 4, CSS design tokens | Responsive layouts, shared brand colors, forms, cards, and buttons |
| Icons | Lucide React, React Simple Icons | Interface and social-platform icons |
| Frontend authentication | Clerk React SDK | Managed sign-in/sign-up forms and frontend session controls |
| Backend | Node.js, Express 5, TypeScript | REST routes, controllers, middleware, and server startup |
| Database | MongoDB, Mongoose 9 | User, account, generation, and post records with schemas and timestamps |
| Backend authentication | JSON Web Tokens, bcrypt | Bearer-token authorization and password hashing |
| Text generation | Google Gemini through `@google/genai` | Generates post content and an accompanying image prompt |
| Image generation | Pollinations HTTP API | Generates optional images from the image prompt |
| Media persistence | Cloudinary Node SDK | Stores generated images and uploaded images/videos |
| Multipart uploads | Multer | Receives an optional `media` file in memory |
| Social integrations | Zernio Node SDK | Connection URLs, profiles, account sync, and account unlinking |
| Configuration | dotenv, environment variables | Database, authentication, provider, and application settings |
| Development/verification | tsx, TypeScript compiler, ESLint, Node test runner | Backend development, builds, frontend lint configuration, and backend regression tests |

Version numbers above are declared major versions in the package manifests, not a deployment or runtime compatibility guarantee. The frontend and backend have separate package manifests and TypeScript configurations.

Axios, Recharts, and react-big-calendar are also declared frontend dependencies. They should not be presented as completed API, analytics, or calendar features merely because they are installed. The existing Axios client defaults to `/api/v1`, while the current backend mounts its feature routes under `/api`; that client is not used by the active workspace pages.

## 5. Architecture

The project separates presentation, authentication middleware, request handling, provider integrations, and database models. External media bytes are stored in Cloudinary; MongoDB stores their URLs and associated post information.

```mermaid
flowchart LR
    UI["React + TypeScript workspace"] --> CLERK["Clerk frontend authentication"]
    UI -. "Workspace API wiring pending" .-> API["Express + TypeScript API; JWT protection"]
    API --> DB[("MongoDB / Mongoose")]
    API --> GEMINI["Gemini: post text and image prompt"]
    API --> POLLINATIONS["Pollinations: optional image"]
    API --> CLOUDINARY["Cloudinary: persistent media"]
    API --> ZERNIO["Zernio: social-account integration"]
```

The dotted connection is intentional: the diagram does not claim that the current demo workspace already completes every backend workflow.

### Frontend structure

The active browser entry is `frontend/src/main.tsx`, which renders `App.tsx` through React Router and the Clerk provider. The application exposes `/`, `/login/*`, `/signup/*`, `/dashboard`, `/accounts`, `/scheduler`, and `/ai-composer`.

Workspace pages share a layout and sidebar. The scheduler and generation scheduling dialog use shared React state for the displayed queue. This supports an interactive frontend demonstration while persistent API integration is being completed.

### Backend structure

- `config/` holds database, environment, Cloudinary, Zernio, and Multer configuration.
- `middlewares/` holds JWT authorization and global error handling.
- `controllers/` handles authentication, accounts, social connection/sync, generation, and scheduling.
- `models/` defines the MongoDB document schemas.
- `routes/` connects HTTP methods and paths to middleware and controllers.
- `services/` contains the Pollinations image-generation helper.
- `server.ts` loads configuration, connects to MongoDB, and mounts the routers.

The backend uses ES modules and TypeScript's NodeNext configuration. Source imports use `.js` paths so compiled modules resolve from `dist/`.

## 6. Detailed workflows

### AI text and optional image generation

1. A backend-authenticated request sends `prompt`, `tone`, and the boolean `generateImage` to `POST /api/posts/generate`.
2. The controller validates the input. Prompts are limited to 2,000 characters, and tones to 50 characters.
3. Gemini produces post content and an image prompt. The handler parses the structured response and has a plain-text fallback.
4. If requested, the Pollinations helper makes one image-generation request using `tongyi-mai/z-image-turbo`, a 1024 by 1024 output request, a fixed seed, and a 100-second deadline. It does not automatically retry generation requests.
5. The helper checks the image response and its stored-media link. The controller uploads that image URL into Cloudinary's `ai-generations` folder.
6. MongoDB stores the authenticated user, original prompt, content, tone, Cloudinary URL, media type, and timestamps as a Generation record.
7. The endpoint returns the saved generation. If the optional image step fails, it can still save the generated text and return an image warning.

Gemini handles text; Pollinations handles images. This project integrates existing AI services rather than training its own model.

### Scheduling and media uploads

`POST /api/posts` accepts JSON for a text post or an existing media URL, and multipart form data when uploading a file. JWT authentication runs before the route's upload middleware.

Multer accepts one image/video file in the `media` field using memory storage, with a 10 MB size limit. The handler streams its buffer to Cloudinary using automatic resource-type detection and the `SocialSyncAI` folder. The post record stores the returned URL and media type rather than the file buffer.

Scheduling requires nonblank content, at least one supported platform, a valid future date, and a `draft` or `scheduled` status. Twitter-selected posts are limited to 280 characters. Platform lists can arrive as arrays, JSON strings, or comma-separated strings. Existing HTTPS media URLs can be reused without uploading the same file again.

The request field is `scheduledFor`; the existing MongoDB schema stores it as `scheduledfor`. A successful request creates a persistent record with HTTP 201. Creating that record does not yet trigger a publishing worker.

### Authentication and user ownership

Clerk manages the active frontend sign-in/sign-up experience. The backend separately implements registration and login, hashes passwords with bcrypt, and issues HS256 JWTs with a 30-day expiry. Protected handlers load the token's user and use that user's database ID when querying or creating records.

Account listing excludes stored access and refresh tokens. Disconnect operations require an account owned by the authenticated user. Missing/deleted users, malformed tokens, invalid identifiers, and configuration failures have explicit handling.

There is currently no implemented bridge that makes a Clerk session automatically satisfy the backend's JWT middleware. These are two authentication boundaries in the current development state.

### Social-account connection, synchronization, and disconnect

The backend requests connection URLs from Zernio for Twitter/X, LinkedIn, Facebook, and Instagram. It reuses or creates a profile associated with the current application's user instead of adopting another user's profile.

Synchronization reads the user's provider account pages, filters accounts to that profile, and updates local records. A compound user/provider-account index helps prevent duplicate account records. Pagination includes a repeated-cursor check.

Disconnecting an account attempts the provider unlink first when a provider account ID exists. An already-missing provider account is treated as a completed unlink. Other provider failures preserve the local record and return an error rather than reporting a successful disconnect.

## 7. Current REST API routes

| Method | Route | Purpose | Authentication |
|---|---|---|---|
| GET | `/` | Basic server response | Public |
| POST | `/api/auth/register` | Register a backend user and issue a JWT | Public |
| POST | `/api/auth/login` | Check credentials and issue a JWT | Public |
| GET | `/api/oauth/:platform/url` | Request a Zernio connection URL | Backend JWT |
| GET | `/api/oauth/sync` | Synchronize the user's connected accounts | Backend JWT |
| GET | `/api/accounts` | List the user's accounts without stored tokens | Backend JWT |
| POST | `/api/accounts` | Create a local account record | Backend JWT |
| DELETE | `/api/accounts/:id` | Disconnect and remove an owned account | Backend JWT |
| GET | `/api/posts` | List the user's post records | Backend JWT |
| GET | `/api/posts/generations` | List the user's generations, newest first | Backend JWT |
| POST | `/api/posts` | Save a schedule record with optional media | Backend JWT |
| POST | `/api/posts/generate` | Generate and save text with an optional image | Backend JWT |

The local account-creation endpoint stores metadata; it is not itself proof that a social account has completed OAuth authorization.

## 8. Database models

| Model | Main stored information |
|---|---|
| User | Name, normalized unique email, password hash, Zernio profile ID, and timestamps |
| Account | Owner, platform, handle, provider account ID, connection status, avatar URL, optional token fields, and timestamps |
| Generation | Owner, prompt, generated content, optional media URL/type, tone, and timestamps |
| Post | Owner, content, platform list, optional media URL/type, required scheduled date, status, and timestamps |

The Post schema supports `draft`, `scheduled`, `published`, and `failed` values. Their presence in the schema does not mean that an automatic delivery/status-update process is implemented.

## 9. Validation and verification

The last verified backend run in this development session completed successfully:

- `npm run build`: TypeScript compilation passed.
- `npm test`: **122 tests passed**, with no failures.

The suite covers registration/login, password hashing, JWT checks, user ownership, account synchronization and disconnect behavior, generation persistence, scheduling validation, multipart upload parsing, file-size/type rejection, safe error responses, and invalid startup configuration.

Tests exercise local HTTP routes and Mongoose schema validation while mocking database operations and external providers. This is backend regression evidence, not a production benchmark or a claim that live social publishing has been tested. There are no measured user-growth, engagement, or time-saving figures to include in a resume.

## 10. Remaining development work

1. Connect the active accounts, AI composer, scheduler, and dashboard pages to the backend instead of fixtures and timers.
2. Resolve the Clerk/backend-JWT authentication boundary and align the frontend API client's base path with the actual routes.
3. Add a background process that dispatches due posts to the social provider and records real publication results.
4. Replace sample dashboard/queue data with actual records and provider results.
5. Verify complete live flows before describing automatic publishing, live analytics, subscriptions, or production operation as completed features.

## 11. Brief interview explanation

> SocialSync AI is a MERN and TypeScript project for preparing social content and organizing post schedules. Its React workspace includes composition, account, and queue interfaces. The backend uses Gemini for text, Pollinations for optional images, Cloudinary for media storage, and MongoDB for records. I can demonstrate the authenticated APIs and their validation tests. The next integration work is connecting the demo workspace to those APIs and adding automatic publishing.

## 12. Source references

- [Active frontend routes](../frontend/src/App.tsx)
- [Clerk provider and styling](../frontend/src/components/AuthProvider.tsx)
- [AI composer and current demo generation](../frontend/src/pages/AiComposer.tsx)
- [Scheduler interface and local scheduling](../frontend/src/pages/Scheduler.tsx)
- [Accounts interface and local connection state](../frontend/src/pages/Accountss.tsx)
- [Generation and scheduling controllers](../backend/controllers/post.controller.ts)
- [Pollinations integration](../backend/services/pollinations.service.ts)
- [Social connection and account sync](../backend/controllers/socialAuth.controller.ts)
- [Account access and disconnect handling](../backend/controllers/account.Controller.ts)
- [Post routes](../backend/routes/postRoutes.ts)
- [Multer configuration](../backend/config/multer.ts)
- [Backend regression tests](../backend/tests/backend.test.mjs)
- [Frontend package manifest](../frontend/package.json)
- [Backend package manifest](../backend/package.json)
