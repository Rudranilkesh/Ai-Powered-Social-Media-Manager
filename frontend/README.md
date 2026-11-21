# SocialSync AI — Frontend Application

> **Modern, Responsive Social Media Management Client built with React 19, TypeScript, Vite, and Tailwind CSS v4.**

---

## 📖 Overview

The **SocialSync AI Frontend** provides an intuitive, high-performance web interface for content creators and marketing teams. It delivers:
- Frictionless user onboarding and session management through **Clerk**.
- Interactive **AI Studio** for generating text captions, selecting brand voice tones, and creating Pollinations AI visuals.
- Drag-and-drop / calendar-based post scheduling using **React Big Calendar**.
- OAuth social media connection portal via **Zernio**.
- High-level metric visualization on the user **Dashboard**.

---

## 🛠️ Tech Stack & Key Libraries

- **Framework**: [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- **Bundler & Dev Server**: [Vite 8](https://vitejs.dev/) with Rolldown Babel preset
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com/) with custom IBM Plex Sans design tokens
- **Authentication**: [@clerk/react](https://clerk.com/docs/references/react/overview)
- **State Management & Caching**: [@tanstack/react-query v5](https://tanstack.com/query/latest)
- **Routing**: [React Router 7](https://reactrouter.com/)
- **HTTP Client**: [Axios](https://axios-http.com/) (with Clerk Bearer token interceptor)
- **UI & Icons**: [Lucide React](https://lucide.dev/), [@icons-pack/react-simple-icons](https://simpleicons.org/)
- **Notifications**: [React Hot Toast](https://react-hot-toast.com/)
- **Calendar**: [React Big Calendar](https://jquense.github.io/react-big-calendar/)

---

## 📁 Source Directory Architecture

```text
frontend/src/
├── api/                  # Axios HTTP client configuration and interceptors
│   └── axios.ts          # Automatically attaches Clerk session token to every request
├── assets/               # Static assets, branding logos, icons, and illustrations
├── components/           # Reusable UI widgets and layout shells
│   ├── Home/             # Marketing landing page sections (Hero, Features, CTA, Footer)
│   ├── ui/               # Primitive buttons, modals, badges, inputs
│   ├── AccountList.tsx   # Displays connected social media accounts with disconnect option
│   ├── AppToaster.tsx    # Global notification toast container
│   ├── AuthBoundary.tsx  # Handles authentication fallback states
│   ├── AuthProvider.tsx  # ClerkProvider wrapper with custom design tokens
│   ├── Layout.tsx        # Authenticated app shell with persistent Sidebar
│   ├── LinkAccount.tsx   # Zernio OAuth connection triggers for Twitter, LinkedIn, etc.
│   ├── PostQueuePanel.tsx# Shows pending, scheduled, and published posts
│   ├── ProtectedRoute.tsx# Guards authenticated routes from unauthenticated access
│   └── Sidebar.tsx       # Navigation sidebar with user profile and quick links
├── context/              # Global React contexts
│   └── AuthContext.tsx   # Application-level auth state synchronizer
├── pages/                # Route Views
│   ├── Accountss.tsx     # Social accounts management (/accounts)
│   ├── AiComposer.tsx    # AI Post & Image Generation Studio (/ai-composer)
│   ├── Billing.tsx       # Pricing plans & tier preview (/billing)
│   ├── Dashboard.tsx     # Primary metrics, scheduled queue, and activity overview (/dashboard)
│   ├── Home.tsx          # Public SaaS marketing landing page (/)
│   ├── Login.tsx         # Clerk Sign-In & Sign-Up container (/login, /signup)
│   └── Scheduler.tsx     # Content calendar and scheduling interface (/scheduler)
├── App.tsx               # Main Route configuration and application entry
├── index.css             # Tailwind CSS v4 directives and design token variables
└── main.tsx              # React DOM root bootstrapping
```

---

## 🧭 Application Routing & Navigation Map

| Path | Access | Component | Purpose |
| :--- | :--- | :--- | :--- |
| `/` | Public | `<Home />` | Marketing landing page explaining product benefits |
| `/billing` | Public | `<Billing />` | Pricing tiers (Free, Pro, Agency) and feature matrix |
| `/login/*` | Public | `<Login mode="sign-in" />` | Clerk hosted sign-in interface |
| `/signup/*` | Public | `<Login mode="sign-up" />` | Clerk hosted user registration |
| `/dashboard` | **Protected** | `<Dashboard />` | Main dashboard displaying metrics, counts, and recent activity |
| `/accounts` | **Protected** | `<Accountss />` | Manage connected social profiles (Twitter, LinkedIn, Facebook, Instagram) |
| `/scheduler` | **Protected** | `<Scheduler />` | Visual post calendar, time picker, and scheduled queue |
| `/ai-composer`| **Protected** | `<AiComposer />` | AI caption generator, tone selector, and image synthesis |

---

## 🔐 Authentication & API Communication Flow

1. **Clerk Provider Initialization**:
   `AuthProvider.tsx` wraps the application in `<ClerkProvider>` using the `VITE_CLERK_PUBLISHABLE_KEY`.
2. **Route Guarding**:
   `<ProtectedRoute />` checks if the user session is loaded. If unauthenticated, it seamlessly redirects the user to `/login`.
3. **Automatic Bearer Token Injection**:
   Every API request made through `api/axios.ts` intercepts the request and injects the active Clerk session JWT:
   ```typescript
   // Headers attached automatically
   Authorization: Bearer <clerk_session_token>
   ```
4. **Vite Proxying**:
   In development, Vite proxies all requests starting with `/api` directly to `http://localhost:5000`, eliminating CORS hurdles.

---

## 🎨 UI/UX Design System

The application strictly adheres to the design tokens established in [design.md](../design.md):
- **Typography**: IBM Plex Sans with clean modern hierarchy.
- **Palette**: Warm cream and blush backgrounds (`var(--color-surface)`), dark slate ink (`var(--color-ink)`), and deep wine accent buttons (`var(--color-brand)`).
- **Feedback**: Non-blocking toast notifications (`react-hot-toast`) for API actions, copy-to-clipboard, and scheduling confirmations.

---

## 💻 Local Development & Scripts

### 1. Configure Environment
Create `.env` (or `.env.local`) in the `frontend/` directory:
```env
# Clerk Publishable Key (starts with pk_test_ or pk_live_)
VITE_CLERK_PUBLISHABLE_KEY=pk_test_...

# Backend API proxy URL (defaults to /api)
VITE_API_BASE_URL=/api
```

### 2. Available Commands
```bash
# Start Vite development server with HMR
npm run dev

# Type-check and build for production
npm run build

# Run unit and component tests with Vitest
npm run test

# Run ESLint to verify code quality
npm run lint

# Preview production build locally
npm run preview
```

---

## 🔮 Frontend Future Roadmap

- [ ] **Live Post Preview Card**: Real-time mockups of how the generated post will look specifically on Twitter, LinkedIn, Facebook, and Instagram mobile feeds.
- [ ] **Rich-Text / WYSIWYG Editor**: Formatting options (bold, italics, bullet points, emoji picker) for generated post content.
- [ ] **Dark / Light Theme Toggle**: Accessible theme switcher with automatic OS preference detection.
- [ ] **Drag-and-Drop Calendar Scheduling**: Direct drag-and-drop rescheduling on `react-big-calendar`.
- [ ] **Media Cropper & Asset Manager**: Built-in canvas cropper optimized for Instagram aspect ratios (1:1, 4:5, 9:16) before upload.
