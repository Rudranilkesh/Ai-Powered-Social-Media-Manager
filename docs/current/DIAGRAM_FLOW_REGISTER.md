# SocialSync AI Diagram Flow Register

The context view groups the same external data flows shown across the seven level one panels. Repeated entity and store IDs refer to the same participants. Cloudinary and other media hosts are external services. D1 is the application’s MongoDB data, expanded in the database design.

Each paired connection has a separate arrow and identifier for each direction. The blue and green colors distinguish direction, and the arrowheads specify the destination.

## Context balance

| Entity | Level zero arrows | Level one processes |
| --- | --- | --- |
| E1 Creator | 0-1a and 0-1b | 1.0, 2.0, 3.0, 4.0, 6.0, 7.0 |
| E2 Clerk | 0-2a and 0-2b | 1.0 |
| E3 Zernio | 0-3a and 0-3b | 2.0, 5.0 |
| E4 Gemini | 0-4a and 0-4b | 3.0 |
| E5 Pollinations | 0-5a and 0-5b | 3.0 |
| E6 Cloudinary | 0-6a and 0-6b | 3.0, 4.0, 7.0 |
| E7 Other HTTPS media host | 0-7a and 0-7b | 7.0 |

## 0 SocialSync AI system context

| Arrow | Source | Destination | Payload or interface | Code evidence |
| --- | --- | --- | --- | --- |
| 0-1a | SocialSync AI | Creator | Workspace views and operation results | [App.tsx](../../frontend/src/App.tsx), [server.ts](../../backend/server.ts) |
| 0-1b | Creator | SocialSync AI | Identity inputs and workspace requests | [App.tsx](../../frontend/src/App.tsx), [server.ts](../../backend/server.ts) |
| 0-2a | SocialSync AI | Clerk | Identity, profile and key requests | [clerk.ts](../../backend/config/clerk.ts), [authService.ts](../../backend/services/authService.ts), [Login.tsx](../../frontend/src/pages/Login.tsx) |
| 0-2b | Clerk | SocialSync AI | Session, profile and signing keys | [clerk.ts](../../backend/config/clerk.ts), [authService.ts](../../backend/services/authService.ts), [Login.tsx](../../frontend/src/pages/Login.tsx) |
| 0-3a | SocialSync AI | Zernio | Consent, account and publication requests | [socialAuth.controller.ts](../../backend/controllers/socialAuth.controller.ts), [account.Controller.ts](../../backend/controllers/account.Controller.ts), [schedulerService.ts](../../backend/services/schedulerService.ts), [Accountss.tsx](../../frontend/src/pages/Accountss.tsx) |
| 0-3b | Zernio | SocialSync AI | Redirects, account data and post status | [socialAuth.controller.ts](../../backend/controllers/socialAuth.controller.ts), [account.Controller.ts](../../backend/controllers/account.Controller.ts), [schedulerService.ts](../../backend/services/schedulerService.ts), [Accountss.tsx](../../frontend/src/pages/Accountss.tsx) |
| 0-4a | SocialSync AI | Gemini | Prompt, tone and writing instructions | [post.controller.ts](../../backend/controllers/post.controller.ts) |
| 0-4b | Gemini | SocialSync AI | Caption and optional image prompt | [post.controller.ts](../../backend/controllers/post.controller.ts) |
| 0-5a | SocialSync AI | Pollinations | Image prompt and generation settings | [pollinations.service.ts](../../backend/services/pollinations.service.ts) |
| 0-5b | Pollinations | SocialSync AI | Generated image bytes | [pollinations.service.ts](../../backend/services/pollinations.service.ts) |
| 0-6a | SocialSync AI | Cloudinary | Image/video uploads and asset requests | [post.controller.ts](../../backend/controllers/post.controller.ts), [RecentGenerations.tsx](../../frontend/src/components/RecentGenerations.tsx), [PostQueuePanel.tsx](../../frontend/src/components/PostQueuePanel.tsx) |
| 0-6b | Cloudinary | SocialSync AI | Hosted URLs, metadata and media bytes | [post.controller.ts](../../backend/controllers/post.controller.ts), [RecentGenerations.tsx](../../frontend/src/components/RecentGenerations.tsx), [PostQueuePanel.tsx](../../frontend/src/components/PostQueuePanel.tsx) |
| 0-7a | SocialSync AI | Other HTTPS media host | Reused media URL request | [post.controller.ts](../../backend/controllers/post.controller.ts), [PostQueuePanel.tsx](../../frontend/src/components/PostQueuePanel.tsx) |
| 0-7b | Other HTTPS media host | SocialSync AI | Image or video response | [post.controller.ts](../../backend/controllers/post.controller.ts), [PostQueuePanel.tsx](../../frontend/src/components/PostQueuePanel.tsx) |

