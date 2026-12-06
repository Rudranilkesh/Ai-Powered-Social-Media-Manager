# Deploy SocialSync AI to Render

## Test-only demo with the existing Vercel frontend

Use a dedicated test database and test accounts for the demo. In the Render backend environment, keep `NODE_ENV=production`, set `CLERK_DEMO_MODE=true`, and set `FRONTEND_URL=https://ai-powered-social-media-manager.vercel.app`. Use the matching development `pk_test_…` and `sk_test_…` keys for `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`. Deploy the backend from the branch with demo-mode support, then open its public URL and confirm it responds with `Server is Live!`.

In the existing Vercel frontend project, set `VITE_CLERK_PUBLISHABLE_KEY` to the same `pk_test_…` key and `VITE_API_BASE_URL` to the Render backend's HTTPS URL plus `/api`. Apply them to the Vercel environment serving the demo, then redeploy the frontend so Vite includes the values in its build. Keep the secret key on Render. Use the exact Vercel origin configured above when signing in.

For a production launch, remove `CLERK_DEMO_MODE`, connect a custom frontend domain, and configure the matching live Clerk keys and new frontend origin. [Clerk on Vercel](https://clerk.com/docs/guides/development/deployment/vercel)

Deploy the Express API as a Node Web Service and the Vite frontend as a Static Site. If you already created a service on Render, update its settings using the steps below. For a fresh setup, `render.yaml` can also create both services through **New → Blueprint**. Manual setup lets you copy the API's assigned URL before configuring the frontend.

## 1. Prepare the production services

- Choose a frontend hostname you own, such as `app.example.com`. Create a [Clerk production instance](https://clerk.com/docs/guides/development/deployment/production) and complete the domain and DNS setup in Clerk. Use the publishable and secret keys from this same instance. Development Clerk users stay in the development instance.
- Prepare the MongoDB Atlas connection URI with a database user scoped to the application database. After creating the Render API service, copy the outgoing ranges shown under **Connect → Outbound** and allow them in Atlas **Network Access**. If the first deploy fails while Atlas is being configured, redeploy the API after saving the access list. [Render outbound IPs](https://render.com/docs/outbound-ip-addresses)
- Push the repository changes to the branch you want Render to deploy. Select that same branch for both services.

## 2. Create or update the API web service

In Render, use **New → Web Service** and connect the repository. Set the following values.

| Setting | Value |
| --- | --- |
| Runtime | Node |
| Root Directory | `backend` |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm run start:prod` |
| Health Check Path | `/` |

Set these variables in the service's **Environment** tab. Render assigns `PORT` automatically.

| Variable | Value |
| --- | --- |
| `NODE_VERSION` | `24.x` |
| `NODE_ENV` | `production` |
| `FRONTEND_URL` | Exact HTTPS frontend origin, for example `https://app.example.com` |
| `MONGODB_URI` | MongoDB Atlas connection URI |
| `CLERK_PUBLISHABLE_KEY` | Production Clerk publishable key (`pk_live_…`) |
| `CLERK_SECRET_KEY` | Matching production Clerk secret key (`sk_live_…`) |
| `ZERNIO_API_KEY` | Zernio key for the intended social workspace |
| `GEMINI_API_KEY` | Required for AI captions |
| `Polination_API_KEY` | Required for optional AI images. Preserve the spelling and case. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Required for uploaded and generated media storage |

Deploy and copy the API's assigned public HTTPS URL. Opening its root should return `Server is Live!`. The server connects to MongoDB before it starts listening. The Free instance in `render.yaml` suits a demo. It sleeps after 15 minutes without incoming traffic, which pauses the in-process publishing scheduler. Choose an always-on instance for scheduled publishing. If using a Blueprint, update its `plan` when changing the instance type. [Render Web Services](https://render.com/docs/web-services) · [Free instance limits](https://render.com/docs/free)

## 3. Create or update the frontend static site

In Render, use **New → Static Site** and select the same repository and branch.

| Setting | Value |
| --- | --- |
| Root Directory | `frontend` |
| Build Command | `npm ci --include=dev && npm run build` |
| Publish Directory | `dist` |
| `NODE_VERSION` | `24.x` |
| `VITE_API_BASE_URL` | The API's assigned HTTPS URL plus `/api`, for example `https://socialsync-api.onrender.com/api` |
| `VITE_CLERK_PUBLISHABLE_KEY` | The same `pk_live_…` set on the API |

Add a **Rewrite** from `/*` to `/index.html` under **Redirects/Rewrites**. This keeps direct links like `/accounts` and `/insights` working. Add the frontend hostname under **Settings → Custom Domains** and complete DNS verification. Redeploy the static site after changing `VITE_` variables so the new values are included in the build. Keep secrets on the API service. [Render Static Sites](https://render.com/docs/static-sites) · [Render redirects and rewrites](https://render.com/docs/redirects-rewrites)

## 4. Verify the hosted setup

1. Open the API root, then open `/login` and `/accounts` directly on your frontend hostname. Sign in with an authorized production Clerk account and confirm the dashboard loads.
2. Open **Accounts**, connect an authorized social account, and confirm the provider redirects back to the hosted `/accounts` page. Confirm the connection appears after sync.
3. Save a draft, reload the page, and confirm it is still there. If enabling AI or media, generate a caption and upload a small test image to verify those provider credentials.
4. When ready to publish using a test social account, schedule a test post and verify each destination's publishing status in Scheduler. Verify Post Insights for a published destination using the steps below.

### Meta Post Insights

Publishing still runs through Zernio. LinkedIn and X insights use Zernio analytics. For Instagram and Facebook, SocialSync AI reads the matching published destination from Zernio and fetches metrics for that post directly from Meta. The existing authenticated `GET /api/posts/:id/insights` route refreshes metrics when the user opens Post Insights or selects **Check for updates**.

1. In the backend environment, set `META_INSTAGRAM_ACCESS_TOKEN` for the Instagram professional account connected through Zernio. For **Instagram Login**, the token needs `instagram_business_basic` and `instagram_business_manage_insights`. For **Facebook Login**, set `META_INSTAGRAM_LOGIN=facebook` and `META_INSTAGRAM_USER_ID` to the linked Instagram professional account ID. Use a Facebook Login token authorized for that account with `instagram_basic`, `instagram_manage_insights` and `pages_read_engagement`. [Meta Insights documentation](https://developers.facebook.com/docs/insights/guides)
2. Set `META_FACEBOOK_PAGE_ACCESS_TOKEN` to the Page token for the Facebook Page connected through Zernio. The authorizing user needs the Page's analytics access and the token needs `read_insights` and `pages_read_engagement`. [Facebook Page Insights documentation](https://developers.facebook.com/docs/graph-api/reference/insights/)
3. Deploy the backend and the frontend. Open a post published to the authorized account and choose **Check for updates**. Confirm that the numbers correspond to that specific post in Meta Business Suite. LinkedIn continues to use the existing Zernio plan and connection.

Each configured token covers its authorized Instagram account or Facebook Page. Other accounts need their own Meta authorization. Instagram lookups check up to three pages of 50 media items from the authorized account. Meta's reported values, including zeroes, are shown as returned and missing metrics stay unavailable. This refresh flow uses Graph API reads and requires no webhook callback or verification token.
