# SocialSync AI Interview Guide

This guide prepares you to explain the implemented SocialSync AI project in a technical interview or project viva. Start with the short product explanation, then trace one request through the frontend, authentication boundary, controller, database, and provider. The answers distinguish current behavior from proposed improvements. Adapt first-person statements to the work you actually contributed; do not claim unmeasured performance or integrations that are only planned.

Code references identify where to study each answer. This is a comprehensive project question bank, not a prediction that an interviewer will ask only these questions.

## Product and Architecture

### Question 001 Explain SocialSync AI in one minute

SocialSync AI centralizes social content creation and scheduling. A user signs in with Clerk, connects supported accounts through Zernio, and writes a post or generates a caption with Gemini. Optional images come from Pollinations and are stored in Cloudinary. Express saves content and scheduling metadata in MongoDB. A cron task in that server checks due posts and reconciles the provider's publication status. React shows the user's queue, saved generations, counts, and activity.

The important distinction is that generating a suggestion does not publish it. A user reviews it and explicitly schedules a separate Post. Code: frontend/src/App.tsx, backend/controllers/post.controller.ts, backend/services/schedulerService.ts.

### Question 002 What problem does the project solve

It reduces switching between caption creation, media preparation, account connection, scheduling, and delivery-status inspection. The value is one workflow with persistent records and visible provider outcomes. The dashboard reflects the creator's own stored activity rather than invented sample statistics.

I would demonstrate the problem with one concrete journey: create a caption, reuse its generated image when scheduling, and inspect whether publication was confirmed or needs attention. I would not claim that the project measures engagement or automatically grows an audience. Code: pages/AiComposer.tsx, GenerationScheduleDialog.tsx, Dashboard.tsx.

### Question 003 Is this a monolith or a microservice system

The backend is a modular monolith. Express routers, controllers, authentication helpers, Mongoose models, and the scheduler are modules inside one Node application. The React frontend is a separate browser application. Calling external providers does not turn the backend modules into independently deployed microservices.

The scheduler is particularly important: it runs inside the Express process. A future separate worker could improve independent scaling and failure isolation, but that deployment is not implemented. Code: backend/server.ts and backend/services/schedulerService.ts.

### Question 004 Why use the MERN stack here

React fits the interactive forms and queue views; Express provides the HTTP boundary; Node supports the JavaScript provider SDKs; and MongoDB stores content and integration metadata through Mongoose. TypeScript adds compile-time contracts across both applications.

This is a practical fit for this codebase, not proof that MERN is always preferable. A relational database would also be reasonable for strongly relational billing or team permissions. The current document model still needs explicit ownership checks and carefully chosen indexes. Code: frontend/package.json, backend/package.json, backend/models.

### Question 005 Explain the three main runtime boundaries

The browser renders UI and collects input. Express authenticates requests, applies business validation, coordinates provider operations, and reads or writes MongoDB. External services own identity, generation, hosted media, or social delivery responsibilities.

MongoDB is the application's business-record store. Cloudinary stores media bytes, while Clerk owns normal sign-in credentials. No browser page should need a Gemini, Pollinations, Cloudinary secret, or Zernio API key. The architecture diagram labels these boundaries rather than placing every responsibility in a single server box. Code: main.tsx, server.ts, config/clerk.ts, config/cloudinary.ts.

### Question 006 What is the difference between your architecture diagram and your DFD

The architecture view explains applications, services, data stores, technologies, and communication boundaries. The DFD explains what data enters a process, how it is transformed, and where it is stored or returned. A DFD is not an execution-order flowchart.

For example, a cron task appears inside the backend runtime in the architecture. In a DFD, publication is a process that receives stored due posts and provider results and produces updated post records. MongoDB uses a database symbol in architecture and the chosen parallel-line data-store symbol in the DFD. Study: 03_Data_Flow_Diagrams.docx and 04_System_Architecture.docx.

### Question 007 Which functionality is still a preview or planned

Paid billing is a frontend preview with disabled checkout. Team workspaces, application administrator roles, automatic AI replies, and social engagement analytics are not implemented. Post APIs create and list records but do not yet provide update, cancellation, deletion, or rescheduling routes.

There is an AI_REPLY enum and UI label, but those are not a working reply automation feature. Similarly, package installation does not prove that a calendar or chart workflow is implemented. I would explain current behavior first and discuss these as future scope. Code: Billing.tsx, config/plans.ts, Activitylog.ts, postRoutes.ts.

### Question 008 Does the frontend connect directly to MongoDB

No. The browser calls the Express HTTP API. Protected controllers resolve the authenticated MongoDB owner and use Mongoose for persistence. MongoDB connection credentials belong on the server.

Some browser traffic goes directly to external services: Clerk's browser SDK handles identity, a social authorization flow uses provider pages, and image elements request hosted media URLs. Those are separate from database access. A line from the browser to a hosted image must not be mistaken for permission to query MongoDB. Code: api/axios.ts, backend/config/db.ts, RecentGenerations.tsx.

### Question 009 What remains dynamic on the landing page

Marketing text, navigation labels, feature descriptions, and planned prices are static configuration. The signed-in workspace preview uses the same owner-scoped dashboard query as the protected workspace. Signed-out visitors see placeholders and a prompt to sign in, not another user's counts or fabricated recent events.

This distinction matters because making a landing page dynamic does not mean storing every heading in a database. Data that represents a user's actual work comes from the API; ordinary product copy can remain static. Code: components/Home/Hero.tsx and api/queries.ts.

### Question 010 What would you show in a technical demonstration

I would show sign-in, an owned workspace, provider account connection and sync, a text generation, optional image persistence, scheduling a reviewed post, and the saved queue after refresh. For publication I would inspect the actual returned provider state and explain failed or pending outcomes honestly.

Live generation can consume credits and live publishing can post publicly, so I would use dedicated authorized test accounts and an explicit demonstration plan. Mocked tests establish application behavior; they do not establish real platform consent or delivery. Study: PROJECT_TECHNICAL_GUIDE.md and backend/tests/scheduler.test.mjs.

## Authentication and Ownership

### Question 011 Why use Clerk instead of maintaining your own login system

Clerk owns normal sign-in, sign-up, verification, and session management. The application uses styled prebuilt forms, which avoids implementing each verification and password-reset UI step itself. The backend still has an important job: verifying the session and authorizing access to its own records.

Using an identity provider does not automatically protect every controller or guarantee that MFA is enabled. Provider policy is configuration, and MongoDB ownership checks remain application responsibilities. Code: pages/Login.tsx, components/AuthProvider.tsx, config/clerk.ts, auth.middlewares.ts.

### Question 012 Trace a signed in API request

