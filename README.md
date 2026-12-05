# SocialSync AI

SocialSync AI is a full-stack workspace for creating captions, connecting social accounts, scheduling posts, and checking publication status. Clerk handles identity. Gemini generates text, Pollinations provides optional images, and Cloudinary stores media. Express and MongoDB persist workspace records, and an in-process scheduler publishes due posts through Zernio.

Start with the [current documentation index](docs/README.md). The [technical guide](docs/PROJECT_TECHNICAL_GUIDE.md) describes the implemented routes, data model, and provider boundaries.

## Deploy to Render

Follow the [Render deployment guide](docs/RENDER_DEPLOYMENT.md) to configure the API, frontend, MongoDB and Clerk production instance.

## Run locally

1. Install dependencies in both `backend` and `frontend` with `npm install`.
2. Configure the ignored environment files using the [backend setup](backend/README.md) and [Clerk configuration guide](docs/CLERK_AUTHENTICATION.md).
3. Run `npm run server` inside `backend` and `npm run dev` inside `frontend` in separate terminals.
4. Open `http://localhost:5173`. Vite proxies `/api` to the backend on port 5000.

On Windows, use `npm.cmd` if PowerShell blocks the npm script wrapper. Configure authorized provider test accounts before demonstrating live generation or publication. Billing is a frontend plan preview. Run one scheduler-enabled backend process for the current development setup.