## 1.0 Resolve workspace identity

| Arrow | Source | Destination | Payload or interface | Code evidence |
| --- | --- | --- | --- | --- |
| 1.0-1a | 1.0 Resolve workspace identity | Creator | Forms and workspace profile | [Login.tsx](../../frontend/src/pages/Login.tsx), [AuthContext.tsx](../../frontend/src/context/AuthContext.tsx) |
| 1.0-1b | Creator | 1.0 Resolve workspace identity | Sign-in inputs and legacy proof | [Login.tsx](../../frontend/src/pages/Login.tsx), [AuthContext.tsx](../../frontend/src/context/AuthContext.tsx) |
| 1.0-2a | 1.0 Resolve workspace identity | Clerk | Identity, profile and key requests | [clerk.ts](../../backend/config/clerk.ts), [authService.ts](../../backend/services/authService.ts) |
| 1.0-2b | Clerk | 1.0 Resolve workspace identity | Session, profile and signing keys | [clerk.ts](../../backend/config/clerk.ts), [authService.ts](../../backend/services/authService.ts) |
| 1.0-3a | 1.0 Resolve workspace identity | Workspace records | User creation or linking update | [authService.ts](../../backend/services/authService.ts), [authController.ts](../../backend/controllers/authController.ts) |
| 1.0-3b | Workspace records | 1.0 Resolve workspace identity | User identity and legacy hash | [authService.ts](../../backend/services/authService.ts), [authController.ts](../../backend/controllers/authController.ts) |

## 2.0 Manage social connections

| Arrow | Source | Destination | Payload or interface | Code evidence |
| --- | --- | --- | --- | --- |
| 2.0-1a | 2.0 Manage social connections | Creator | Authorization URL and account results | [Accountss.tsx](../../frontend/src/pages/Accountss.tsx), [account.Controller.ts](../../backend/controllers/account.Controller.ts) |
| 2.0-1b | Creator | 2.0 Manage social connections | Platform choice, sync or disconnect | [Accountss.tsx](../../frontend/src/pages/Accountss.tsx), [account.Controller.ts](../../backend/controllers/account.Controller.ts) |
| 2.0-2a | 2.0 Manage social connections | Zernio | Profile, consent and account requests | [socialAuth.controller.ts](../../backend/controllers/socialAuth.controller.ts), [account.Controller.ts](../../backend/controllers/account.Controller.ts), [Accountss.tsx](../../frontend/src/pages/Accountss.tsx) |
| 2.0-2b | Zernio | 2.0 Manage social connections | Profile, URL, return and account data | [socialAuth.controller.ts](../../backend/controllers/socialAuth.controller.ts), [account.Controller.ts](../../backend/controllers/account.Controller.ts), [Accountss.tsx](../../frontend/src/pages/Accountss.tsx) |
| 2.0-3a | 2.0 Manage social connections | Workspace records | Profile ID, accounts and activity writes | [socialAuth.controller.ts](../../backend/controllers/socialAuth.controller.ts), [account.Controller.ts](../../backend/controllers/account.Controller.ts), [activityService.ts](../../backend/services/activityService.ts) |
| 2.0-3b | Workspace records | 2.0 Manage social connections | Owner profile and account records | [socialAuth.controller.ts](../../backend/controllers/socialAuth.controller.ts), [account.Controller.ts](../../backend/controllers/account.Controller.ts), [activityService.ts](../../backend/services/activityService.ts) |