The frontend's scoped Axios client checks the destination, asks Clerk for a current token, and adds an Authorization Bearer header. The middleware rejects malformed or oversized bearer values, verifies the Clerk session, and resolves the MongoDB User. The controller then queries business records using req.user._id.

The authenticated identity must come from verified session state, not a user ID supplied in the request body. The backend token verifier also constrains issuer, authorized frontend, and token type. Code: frontend/src/api/axios.ts, backend/middlewares/auth.middlewares.ts, backend/services/authService.ts.

### Question 013 Why are Clerk user IDs and MongoDB user IDs different

Clerk identifies an identity-provider user with a string. MongoDB identifies the application's User document with an ObjectId. User.clerkUserId maps the verified external identity to the local record. Posts, accounts, generations, and activity reference the local User._id.

Keeping that local ID preserves ownership when migrating an older password account. It also keeps provider-specific identity fields out of every business-record reference. The mapping must be unique, which is why clerkUserId has a unique sparse index. Code: models/User.ts and services/authService.ts.

### Question 014 How is the first local user record created

If no User exists for the verified Clerk ID, the backend retrieves the trusted Clerk profile and requires a verified primary email. It uses that profile to create the local name, email, and clerkUserId. Browser-supplied profile data is not trusted as identity proof.

A conflicting existing email requires explicit legacy linking rather than silent adoption. Duplicate-index races are handled by resolving the now-existing Clerk-linked record or reporting the conflict. Existing local users are not continuously refreshed from Clerk by a webhook. Code: authService.ts:getVerifiedProfile and resolveUser.

### Question 015 Why not link an old workspace automatically when emails match

An email match is not sufficient proof that the current Clerk identity may take ownership of a legacy workspace. The implementation requires the original password as additional proof and uses Clerk's verified primary email to locate the candidate legacy record.

The update is conditional on the original record remaining unlinked with the same password hash. It attaches clerkUserId, removes password, and preserves the original MongoDB ID. That protects the existing posts and accounts without granting ownership from a browser claim alone. Code: authController.ts:linkAccount.

### Question 016 Where does bcrypt still run

Bcrypt runs only when proving ownership of a pre-Clerk password account during linking. Normal sign-in and sign-up use Clerk. The old application login and registration endpoints now return HTTP 410 and issue no legacy JWT.

Before bcrypt, the linking route requires a Clerk session, enforces its attempt limit, validates password type and UTF-8 byte length, obtains a verified profile, and finds the matching legacy record. This separation avoids describing the old password/JWT implementation as the current normal login path. Code: authRoutes.ts and authController.ts.

### Question 017 Why validate a bcrypt password by bytes rather than characters

Bcrypt's relevant input bound is 72 bytes. A JavaScript string's character count does not measure its UTF-8 byte length; multibyte characters can exceed the bound earlier. The controller uses Buffer.byteLength(password, "utf8") and rejects values over 72 bytes.

The focused tests cover both ASCII and multibyte boundary cases and verify that invalid values never reach the provider profile lookup, database query, or bcrypt comparison. This is a defensive property of legacy linking, not a statement about Clerk's hosted password policy. Code: authController.ts:16 and tests/login-resilience.test.mjs.

### Question 018 How is account linking rate limited

The route allows five attempts per verified Clerk user in a fifteen-minute window. The key is the authenticated Clerk user ID, so two legitimate users on the same office network do not share one budget. The limiter runs before the controller's profile/database/password work.

Its default store is in memory. Two independent instances each have their own allowance, and a restart loses that state. A deployment-wide policy needs a shared store or gateway enforcement. The mocked failure test confirms the current limiter error blocks before bcrypt. Code: routes/authRoutes.ts and tests/login-resilience.test.mjs.

### Question 019 What happens when Clerk or its signing keys are unavailable

The backend returns a safe 503 for recognized verification-service or signing-key failures instead of claiming that a provider outage proves the user supplied bad credentials. Invalid sessions still receive an authentication rejection. A configured CLERK_JWT_KEY can enable local verification, but it must track key rotation.

The frontend has separate loading and Clerk initialization failure views and can retry backend account loading. These paths improve recoverability, but the actual hosted MFA and session configuration still needs provider-side verification. Code: config/clerk.ts, auth.middlewares.ts, AuthBoundary.tsx, AuthContext.tsx.

### Question 020 How do you prevent leaking a token to another server

The authenticated Axios interceptor derives the final request URL and rejects destinations outside the configured API origin and base path before obtaining a token. This also defends against request-level baseURL overrides and unexpected absolute URLs. Non-local HTTP API locations are rejected in favor of HTTPS.

The session-scoped token getter checks that the active Clerk session matches both before and after awaiting a token. API requests use explicit bearer authentication and withCredentials false; Clerk's own browser session handling is separate. Code: api/axios.ts and context/AuthContext.tsx.

### Question 021 Is CORS your authorization mechanism

No. CORS controls which browser origins may read API responses. It does not prove user identity, and a non-browser client is not stopped simply because an Origin header is absent. The API still verifies Clerk sessions and filters each resource by its authenticated owner.

The server permits the configured frontend origin and rejects unexpected browser origins. Clerk verification also restricts the token's authorized party to that frontend. These are separate layers with different purposes. Code: backend/server.ts and backend/config/clerk.ts.

### Question 022 What is the recovery path for a forgotten legacy password

The current linking screen requires the original workspace password. Resetting a Clerk password is not the same as proving the old local hash. The repository mentions administrative recovery but does not yet provide an actionable, verified procedure or support destination.

I would identify this as unfinished migration work. A proper solution needs documented ownership checks, authorized administrative actions, and an audit trail. I would not bypass the password check just because an email matches. Code: components/LinkAccount.tsx and docs/CLERK_AUTHENTICATION.md.

## Frontend State and User Experience

### Question 023 Why use AuthContext and TanStack Query together

AuthContext owns the local user mapping, session-scoped API client, synchronization state, linking, and sign-out. TanStack Query owns server-data fetching and caching for accounts, posts, generations, and dashboard data. They solve related but different problems.

Putting every list and mutation into AuthContext would mix identity with business data and recreate cache/refetch logic. Here the query layer can invalidate affected records after a mutation while the authentication layer controls whether a verified local owner is available. Code: context/AuthContext.tsx, ApiQueryProvider.tsx, api/queries.ts.

### Question 024 Why is provider nesting important

The router surrounds the application, Clerk provides identity state, AuthContext synchronizes that identity with the backend, and ApiQueryProvider scopes server data to the resolved local user. Components further inside can rely on those outer contexts.

