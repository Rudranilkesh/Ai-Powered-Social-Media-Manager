# Clerk authentication

The frontend uses @clerk/react with the existing SocialSync AI Clerk instance.

## Local setup

1. Install frontend dependencies with npm install.
2. Create frontend/.env.local using frontend/.env.example as a reference. Set VITE_CLERK_PUBLISHABLE_KEY to the publishable key from your Clerk instance.
3. Restart the frontend dev server with npm run dev.
4. Visit /signup to create an account, complete any Clerk verification steps, and visit /login to sign in.

The local env file is ignored by Git. Only a publishable key belongs in a VITE_ variable. Never put a Clerk secret key or session token in frontend source or environment variables exposed to the browser.

## Routes and sessions

- / is public.
- /login/* and /signup/* host Clerk's forms and their nested verification, recovery, and callback steps.
- /dashboard, /accounts, /scheduler, and /ai-composer require a loaded, completed Clerk session.
- Clerk manages authentication redirects, including return URLs. The default destination after authentication is /dashboard.
- The sidebar shows the Clerk user's profile. Sign out revokes the Clerk session and returns to /.

Forms follow the authentication methods and required fields configured in the Clerk Dashboard. Enable the email/password or social methods you want there. The app themes the forms with the existing SocialSync AI design tokens.

## Backend scope

This integration authenticates the frontend. Existing social connections, generation, and scheduling remain demos; Clerk sign-up does not automatically create a MongoDB user record. Backend API controllers/routes are still stubs.

Before exposing a real API, verify Clerk session tokens on every protected backend request and enforce per-user authorization. The currently unused legacy Axios client is not connected to Clerk; use Clerk's getToken() for future authenticated API calls instead of storing tokens in localStorage.