## 3.0 Generate and save content

| Arrow | Source | Destination | Payload or interface | Code evidence |
| --- | --- | --- | --- | --- |
| 3.0-1a | 3.0 Generate and save content | Creator | Saved generation, history and warning | [AiComposer.tsx](../../frontend/src/pages/AiComposer.tsx), [queries.ts](../../frontend/src/api/queries.ts) |
| 3.0-1b | Creator | 3.0 Generate and save content | Prompt, tone, image choice or history query | [AiComposer.tsx](../../frontend/src/pages/AiComposer.tsx), [queries.ts](../../frontend/src/api/queries.ts) |
| 3.0-2a | 3.0 Generate and save content | Gemini | Prompt, tone and writing instructions | [post.controller.ts](../../backend/controllers/post.controller.ts) |
| 3.0-2b | Gemini | 3.0 Generate and save content | Caption and optional image prompt | [post.controller.ts](../../backend/controllers/post.controller.ts) |
| 3.0-3a | 3.0 Generate and save content | Pollinations | Image prompt and generation settings | [pollinations.service.ts](../../backend/services/pollinations.service.ts) |
| 3.0-3b | Pollinations | 3.0 Generate and save content | Generated image bytes | [pollinations.service.ts](../../backend/services/pollinations.service.ts) |
| 3.0-4a | 3.0 Generate and save content | Cloudinary | Generated image upload | [post.controller.ts](../../backend/controllers/post.controller.ts), [cloudinary.ts](../../backend/config/cloudinary.ts) |
| 3.0-4b | Cloudinary | 3.0 Generate and save content | Hosted HTTPS image URL | [post.controller.ts](../../backend/controllers/post.controller.ts), [cloudinary.ts](../../backend/config/cloudinary.ts) |
| 3.0-5a | 3.0 Generate and save content | Workspace records | Generation and activity writes | [post.controller.ts](../../backend/controllers/post.controller.ts), [activityService.ts](../../backend/services/activityService.ts) |
| 3.0-5b | Workspace records | 3.0 Generate and save content | Owned generation history | [post.controller.ts](../../backend/controllers/post.controller.ts), [activityService.ts](../../backend/services/activityService.ts) |

## 4.0 Validate and schedule posts

| Arrow | Source | Destination | Payload or interface | Code evidence |
| --- | --- | --- | --- | --- |
| 4.0-1a | 4.0 Validate and schedule posts | Creator | Saved post, queue or validation result | [Scheduler.tsx](../../frontend/src/pages/Scheduler.tsx), [GenerationScheduleDialog.tsx](../../frontend/src/components/GenerationScheduleDialog.tsx), [post.controller.ts](../../backend/controllers/post.controller.ts) |
| 4.0-1b | Creator | 4.0 Validate and schedule posts | Caption, platforms, time and optional media | [Scheduler.tsx](../../frontend/src/pages/Scheduler.tsx), [GenerationScheduleDialog.tsx](../../frontend/src/components/GenerationScheduleDialog.tsx), [post.controller.ts](../../backend/controllers/post.controller.ts) |
| 4.0-2a | 4.0 Validate and schedule posts | Cloudinary | New image or video bytes | [post.controller.ts](../../backend/controllers/post.controller.ts), [multer.ts](../../backend/config/multer.ts) |
| 4.0-2b | Cloudinary | 4.0 Validate and schedule posts | Hosted HTTPS URL and media type | [post.controller.ts](../../backend/controllers/post.controller.ts), [multer.ts](../../backend/config/multer.ts) |
| 4.0-3a | 4.0 Validate and schedule posts | Workspace records | Post and activity writes | [post.controller.ts](../../backend/controllers/post.controller.ts), [connectedAccounts.ts](../../backend/services/connectedAccounts.ts), [activityService.ts](../../backend/services/activityService.ts) |
| 4.0-3b | Workspace records | 4.0 Validate and schedule posts | Connected account records and saved posts | [post.controller.ts](../../backend/controllers/post.controller.ts), [connectedAccounts.ts](../../backend/services/connectedAccounts.ts), [activityService.ts](../../backend/services/activityService.ts) |