ProtectedRoute waits for both Clerk authentication and the backend user result before rendering the workspace. A signed-in Clerk identity requiring legacy linking is not treated as a fully resolved workspace user. The public pages and authentication forms remain available independently of a successful business-data fetch. Code: main.tsx and ProtectedRoute.tsx.

### Question 025 How do you avoid showing the previous user's cached data

Query keys include the local MongoDB user ID. ApiQueryProvider also remounts its query-client scope when that ID changes. On unmount, the old client cancels queries and clears cached records. AuthContext aborts obsolete profile requests and rejects old-session token getters.

Tests exercise user changes and late query responses under React StrictMode. There is still a separate known linking-mutation race, so I would not generalize the passing query tests into a claim that every asynchronous completion is guarded. Code: ApiQueryProvider.tsx, AuthContext.tsx, tests/workspace-data.test.tsx.

### Question 026 How fresh are queue and dashboard results

The post and dashboard queries request refreshes every thirty seconds while active, and the interface also has manual refresh controls. Queries use a fifteen-second stale time. Relevant successful mutations update or invalidate cached lists and dashboard counts.

This is polling, not a WebSocket feed. A provider result first needs to be reconciled into MongoDB, then the frontend needs to refetch it. Therefore a visible status update is not instantaneous. Code: api/queries.ts and components/ApiQueryProvider.tsx.

### Question 027 Why do mutations have no automatic retry

Scheduling, account operations, and AI generation can have external side effects or consume credits. After a timeout, automatically repeating a mutation can create another local record or request another generation even when the first request partly completed. The query client therefore configures mutation retry false.

The UI also uses pending guards to prevent immediate duplicate submissions. Those guards are not a deployment-wide idempotency mechanism. A user manually submitting a second scheduling request can still create a second Post, even though each Post later has its own provider idempotency key. Code: ApiQueryProvider.tsx, Scheduler.tsx, AiComposer.tsx.

### Question 028 How do you handle loading empty and error states

The pages distinguish initial loading, empty successful data, and request failure with retry. An empty generation history displays a helpful no-content message. A dashboard refresh error can retain the last loaded data while showing that refresh failed. The app does not create fake success records on failure.

Toasts announce pending and confirmed outcomes, while field validation remains next to the form. These states are important for explaining what the server actually saved rather than treating a click as success. Code: DataStatus.tsx, RecentGenerations.tsx, Dashboard.tsx, AppToaster.tsx.

### Question 029 Why use object contain for media previews

The requirement is to show the whole selected image or video. object-contain keeps its aspect ratio inside the preview box, whereas object-cover can crop the image. The scheduler creates an object URL for a local file and revokes it when the preview changes or unmounts.

That temporary blob URL is only a browser preview. It is not uploaded to MongoDB or reused as a persistent social-media URL. Successful scheduling receives a Cloudinary URL from the backend. Code: pages/Scheduler.tsx and components/PostQueuePanel.tsx.

### Question 030 How does scheduling a saved generation work

The recent-generation card opens a dialog with a copy of its content. The user can edit that copy, choose connected platforms, and select a future time. The mutation sends content, platforms, the ISO scheduledFor instant, and the existing mediaUrl/mediaType when present.

The backend creates a separate Post. It does not overwrite the Generation or regenerate its image. There is no Generation-to-Post foreign-key relationship in the schemas. Reusing the hosted image avoids an unnecessary second generation or upload. Code: GenerationScheduleDialog.tsx, api/queries.ts, post.controller.ts.

### Question 031 What accessibility measures are visible in the interface

Inputs use labels and IDs, dialogs have named headings, buttons expose disabled or busy state, and status/error text uses appropriate live announcements. Platform and tone controls expose pressed or selected state. Reduced-motion classes limit animation where requested.

These implementation choices are useful evidence, but they do not establish complete WCAG compliance without keyboard, screen-reader, contrast, and browser testing. I would demonstrate the actual forms and explain the remaining audit work rather than claim certification. Code: GenerationScheduleDialog.tsx, Scheduler.tsx, AiComposer.tsx, AppToaster.tsx.

### Question 032 What frontend race did your local review identify

An old legacy-linking POST can resolve after another Clerk session has already loaded its workspace. Its completion unconditionally replaces AuthContext's stored result using the old captured session and attempt. The current-session check then rejects that result and the interface remains loading.

The guard prevents showing the old workspace to the new user, but legitimate access is disrupted. The smallest fix is to discard obsolete mutation completions, including superseded synchronization attempts. The offline probe currently reproduces the failure. Code: context/AuthContext.tsx:linkAccount and scripts/review-login-resilience.mjs --probe.

## Social Account Connections

### Question 033 Why integrate Zernio

Zernio is the current abstraction for social authorization URLs, provider profiles, connected accounts, and publication/status requests. The backend uses one SDK instead of implementing native OAuth and publishing clients for each platform.

That reduces local integration code but introduces provider availability, permissions, supported-platform rules, quotas, and pricing dependencies. The repository's implemented OAuth selection supports Twitter, LinkedIn, Facebook, and Instagram. I would not claim that installing the SDK enables every platform it supports. Code: config/Zernio.ts and socialAuth.controller.ts.

### Question 034 How do you stop users sharing the first global provider profile

The connection service uses the user's saved zernioProfileId when available. Otherwise it queries profiles by externalId equal to the MongoDB user ID and checks that externalId again before accepting a match. If necessary, it creates a profile with a stable user-specific idempotency key and stores its returned ID.

It does not take the first profile from a global list. This keeps provider account synchronization scoped to the same application owner. Code: socialAuth.controller.ts:getOrCreateZernioProfile.

### Question 035 Where is the social OAuth callback handled

The browser navigates to the authorization URL returned by Zernio. The configured return URL is the frontend /accounts page with connection=complete. The frontend recognizes that return and calls the protected account-sync endpoint.

There is no Express callback route exchanging social authorization codes in this application. Zernio manages that part of the integration. The return query parameter only triggers synchronization; trusted server-side provider data establishes which accounts exist. Code: socialAuth.controller.ts:generateAuthUrl, Accountss.tsx, api/navigation.ts.

### Question 036 Why fetch every account page before reconciliation

Marking local accounts disconnected after only the first provider page could wrongly remove accounts that exist on later pages. The controller collects all pages, rejects repeated cursors, and only then performs the reconciliation phase. It also ignores records from a different profile or unsupported platform.

A provider-fetch failure therefore does not start the local replacement phase. However, MongoDB writes are not wrapped in a transaction, so a later database-write error can still leave some metadata updated. Code: socialAuth.controller.ts:syncAccounts and tests/workspace.test.mjs.

### Question 037 What makes an account eligible for publishing

