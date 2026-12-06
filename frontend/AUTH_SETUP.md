# Clerk Authentication & User Identity Guide

> **Full-Stack Authentication Architecture for SocialSync AI using `@clerk/react` and `@clerk/backend`.**

---

## 📌 Architecture Overview

SocialSync AI implements an enterprise-grade, zero-trust authentication architecture where **Clerk** acts as the single source of truth for identity, and **MongoDB** maintains local user workspaces and resource ownership.

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Frontend as Frontend (@clerk/react)
    participant Clerk as Clerk Cloud
    participant Backend as Express API (@clerk/backend)
    participant DB as MongoDB Atlas

    User->>Frontend: Accesses /login or /signup
    Frontend->>Clerk: Submits credentials / OAuth
    Clerk-->>Frontend: Returns authenticated session & JWT token
    Frontend->>Frontend: Stores session; redirects to /dashboard

    Note over Frontend,Backend: Authenticated API Request
    Frontend->>Backend: HTTP Request + Header: Authorization: Bearer <token>
    Backend->>Clerk: Authenticates request (clerkClient.authenticateRequest)
    Clerk-->>Backend: Validates JWT signature & claims (sub, issuer, exp)
    Backend->>DB: Finds or Provisions User record by clerkId
    DB-->>Backend: Returns Mongo user document (_id)
    Backend->>Backend: Attaches req.user = user
    Backend-->>Frontend: Responds with requested data (200 OK)
```

---

## 🛠️ Configuration & Environment Setup

### 1. Clerk Dashboard Setup
1. Create an application in the [Clerk Dashboard](https://dashboard.clerk.com).
2. Under **User & Authentication**, configure your desired sign-in methods:
   - Email address with Password or Email Code / Link
   - Social Connections: Google, GitHub, Apple, etc.
3. Obtain your **Publishable Key** (`pk_test_...`) and **Secret Key** (`sk_test_...`).

---

### 2. Frontend Configuration (`frontend/.env`)
The frontend only ever receives the public publishable key:

```env
# Exposed to the browser bundle
VITE_CLERK_PUBLISHABLE_KEY=pk_test_c2hpbmluZy1oeWVuYS05NzE5LmNsZXJrLmFjY291bnRzLmRldiQ
VITE_API_BASE_URL=/api
```

> ⚠️ **Security Warning**: Never place `CLERK_SECRET_KEY` in `frontend/.env` or any `VITE_` prefixed variable.

---

### 3. Backend Configuration (`backend/.env`)
The backend requires both keys and the frontend origin for CORS and session validation:

```env
CLERK_SECRET_KEY=sk_test_9Akv4pN2AF6i8boNxgMBXInfiTbPXplhcltf8Xa3m1
CLERK_PUBLISHABLE_KEY=pk_test_c2hpbmluZy1oeWVuYS05NzE5LmNsZXJrLmFjY291bnRzLmRldiQ
FRONTEND_URL=http://localhost:5173

# Optional: PEM Public Key for networkless local JWT verification
# CLERK_JWT_KEY="-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----"
```

---

## 💻 How It Works in Code

### Frontend Implementation
1. **Application Provider (`frontend/src/components/AuthProvider.tsx`)**:  
   Wraps the entire React application with `<ClerkProvider>` styled to match the SocialSync AI design system (custom fonts, border radiuses, brand button colors).
2. **Route Guarding (`frontend/src/components/ProtectedRoute.tsx`)**:  
   Ensures unauthenticated users cannot access `/dashboard`, `/accounts`, `/scheduler`, or `/ai-composer`.
3. **Axios Token Interceptor (`frontend/src/api/axios.ts`)**:  
   Automatically resolves `window.Clerk.session.getToken()` and injects it as an `Authorization: Bearer <token>` header on every backend API request.

### Backend Implementation
1. **Clerk Configuration Validator (`backend/config/clerk.ts`)**:  
   Ensures the secret key and publishable key belong to the exact same instance type (`test` vs `live`) and validates instance domains at boot time.
2. **Auth Middleware (`backend/middlewares/auth.middlewares.ts`)**:  
   - Intercepts requests, validates the Bearer token against Clerk.
   - Enforces session expiration and issuer domain matching.
   - Resolves the matching MongoDB `User` document. If this is the user's first time signing in, it automatically creates a corresponding MongoDB `User` document with their verified Clerk email and `clerkId`.
3. **Legacy Migration Route (`backend/routes/authRoutes.ts`)**:  
   Allows pre-existing users to migrate and link legacy accounts securely via `POST /api/auth/link` by verifying their old password with bcrypt under an active Clerk session.

---

## 🔒 Security & Best Practices

- **Zero Secret Exposure**: Only the publishable key is exposed to Vite client code. Secret keys remain strictly on the backend.
- **Strict Bearer Authorization**: Cookies alone cannot authenticate the backend API; every protected route requires an explicit Bearer JWT in the request headers.
- **CORS Protection**: The Express API restricts incoming cross-origin requests specifically to `FRONTEND_URL`.
- **Database Indexing**: The `clerkId` field in MongoDB is uniquely indexed (`User.createIndexes()`) to prevent race conditions during concurrent first-time logins.
- **Rate-Limited Account Linking**: Account linking attempts are rate-limited to prevent brute-force password guessing on legacy accounts.

---

## ❓ Troubleshooting Common Authentication Issues

| Symptom | Root Cause | Fix |
| :--- | :--- | :--- |
| **"Sign-in is unavailable" on Frontend** | `VITE_CLERK_PUBLISHABLE_KEY` is missing or invalid | Ensure `frontend/.env` contains the valid key starting with `pk_test_` or `pk_live_` and restart the Vite dev server. |
| **Backend error: "Clerk keys must be valid keys for the same instance type"** | Mismatched keys (e.g. `pk_test_` with `sk_live_`) | Verify both keys in `backend/.env` come from the same Clerk project environment. |
| **401 Unauthorized on API calls** | Missing Bearer token or token expired | Check the Network tab in DevTools to confirm the `Authorization: Bearer ...` header is attached by Axios. |
| **CORS blocked error** | `FRONTEND_URL` does not match client origin | Ensure `FRONTEND_URL` in `backend/.env` exactly matches `http://localhost:5173`. |