## 5.0 Publish and reconcile

| Arrow | Source | Destination | Payload or interface | Code evidence |
| --- | --- | --- | --- | --- |
| 5.0-1a | 5.0 Publish and reconcile | Zernio | Publication payload or post ID | [schedulerService.ts](../../backend/services/schedulerService.ts) |
| 5.0-1b | Zernio | 5.0 Publish and reconcile | Provider post ID and status | [schedulerService.ts](../../backend/services/schedulerService.ts) |
| 5.0-2a | 5.0 Publish and reconcile | Workspace records | Post status, references and activity writes | [schedulerService.ts](../../backend/services/schedulerService.ts), [connectedAccounts.ts](../../backend/services/connectedAccounts.ts), [activityService.ts](../../backend/services/activityService.ts) |
| 5.0-2b | Workspace records | 5.0 Publish and reconcile | Due/pending posts and eligible accounts | [schedulerService.ts](../../backend/services/schedulerService.ts), [connectedAccounts.ts](../../backend/services/connectedAccounts.ts), [activityService.ts](../../backend/services/activityService.ts) |

## 6.0 Read dashboard and activity

| Arrow | Source | Destination | Payload or interface | Code evidence |
| --- | --- | --- | --- | --- |
| 6.0-1a | 6.0 Read dashboard and activity | Creator | Workspace counts and recent activity | [Dashboard.tsx](../../frontend/src/pages/Dashboard.tsx), [queries.ts](../../frontend/src/api/queries.ts) |
| 6.0-1b | Creator | 6.0 Read dashboard and activity | Dashboard or activity query | [Dashboard.tsx](../../frontend/src/pages/Dashboard.tsx), [queries.ts](../../frontend/src/api/queries.ts) |
| 6.0-2a | 6.0 Read dashboard and activity | Workspace records | Owner-scoped count and activity queries | [dashboardController.ts](../../backend/controllers/dashboardController.ts), [activityController.ts](../../backend/controllers/activityController.ts) |
| 6.0-2b | Workspace records | 6.0 Read dashboard and activity | Counts, events and related post content | [dashboardController.ts](../../backend/controllers/dashboardController.ts), [activityController.ts](../../backend/controllers/activityController.ts) |

## 7.0 Display hosted media

| Arrow | Source | Destination | Payload or interface | Code evidence |
| --- | --- | --- | --- | --- |
| 7.0-1a | 7.0 Display hosted media | Creator | Image or video preview | [RecentGenerations.tsx](../../frontend/src/components/RecentGenerations.tsx), [PostQueuePanel.tsx](../../frontend/src/components/PostQueuePanel.tsx), [GenerationScheduleDialog.tsx](../../frontend/src/components/GenerationScheduleDialog.tsx) |
| 7.0-1b | Creator | 7.0 Display hosted media | Workspace media view | [RecentGenerations.tsx](../../frontend/src/components/RecentGenerations.tsx), [PostQueuePanel.tsx](../../frontend/src/components/PostQueuePanel.tsx), [GenerationScheduleDialog.tsx](../../frontend/src/components/GenerationScheduleDialog.tsx) |
| 7.0-2b | Generate content | 7.0 Display hosted media | Generation media URL | [post.controller.ts](../../backend/controllers/post.controller.ts), [RecentGenerations.tsx](../../frontend/src/components/RecentGenerations.tsx) |
| 7.0-3b | Schedule posts | 7.0 Display hosted media | Saved post media URL and type | [post.controller.ts](../../backend/controllers/post.controller.ts), [PostQueuePanel.tsx](../../frontend/src/components/PostQueuePanel.tsx) |
| 7.0-4a | 7.0 Display hosted media | Cloudinary | Hosted asset URL request | [RecentGenerations.tsx](../../frontend/src/components/RecentGenerations.tsx), [PostQueuePanel.tsx](../../frontend/src/components/PostQueuePanel.tsx) |
| 7.0-4b | Cloudinary | 7.0 Display hosted media | Image or video response | [RecentGenerations.tsx](../../frontend/src/components/RecentGenerations.tsx), [PostQueuePanel.tsx](../../frontend/src/components/PostQueuePanel.tsx) |
| 7.0-5a | 7.0 Display hosted media | Other HTTPS media host | Reused media URL request | [post.controller.ts](../../backend/controllers/post.controller.ts), [PostQueuePanel.tsx](../../frontend/src/components/PostQueuePanel.tsx) |
| 7.0-5b | Other HTTPS media host | 7.0 Display hosted media | Image or video response | [post.controller.ts](../../backend/controllers/post.controller.ts), [PostQueuePanel.tsx](../../frontend/src/components/PostQueuePanel.tsx) |