The account must belong to the Post owner, have connected status, match a selected canonical platform or supported alias, and have a nonempty string zernioAccountId. Both scheduling and the later cron publication check these conditions.

The second check matters because an account can be disconnected after the Post was saved. Eligibility is not proof that the provider will accept a particular caption or media format; provider permission and content rules can still cause a failure. Code: services/connectedAccounts.ts, schedulePost, schedulerService.ts.

### Question 038 What happens when disconnection fails

The controller first validates the local account ID and its owner. For a provider-linked account, it requests remote deletion before deleting the local record. A provider 404 means the remote connection is already absent, so cleanup continues. Other provider failures return 502 and retain the local record for retry.

The frontend removes the visible record only after a successful API result. This avoids claiming success while the provider connection remains active. Code: account.Controller.ts:disconnectAccount and Accountss.tsx.

### Question 039 Why is manual account creation retired

Accepting a platform and handle from the browser cannot prove that the user authorized a real social account or that a provider account ID is usable. POST /api/accounts therefore returns 410 directing callers to the connection and synchronization flow.

The list endpoint can still read legacy records, but the frontend filters records without provider IDs, and publishing requires eligible verified provider metadata. This separates display data from authority to publish. Code: account.Controller.ts:addAccount, Accountss.tsx, connectedAccounts.ts.

### Question 040 How are legacy platform names handled

The model accepts older values such as facebook_page, linkedin_page, and instagram_business. The shared canonicalPlatform helper maps those to facebook, linkedin, and instagram. Account lookup includes the relevant aliases and the publisher sends canonical platform values.

This is compatibility logic, not a new set of distinct social networks. The database does not enforce exactly one connected account per canonical platform, so publication can include multiple matching account IDs. Code: services/connectedAccounts.ts and frontend/src/api/types.ts.

## AI Generation

### Question 041 Trace one text generation

AI Composer sends prompt, tone, and generateImage through the authenticated API client. The controller validates input and calls GoogleGenAI.interactions.create. It obtains output_text, attempts to parse content and imagePrompt, and rejects an empty caption. It then creates a Generation owned by req.user._id, attempts an activity write, and returns 201.

The query mutation updates and refetches generation history. The result remains a suggestion until the user schedules it. The primary model is gemini-3.5-flash-lite. The backend tries gemini-3.8-flash once if the primary is temporarily unavailable before caption text has been sent. Code: post.controller.ts:generatePost and api/queries.ts:useGeneratePost.

### Question 042 Why use Gemini for text and Pollinations for images

The implementation deliberately separates the two responsibilities. Gemini produces caption text and a complementary image prompt. Pollinations is called only for an optional image. This matches the project's selected integrations and makes a text-only request avoid image generation usage.

It is not a trained multi-provider model or a claim that one provider is universally best. The separation also lets the application preserve valid text when optional image creation or upload fails. Code: post.controller.ts and services/pollinations.service.ts.

### Question 043 How is Gemini output parsed

The prompt asks for JSON containing content and imagePrompt. The controller looks for a JSON object, parses it when possible, and extracts string fields. When parsing fails, it falls back to the raw text. The original user prompt is a fallback image prompt.

This is tolerant parsing, not strict structured-output enforcement. A malformed or unexpected response can still be unsuitable content even if it is nonempty. A useful improvement is an explicit response schema, stronger output validation, and tests for extra prose or multiple JSON objects. Code: post.controller.ts:generatePost.

### Question 044 Does the project train or fine tune an AI model

No. It calls external generation APIs and coordinates their results with the application's records and media hosting. There is no training pipeline, fine-tuning dataset, retrieval-augmented generation index, vector database, or model-serving infrastructure in this repository.

The AI-related engineering here is prompt construction, input/output handling, optional media orchestration, persistence, cost-aware request behavior, and user review. I would present those concrete responsibilities instead of suggesting the project built the underlying model. Code: @google/genai usage in post.controller.ts and pollinations.service.ts.

### Question 045 How does tone selection affect the request

The frontend offers Professional, Creative, Funny, Minimalist, and Excited. The selected value is included in the backend generation request and inserted into the text-generation instruction. The backend validates a nonblank string up to fifty characters and defaults to Professional.

The server does not restrict tone to the frontend's five-value list. A direct valid API request can use another tone string. This is important when describing validation: the UI's available choices and the server's accepted contract are not identical enums. Code: AiComposer.tsx and post.controller.ts:generatePost.

### Question 046 How are image requests kept limited

The image toggle starts off. If enabled, the helper requests one image with a fixed model, 1024 by 1024 dimensions, and seed zero. There is one GET request, no batch loop, automatic endpoint retry, or repeated job polling. Existing saved images are reused when scheduling.

Those choices reduce unnecessary requests but do not guarantee a free result or a particular cost. Provider cache behavior, account balance, quotas, and model pricing remain external policies. There is no application-level per-user AI credit ledger yet. Code: pollinations.service.ts and GenerationScheduleDialog.tsx.

### Question 047 Why not copy Leonardo quality and quantity parameters

Provider APIs have different contracts. The current Pollinations endpoint is configured through its image URL parameters; the implementation sends model, dimensions, and seed. Leonardo-specific public, quantity, quality LOW, or prompt_enhance settings are not automatically meaningful for this model.

I would explain the configuration the code actually sends and verify any new parameter against the selected provider/model documentation before adding it. A screenshot from a different provider is a product reference, not an API contract. Code: services/pollinations.service.ts.

### Question 048 What happens if an optional image fails

The image branch has its own error handling. If Pollinations fails, returns invalid data, exceeds its limit, or Cloudinary cannot save the image, valid text is still stored as a Generation. The 201 response includes imageWarning, which the frontend explains without pretending that an image exists.

If Gemini produces no text or the final database write fails, the request does not add a successful generation record. These are different failure boundaries and should have different demonstrations and tests. Code: post.controller.ts and tests/backend.test.mjs.

### Question 049 Where are API keys stored and transmitted

Provider secrets are loaded on the backend from ignored environment files or deployment secret configuration. Pollinations receives its key in an Authorization header. Google, Cloudinary, and Zernio use their server SDK configuration. The browser should receive content, safe metadata, and hosted URLs, not those secret keys.

The Pollinations environment name is the existing case-sensitive Polination_API_KEY. Clerk's publishable key is intentionally a frontend setting; Clerk's secret key is not. Avoid treating every value called a key as having the same exposure rules. Code: backend/config and pollinations.service.ts.

### Question 050 How would you address AI prompt injection and unsafe output

The current model call has no tool-execution pipeline and does not place server secrets in the prompt, which limits some consequences. However, user text can still influence generation instructions and produce unwanted or malformed content. Nonempty output is not equivalent to safe or high-quality output.

I would keep human review, add explicit output validation and appropriate moderation requirements, and prevent untrusted generated content from becoming executable instructions. I would also add usage controls. Those are improvements to the current pipeline, not controls already guaranteed by the existing JSON-parsing code. Code: post.controller.ts:generatePost.

## Media and Persistence

### Question 051 Why use Cloudinary if Pollinations already returns an image

The helper receives image bytes and immediately sends them to Cloudinary for application-controlled persistence. The saved Generation contains Cloudinary's returned URL. The browser can load that URL later without repeating image generation or relying on a temporary provider response.

The implementation does not extract a Pollinations enclosure URL and ask Cloudinary to fetch it. It streams/collects provider bytes on the server, creates a data URI, and uploads that data. Code: pollinations.service.ts and post.controller.ts.

### Question 052 Are images stored in MongoDB

No. MongoDB stores mediaUrl and mediaType alongside the content and owner. Generated image bytes and uploaded file buffers are transient server memory, while Cloudinary hosts the media asset. The browser later requests the hosted URL.

This keeps large binary data out of the main business documents, but it creates a lifecycle problem: deleting a database record does not automatically remove a remote file. There is no dedicated asset model or automatic cleanup implementation yet. Code: config/multer.ts, post.controller.ts, Generations.ts, post.model.ts.

### Question 053 Why use Multer memory storage

The current upload path needs a file buffer that can be passed to Cloudinary's upload stream. Memory storage avoids an intermediate local file and its disk-cleanup requirements. The route authenticates first and limits the upload to one file of ten MiB and ten fields.

This is not unlimited scalability. Many concurrent uploads can consume substantial process memory, and invalid post fields are checked after Multer has already received the buffer. Larger scale could use direct signed uploads or a streaming design with controlled concurrency. Code: config/multer.ts and routes/postRoutes.ts.

### Question 054 What validation exists for uploaded files

Multer accepts image or video MIME prefixes and applies size/count limits. The controller uploads with resource_type auto and requires Cloudinary to return a secure URL and an image or video resource type. Unsupported results are not saved as successful posts.

These checks do not constitute a full content-security scanner or every platform's media validation. MIME headers can be misleading, and codec, duration, dimensions, malware scanning, and delivery policy require additional decisions. Code: config/multer.ts and post.controller.ts:schedulePost.

### Question 055 What does Cloudinary secure_url guarantee

It provides an HTTPS asset URL. The word secure does not by itself mean that the asset is private, owner-authenticated, or inaccessible to someone who knows the URL. The current upload code does not configure an authenticated delivery model.

MongoDB record ownership and hosted-media access are therefore different controls. If private media is required, I would design signed/authenticated delivery and a lifecycle policy rather than claim that a protected React route protects the external asset. Code: config/cloudinary.ts and the upload options in post.controller.ts.

### Question 056 How can an upload succeed but the overall operation fail

Cloudinary and MongoDB do not share one transaction. An asset upload can succeed, then Generation.create or Post.create can fail. The request returns an error, but the external asset can remain orphaned because cleanup is not implemented.

A robust improvement would store the Cloudinary public ID and compensate for failed database persistence, or use an explicit asset lifecycle with cleanup jobs. The current schemas store URL/type only, so I would acknowledge this gap during a reliability discussion. Code: post.controller.ts and models/Generations.ts.

### Question 057 Can a post reuse a media URL outside Cloudinary

Yes. When no file is uploaded, the scheduling controller accepts a mediaUrl with a matching image/video mediaType and validates that the URL is HTTPS without embedded credentials. It does not require the hostname to be Cloudinary or fetch those bytes itself.

The browser and publication provider may therefore depend on that host's accessibility and lifetime. The saved-generation flow normally supplies a Cloudinary URL, but the broader backend contract must not be described as Cloudinary-only. Code: post.controller.ts:schedulePost.

### Question 058 Why does generated image handling check streamed size

A Content-Length header can be missing or inaccurate. The Pollinations helper checks the declared length when present and also counts bytes while reading the response body. It stops accepting data beyond ten MiB, rejects an empty image, and validates the declared image content type.

The result is still buffered and base64 encoded, which increases peak memory use beyond the raw image size. The bound controls one response, not the total memory used by many concurrent generations. Code: services/pollinations.service.ts.

## Scheduling and Publication

### Question 059 What is saved when a user schedules a post

The backend stores a Post with the authenticated owner, trimmed content, canonical selected platforms, required scheduledfor Date, optional media URL/type, and an initial draft or scheduled status. Provider references and publication results are added later by the scheduler.

There is no separate ScheduleJob document or per-destination target collection. Scheduling a generation creates a new Post from copied content/media fields. The UI's success means the Post was saved; it does not mean social publication has already occurred. Code: post.controller.ts:schedulePost and models/post.model.ts.

### Question 060 How are date and timezone values handled

The browser combines native date/time inputs using its local timezone, constructs a Date, and sends toISOString. That serializes an absolute UTC instant. The backend parses the string and requires it to be valid and in the future. MongoDB stores a Date, and the browser formats it locally for display.

For example, 10:30 on 1 December 2026 at UTC+05:30 corresponds to 05:00Z. There is no separate IANA timezone field, recurring schedule model, or explicit ambiguous-DST selection interface. Code: Scheduler.tsx and GenerationScheduleDialog.tsx.

### Question 061 Why are scheduledFor and scheduledfor spelled differently

scheduledFor is the request and frontend-domain field. The existing Mongoose Post schema uses scheduledfor with a lowercase f. The controller deliberately maps the request into that stored field, and normalizePost maps it back for frontend components.

Documenting the mismatch is essential because sending the stored field as the request field would not satisfy the controller's contract. A future cleanup could migrate to one name, but it would need compatible reads and a data migration rather than a casual rename. Code: post.controller.ts, post.model.ts, api/types.ts.

### Question 062 What validation happens before a schedule is saved

The controller requires nonblank content, supported nonempty platforms, a future date, and a valid initial status. It enforces the Twitter length rule, validates URL/type pairing when reusing media, checks owned connected accounts for every selected platform, and requires media for Instagram. A new file is uploaded before the final Post write.

The frontend also applies its selected-platform content limit and rejects missing inputs before mutation. Client validation improves feedback; it does not replace server validation for direct API callers. Code: schedulePost and Scheduler.tsx.

### Question 063 Are all platform content limits enforced on the backend

No. The backend explicitly checks Twitter content against 280 JavaScript string units. The frontend applies 280 when Twitter is selected, 2200 when Instagram is selected, and 3000 otherwise. The latter limits are not independently enforced in schedulePost.