## A1 Browser application and public boundaries

| Arrow | Source | Destination | Payload or interface | Code evidence |
| --- | --- | --- | --- | --- |
| A1-1a | React SPA | Creator | Interactive forms and workspace views | [App.tsx](../../frontend/src/App.tsx) |
| A1-1b | Creator | React SPA | Browser interaction and content inputs | [App.tsx](../../frontend/src/App.tsx) |
| A1-2a | React SPA | Express API | HTTP API, bearer token, JSON or multipart | [axios.ts](../../frontend/src/api/axios.ts), [queries.ts](../../frontend/src/api/queries.ts), [server.ts](../../backend/server.ts) |
| A1-2b | Express API | React SPA | HTTP JSON / safe text errors | [axios.ts](../../frontend/src/api/axios.ts), [queries.ts](../../frontend/src/api/queries.ts), [server.ts](../../backend/server.ts) |
| A1-3a | React SPA | Clerk | HTTPS browser sign-in and verification | [Login.tsx](../../frontend/src/pages/Login.tsx), [AuthProvider.tsx](../../frontend/src/components/AuthProvider.tsx) |
| A1-3b | Clerk | React SPA | Session and identity UI state | [Login.tsx](../../frontend/src/pages/Login.tsx), [AuthProvider.tsx](../../frontend/src/components/AuthProvider.tsx) |
| A1-4a | React SPA | Social authorization | HTTPS browser authorization navigation | [navigation.ts](../../frontend/src/api/navigation.ts), [Accountss.tsx](../../frontend/src/pages/Accountss.tsx), [socialAuth.controller.ts](../../backend/controllers/socialAuth.controller.ts) |
| A1-4b | Social authorization | React SPA | Return to Accounts with a sync trigger | [navigation.ts](../../frontend/src/api/navigation.ts), [Accountss.tsx](../../frontend/src/pages/Accountss.tsx), [socialAuth.controller.ts](../../backend/controllers/socialAuth.controller.ts) |
| A1-5a | React SPA | Hosted media | HTTPS asset request by URL | [RecentGenerations.tsx](../../frontend/src/components/RecentGenerations.tsx), [PostQueuePanel.tsx](../../frontend/src/components/PostQueuePanel.tsx) |
| A1-5b | Hosted media | React SPA | Image or video bytes | [RecentGenerations.tsx](../../frontend/src/components/RecentGenerations.tsx), [PostQueuePanel.tsx](../../frontend/src/components/PostQueuePanel.tsx) |

## A2 Backend runtime and storage boundaries