This is a real validation asymmetry to acknowledge. Complete provider rules also include weighted length and media constraints that the simple application counts do not model. I would move the intended shared rules to authoritative server validation and keep frontend feedback consistent with it. Code: api/types.ts:contentLimit and post.controller.ts.

### Question 064 Where does the scheduler run and when

server.ts calls initScheduler. node-cron schedules a callback with * * * * *, meaning minute-based runs, and noOverlap true. The callback lives inside the same Node process as Express. It queries overdue scheduled posts and accepted publishing posts from MongoDB.

The browser does not need to remain open for the server task to run, but the backend process must remain alive. This is different from a separately deployed durable worker or a client-side setTimeout. Code: server.ts and schedulerService.ts:initScheduler.

### Question 065 What happens if the backend is down at the scheduled time

It cannot publish while down. The Post itself remains persisted if MongoDB retains it. After startup and a subsequent cron run, a record still marked scheduled with scheduledfor less than or equal to now can be found and submitted late.

This gives overdue discovery, not a guarantee of exact timing or a complete crash-recovery protocol. There are no distributed leases or durable queue acknowledgements. I would explain the current behavior and then propose an always-on worker and explicit recovery semantics if the product needs stronger delivery guarantees. Code: schedulerService.ts query and server startup.

### Question 066 Why check connected accounts again at publication time

An account that was connected when the schedule was created can later be disconnected, require reconnection, or disappear during sync. The cron task resolves eligible owned accounts again and checks that every selected canonical platform remains available.

If a selected destination is missing, it marks the Post failed before sending a publication request and writes a safe explanation. This avoids silently publishing only to whatever subset happens to remain. A provider can still report partial delivery after a valid request. Code: schedulerService.ts and connectedAccounts.ts.

### Question 067 What payload is sent to the publication provider

For a due new publication, the scheduler sends content, publishNow true, and platform/accountId entries derived from eligible owned accounts. If media exists, mediaItems contains its image/video type and hosted URL. The provider receives a media reference, not a MongoDB document or the browser's temporary blob URL.

The request includes a stable Idempotency-Key based on the local Post ID. There is no native Twitter/Facebook publishing SDK in this repository; the request goes through Zernio. Code: schedulerService.ts:CreatePostData payload.

### Question 068 How do you avoid creating another post while a provider job is pending

When the provider accepts a scheduled or publishing job and returns an ID, the local record becomes publishing and stores providerPostId. Later cron runs call getPost for that reference rather than createPost again. A missing reference is treated as a failure instead of guessing and resending.

The tests explicitly check that accepted jobs are polled without a second creation request. This is a targeted duplicate-prevention property; it is not a proof of exactly-once end-to-end publication under every crash or provider failure. Code: schedulerService.ts and tests/scheduler.test.mjs.

### Question 069 What does the idempotency key solve and what does it not solve

The stable key socialsync-post-{PostId} allows the provider to recognize repeated creation attempts for the same local record if it honors that contract. It helps identify the operation independently of a transient HTTP response.

It does not deduplicate two different local Posts created by separate user submissions. It also does not supply distributed locking or prove provider retention rules. I would distinguish request idempotency, worker coordination, database state transitions, and actual delivery semantics instead of using exactly once as a blanket label. Code: schedulerService.ts and useSchedulePost.

### Question 070 How are partial and uncertain publication outcomes represented

A partial result becomes failed with a message that some destinations may already have published. A new creation request whose outcome cannot be confirmed also becomes failed and warns the user to inspect accounts before scheduling another copy. The app does not automatically resend that uncertain operation.

By contrast, a transient error checking an already accepted job keeps it publishing for another status check. These choices favor visible uncertainty over falsely reporting success or blindly duplicating content. Code: applyProviderStatus and the two error branches in schedulerService.ts.

### Question 071 Does noOverlap make multiple backend instances safe

No. noOverlap prevents overlapping executions of that cron task within one process. Two independent backend instances can still query the same due scheduled Post and submit work. The stable provider key may help, but it does not replace a shared atomic claim and recovery design.

Before scaling, I would separate or coordinate the worker, claim jobs atomically with leases, and test crashes and expired leases. A durable queue is another option, but Redis/BullMQ is proposed work rather than the current implementation. Code: schedulerService.ts and docs/FRONTEND_BACKEND_INTEGRATION.md.

### Question 072 Why is publishedAt not necessarily the exact platform publication time

When the application observes provider status published, it sets publishedAt using its own current Date. That is the local confirmation time. A provider may have actually published earlier, especially when an asynchronous job was checked on a later cron tick.

The frontend uses that field, with fallbacks, to sort/display published records. Accurate per-platform publication timestamps would require storing and interpreting the provider's authoritative destination metadata. The current Post has one aggregate timestamp and status. Code: schedulerService.ts:applyProviderStatus and PostQueuePanel.tsx.

## Database Design

### Question 073 What are the actual database models

The five models are User, Account, Generation, Post, and ActivityLog. Mongoose's default collection naming produces users, accounts, generations, posts, and activitylogs. All schemas use timestamps. The selected database comes from MONGODB_URI.

There are no implemented postTargets, scheduleJobs, analyticsSnapshots, organizations, or subscription collections. Those names belonged to an earlier proposed design and should not be drawn as current persistence. I would use the generated schema tables rather than an aspirational ERD. Code: backend/models and 05_Database_Design.docx.

### Question 074 How do the models relate to one another

Account, Generation, Post, and ActivityLog each have a required ObjectId user reference to User. A User can own many of each. ActivityLog has an optional relatedPost reference, so a Post can be associated with multiple activity entries.

Generation has no direct Post reference. Scheduling copies values into a new Post rather than making Generation the job entity. Mongoose ref supports population and expresses a logical relationship; it does not make MongoDB enforce a relational foreign key or cascade deletion automatically. Code: User.ts, Generations.ts, post.model.ts, Activitylog.ts.

### Question 075 Why keep generations separate from posts

A Generation is a reusable AI suggestion with its original prompt, tone, content, and optional image. A Post is a selected publication attempt with destinations, a scheduled instant, and delivery state. Their lifecycles differ.

Separating them allows a user to keep generation history and schedule an edited copy without overwriting the original suggestion. It also makes it clear that creating a Generation never queues publication. The tradeoff is duplicated text/media references and no automatic relationship for tracking which suggestion produced which Post. Code: Generations.ts and post.model.ts.

### Question 076 What indexes are implemented

User.email is unique, and clerkUserId has a unique sparse index for the identity mapping while permitting legacy unlinked records. Account has a unique partial compound index on user and zernioAccountId when the latter is a string. MongoDB also provides its document-ID index.

The server explicitly builds User indexes before listening. I would not claim that proposed post-history, schedule-status, or worker-lease indexes are already defined. Those need measured query analysis and actual schema changes. Code: models/User.ts, models/Accounts.ts, server.ts.

### Question 077 Why use a partial unique account index

The intended uniqueness is one stored remote-account reference per application user. The compound key includes user so ownership remains part of the identity. The partial filter applies when zernioAccountId is a string, allowing legacy documents without a remote identifier to exist.

The index is a database constraint, which is stronger than checking then inserting in application code under concurrency. It does not mean one account per platform, nor does it establish that the provider ID is valid without trusted synchronization. Code: models/Accounts.ts.

### Question 078 Are database operations transactional

Not across these workflows. Generation persistence, Post creation, provider uploads, and activity writes are separate operations. Account sync is also not one transaction. The legacy-link ownership update is a conditional atomic document update, but that should not be generalized to every multi-step flow.

This distinction explains orphan uploads and possible missing activity records. I would use a transaction only where the required invariants and deployment support justify it, and compensating actions or an outbox for external-service coordination. Those improvements are not present now. Code: authController.ts, post.controller.ts, activityService.ts.

### Question 079 Why populate relatedPost with only content

The activity read paths want a small amount of useful related-post context. They query the owner's recent activity, sort descending, limit to ten, and populate the related Post's content rather than returning the whole Post document.

The reference is optional, and the frontend type allows null. This avoids assuming a related record always exists. Population still costs database work and is not a substitute for application ownership discipline or an enforced foreign key. Code: activityController.ts and dashboardController.ts.

### Question 080 Is ActivityLog a complete security audit trail

No. It records useful workspace events such as scheduling, generation, connection changes, and publication outcomes. The shared writer catches logging failures so a missing log does not undo successful primary work. It does not log every authentication decision, contain a tamper-evident chain, or provide guaranteed transactional auditing.

AI_REPLY is declared but not produced by the current writer. A security audit requirement would need a separate explicit event policy, retention, integrity controls, and failure handling. Code: Activitylog.ts and activityService.ts.

### Question 081 Why does the Generation schema have capitalized Video

That is an actual schema inconsistency: Generation declares image and Video, while Post uses image and video. The implemented generation path sets image only, so it does not currently generate video or expose a working Video path.

I would acknowledge the inconsistency and normalize it through a compatible schema/data migration if video generations are added. Silently changing the enum in a diagram would hide the code's real contract. The schema document records it explicitly. Code: models/Generations.ts and models/post.model.ts.

### Question 082 What retention and deletion behavior exists

The schemas persist business records and timestamps but define no automatic TTL retention or account-wide deletion cascade. Cloudinary assets have a separate lifecycle, and no cleanup service is implemented. Clerk user deletion is not synchronized by an application webhook here.

Before production use, I would define what is retained, who may delete it, how hosted media is removed, and how identity deletion affects owned records. I would not present MongoDB references or HTTPS URLs as a complete privacy/deletion policy. Code: backend/models, server.ts mounted routes, cloudinary.ts.

## API Contracts and Testing

### Question 083 Which API routes are actually mounted

The API mounts auth, oauth, accounts, posts, activity, and dashboard under /api. Auth includes me/link plus retired login/register. Accounts supports list, retired manual creation, and owned deletion. Posts supports list, generation history, scheduling creation, and generation. OAuth exposes connection URL and sync endpoints.

There is also GET / for a liveness message. There is no /api/v1 prefix, post PATCH/DELETE API, separate jobs API, billing API, or admin health API. The generated route register is the precise method/path list. Code: server.ts and backend/routes.

### Question 084 Why should frontend and backend validation both exist

Frontend checks provide quick, field-specific feedback and avoid obvious unnecessary requests. Backend checks are authoritative because clients can be modified or bypassed. The current code correctly repeats several important checks but still has gaps such as frontend-only non-Twitter length limits.

I would test the backend directly with invalid payloads, not only click the form. Authentication also belongs before resource work: the post upload route runs protect before Multer. The exact order determines which expensive steps a rejected request can reach. Code: Scheduler.tsx, post.controller.ts, postRoutes.ts.

### Question 085 Why does TypeScript source import dot js files

The backend uses NodeNext module resolution and emits JavaScript into dist. An import such as ./config/db.js is written for the eventual Node ESM runtime path. Development tooling resolves it to the TypeScript source, while the compiled output refers to a real .js file.

Using .ts in emitted-runtime imports can create compiler configuration errors or leave paths Node cannot execute as compiled JavaScript. I would edit the .ts source and rebuild rather than treating generated dist files as the source of truth. Code: backend/tsconfig.json and backend/server.ts.

### Question 086 How do your tests avoid real providers and customer data

Backend fixtures mock model methods and provider operations and use temporary local HTTP servers where needed. Authentication tests generate signing keys for synthetic sessions. Frontend tests use jsdom, mocked auth/API dependencies, and fictional records. Scheduler tests invoke mocked cron behavior and inspect request payloads and state changes.

These tests verify local contracts and defensive behavior without proving real OAuth consent, provider permissions, or publication. Live checks must be separately authorized and clearly reported. Code: backend/tests, frontend/tests, scripts/review-login-resilience.mjs.

### Question 087 What defensive property did the bcrypt spy verify

The focused test admits five wrong-password linking requests, then checks the sixth returns 429. The profile lookup, database query, and bcrypt spy each remain at five calls, and no ownership update occurs. This proves the limiter rejects before expensive account/password work in that path.

Other tests reject invalid bearer headers before verification, invalid password types and byte lengths before account work, and store failures before bcrypt. Counting the calls is stronger evidence than observing a 429 alone. Code: backend/tests/login-resilience.test.mjs.

### Question 088 What should a good scheduler test assert

It should check the selected owned account IDs, canonical platforms, media payload, stable provider key, and resulting local state. It should also test disconnected destinations, partial results, uncertain create failures, asynchronous accepted jobs, transient polling failures, missing provider references, and provider 404 responses.

The key regression is that an accepted job's next tick performs a status lookup without another create request. Activity-log failure should not undo a confirmed publication. These are meaningful state and side-effect properties, not just snapshots of rendered text. Code: backend/tests/scheduler.test.mjs.

### Question 089 Does a passing mock test prove a social post was delivered

No. A mock can prove that the application sent the expected payload and interpreted a fixture status correctly. It does not prove that real platform consent, account permissions, provider quota, or media acceptance are configured correctly.