| Arrow | Source | Destination | Payload or interface | Code evidence |
| --- | --- | --- | --- | --- |
| A2-1a | Express API | MongoDB | Mongoose reads, writes and updates | [db.ts](../../backend/config/db.ts), [User.ts](../../backend/models/User.ts), [schedulerService.ts](../../backend/services/schedulerService.ts) |
| A2-1b | MongoDB | Express API | User and workspace records | [db.ts](../../backend/config/db.ts), [User.ts](../../backend/models/User.ts), [schedulerService.ts](../../backend/services/schedulerService.ts) |
| A2-2a | Express API | Clerk backend | HTTPS profile / signing-key requests | [clerk.ts](../../backend/config/clerk.ts), [authService.ts](../../backend/services/authService.ts) |
| A2-2b | Clerk backend | Express API | Verified profile data / signing keys | [clerk.ts](../../backend/config/clerk.ts), [authService.ts](../../backend/services/authService.ts) |
| A2-3a | Express API | Gemini | HTTPS text generation instructions | [post.controller.ts](../../backend/controllers/post.controller.ts) |
| A2-3b | Gemini | Express API | Caption and optional image prompt | [post.controller.ts](../../backend/controllers/post.controller.ts) |
| A2-4a | Express API | Pollinations | HTTPS image request, if enabled | [pollinations.service.ts](../../backend/services/pollinations.service.ts) |
| A2-4b | Pollinations | Express API | Generated image bytes | [pollinations.service.ts](../../backend/services/pollinations.service.ts) |
| A2-5a | Express API | Cloudinary | HTTPS generated or uploaded media bytes | [post.controller.ts](../../backend/controllers/post.controller.ts), [cloudinary.ts](../../backend/config/cloudinary.ts) |
| A2-5b | Cloudinary | Express API | HTTPS URL and asset metadata | [post.controller.ts](../../backend/controllers/post.controller.ts), [cloudinary.ts](../../backend/config/cloudinary.ts) |
| A2-6a | Express API | Zernio | HTTPS connect, sync, publish, status calls | [socialAuth.controller.ts](../../backend/controllers/socialAuth.controller.ts), [account.Controller.ts](../../backend/controllers/account.Controller.ts), [schedulerService.ts](../../backend/services/schedulerService.ts) |
| A2-6b | Zernio | Express API | Authorization URL, accounts and status | [socialAuth.controller.ts](../../backend/controllers/socialAuth.controller.ts), [account.Controller.ts](../../backend/controllers/account.Controller.ts), [schedulerService.ts](../../backend/services/schedulerService.ts) |

## A3 Social networks reached through Zernio

This view shows the provider-managed handoff. The cited code verifies the requested platforms and returned status at the Zernio boundary. The provider operates the external network calls.

| Arrow | Source | Destination | Payload or interface | Code evidence |
| --- | --- | --- | --- | --- |
| A3-1a | Zernio | Connected social platforms | Provider-managed authorization and delivery | [socialAuth.controller.ts](../../backend/controllers/socialAuth.controller.ts), [schedulerService.ts](../../backend/services/schedulerService.ts) |
| A3-1b | Connected social platforms | Zernio | Consent and publication outcomes | [socialAuth.controller.ts](../../backend/controllers/socialAuth.controller.ts), [schedulerService.ts](../../backend/services/schedulerService.ts) |

A3 describes the provider-managed handoff beyond the application boundary. The source code establishes the platform choice, request and returned status at the Zernio boundary. See [Zernio account authorization](https://docs.zernio.com/guides/connecting-accounts) and [Zernio publishing](https://docs.zernio.com/cli/posting) for the provider side.


## Database relationships

| Link | Referencing model | Referenced model | Multiplicity |
| --- | --- | --- | --- |
| R1 | Account.user | User | Exactly one user per account, zero or more accounts per user |
| R2 | Generation.user | User | Exactly one user per generation, zero or more generations per user |
| R3 | Post.user | User | Exactly one user per post, zero or more posts per user |
| R4 | ActivityLog.user | User | Exactly one user per event, zero or more events per user |
| R5 | ActivityLog.relatedPost | Post | Zero or one post per event, zero or more events per post |