A live result requires a dedicated authorized social account and an actual provider outcome. I would report local tests, read-only connectivity checks, browser sign-in, consent, and real publication as separate forms of evidence. This avoids turning a successful simulation into an unsupported delivery claim. Study: FRONTEND_BACKEND_INTEGRATION.md and scheduler tests.

### Question 090 How are errors returned

Controllers usually return a safe JSON message, with an additional code on some auth paths. Validation, authentication, conflicts, retired routes, and provider failures use distinct HTTP statuses. The global error handler preserves valid 400-599 statuses, maps Multer errors, and hides 5xx details behind Server Error.

The API does not implement one universal code/message/requestId error envelope. The frontend's error helper therefore needs to tolerate the actual response types and avoid displaying raw provider details. Code: error.middlewares.ts and frontend/src/api/errors.ts.

### Question 091 Why is GET oauth sync worth discussing in an API review

The current GET /api/oauth/sync endpoint changes local account records. It fetches remote state, upserts metadata, and marks missing connections disconnected. That means it is not a purely read-only operation despite using GET.

I would describe the current route accurately and propose an explicit mutation method in a future API revision, especially when considering caching, retries, and automated prefetching. The existing /api middleware sends no-store responses, but that does not turn the method into an ideal REST contract. Code: socialAuth.routes.ts and socialAuth.controller.ts.

### Question 092 Which checks would you run before presenting changes

I would run backend tests and TypeScript build, frontend tests, lint, and production build. For a targeted fix I would first reproduce the failed behavior and run the relevant regression. For documentation I would additionally compare mounted routes, schema fields, diagram arrow endpoints, and cited source locations, then render the Word files and inspect their layout.

I would state what was actually executed and keep dated results distinct from current measurements. A command listed in documentation is not itself evidence of a passing run. Code: package.json scripts and the documentation validation report.

## Reliability Deployment and Design Tradeoffs

### Question 093 How would you scale the current system

I would begin with measured bottlenecks and explicit product targets. The current immediate blockers to multiple backend instances include local cron coordination and the in-memory linking limiter. Publication needs shared atomic claims or a dedicated durable worker, and the intended combined attempt budget needs shared enforcement.

I would also add indexed/paginated history reads, controlled upload/generation concurrency, per-user usage budgets, and monitoring. These changes should preserve owner isolation and safe failure behavior. I would not start by claiming that microservices automatically solve reliability. Code: schedulerService.ts, authRoutes.ts, post.controller.ts.

### Question 094 What is your performance guarantee

No production login latency or capacity guarantee is established. The earlier project proposal suggested common reads under two seconds at a small demo scale, but that goal is not a measured result. Provider generation and publication have separate latency and availability dependencies.

Axios timeouts, Gemini's configured timeout, and cron frequency are control settings rather than SLO measurements. I would define workloads and percentiles, benchmark database and provider-independent work with synthetic data, and add latency/error metrics before making a capacity claim. Study: PRD and the login resilience review.

### Question 095 What happens when the primary operation succeeds but activity logging fails

The recordActivity helper catches its own write failure and logs a safe message. A successfully saved generation or confirmed publication remains successful. This keeps noncritical activity recording from undoing the primary user action.

The tradeoff is that dashboard activity is not guaranteed to contain every business event. If every event must be durably auditable, I would design a transactional outbox or another explicit durability mechanism rather than change the meaning of the current best-effort helper. Code: services/activityService.ts.

### Question 096 What are the main production readiness gaps

The repository still needs deployment-wide scheduling coordination and limits, defined recovery and retention procedures, per-user AI usage controls, production monitoring, stronger platform/output validation, and verified provider configuration. Complete billing, teams, and engagement analytics are separate product work.

I would also address the known stale linking response and test actual production-domain auth configuration. TLS, secret management, backups, readiness checks, and provider permissions depend on deployment setup; they cannot be inferred from a successful local build. Code: PROJECT_TECHNICAL_GUIDE.md and LOGIN_RESILIENCE_REVIEW.md.

### Question 097 Why is the root liveness endpoint not a readiness guarantee

GET / returns a fixed Server is Live message. Startup waits for MongoDB, which is useful, but a later database disconnection does not automatically make that static route report failure. The endpoint does not inspect current provider, database, or scheduler readiness.

A production readiness design should distinguish process liveness from ability to serve required operations and should avoid making an external optional provider outage unnecessarily restart the whole process. Those decisions require an operating policy and tests. Code: backend/server.ts and config/db.ts.

### Question 098 What is the biggest reliability tradeoff in publishing

The application avoids blindly sending another create request when a publication outcome is uncertain. This reduces accidental duplicates but can leave a failed record even if the provider later delivered the post. The user is told to inspect accounts before scheduling another copy.

Stronger reconciliation would need durable operation records, reliable provider references or idempotency lookup, and explicit retry policy. The current approach is a defensible development boundary, not an exactly-once delivery guarantee. Code: schedulerService.ts create and polling error branches.

### Question 099 What would you improve first and how would you prove it

I would first fix the reproduced AuthContext linking race because it has a concrete legitimate-access impact and an offline failing regression. I would guard obsolete completions by current session and synchronization attempt, then require the probe to retain the new workspace after the old response resolves.

Next priorities depend on deployment: before multiple instances, shared limits and scheduler coordination; before broad AI access, usage budgets; before migrating legacy users, actionable recovery. Each change should have a behavioral regression rather than only a new architecture box. Code: scripts/review-login-resilience.mjs --probe.

### Question 100 How do you answer questions about your personal contribution honestly

Start with the modules and changes you actually worked on, explain one concrete implementation decision, and trace its code and tests. If work was shared, distinguish your own contribution from the team's. Do not claim that every repository file, provider integration, or documentation task was exclusively yours.

For a deeper discussion, choose a real issue such as NodeNext import extensions, Cloudinary persistence, account ownership, or asynchronous publication status. Explain the original problem, the implemented behavior, its regression evidence, and the remaining limitation. Repository code proves behavior; your contribution claim should match your actual work and history.

## Final Preparation Checklist

- Explain the product without claiming paid billing, AI replies, or engagement analytics are implemented.
- Draw browser, API, MongoDB, and external services before describing a particular request.
- Distinguish Clerk user ID, MongoDB user ID, Zernio profile ID, account ID, and provider post ID.
- Trace an image as bytes first, then a hosted URL, then a MongoDB reference and browser display request.
- Distinguish a saved Generation, a scheduled Post, and a confirmed publication.
- Explain the configured single-process scheduler and its limitations before proposing a durable queue.
- Know why .js appears in backend TypeScript imports and why emitted dist files are not edited directly.
- State which tests and live checks actually ran, with their scope and date.
- Be ready to discuss one known gap and a small, testable improvement.
