# SocialSync AI

> **Next-Generation AI-Powered Social Media Management and Automation Platform**  
> Built with the MERN Stack, TypeScript, Google Gemini AI, Pollinations AI, Clerk, and Zernio.

[![Node.js](https://img.shields.io/badge/Node.js-20%2B-green.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-blue.svg)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue.svg)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6%2B-646CFF.svg)](https://vitejs.dev/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v4-38B2AC.svg)](https://tailwindcss.com/)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

---

## 📌 Executive Summary

**SocialSync AI** is a modern full-stack SaaS platform designed for content creators, agencies, and social media marketing teams. It combines state-of-the-art Generative AI with automated cross-platform social media publishing, scheduling, and analytics.

Instead of switching between disjointed tools to brainstorm captions, design accompanying images, schedule posts across different social networks, and monitor publishing status, SocialSync AI brings the entire workflow into a single unified workspace.

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    subgraph Client ["Frontend (React 19 + TypeScript + Vite)"]
        UI["Tailwind CSS v4 + IBM Plex Sans"]
        Router["React Router 7 (Pages & Layouts)"]
        AuthProv["ClerkProvider (@clerk/react)"]
        Query["TanStack React Query Cache"]
        AxiosClient["Axios HTTP Client (Bearer Auth Interceptor)"]
    end

    subgraph Gateway ["Reverse Proxy & Security"]
        ViteProxy["Vite Dev Proxy (/api -> :5000)"]
        CORS["CORS & Origin Validation"]
    end

    subgraph Backend ["Backend API (Express 5 + TypeScript + Node.js)"]
        AuthMid["Clerk Auth Middleware (@clerk/backend)"]
        RouterLayer["API Routers (Auth, Accounts, Posts, Activity, Dashboard)"]
        CronSched["In-Process Scheduler (node-cron)"]
    end

    subgraph External ["Cloud Services & AI Providers"]
        ClerkAuth["Clerk Identity Platform"]
        MongoAtlas[("MongoDB Atlas Database")]
        GeminiAI["Google Gemini Generative AI"]
        Pollinations["Pollinations AI (Image Generation)"]
        Cloudinary["Cloudinary (CDN & Media Storage)"]
        Zernio["Zernio Multi-Platform Social API"]
    end

    UI --> Router --> AuthProv --> AxiosClient
    AxiosClient -->|Requests with JWT Bearer| ViteProxy --> CORS --> AuthMid
    AuthMid -->|Verify Session Token| ClerkAuth
    AuthMid --> RouterLayer
    RouterLayer -->|Persist Users, Posts, Activity| MongoAtlas
    RouterLayer -->|Generate Captions & Tone| GeminiAI
    RouterLayer -->|Generate Image Prompts| Pollinations
    Pollinations -->|Image Bytes Direct Stream| Cloudinary
    RouterLayer -->|OAuth & Social Connect| Zernio
    CronSched -->|Query Due Posts Every Minute| MongoAtlas
    CronSched -->|Dispatch Scheduled Posts| Zernio
```

---

## 🚀 Key Features

### 1. Seamless Enterprise Authentication (Clerk)
- Fully managed authentication powered by `@clerk/react` and `@clerk/backend`.
- Support for Email/Password, Magic Links, and Social Sign-ins (Google, GitHub, etc.).
- Automated MongoDB user provisioning on first authenticated API request.
- Legacy account migration bridge (`POST /api/auth/link`) with bcrypt password verification.

### 2. Multi-Model AI Studio (Gemini + Pollinations)
- **Caption Generation**: Google Gemini AI produces platform-optimized copy with customizable tone (Professional, Casual, Witty, Inspirational, Urgent).
- **Smart Hashtags**: Automatically generates relevant, trending hashtags tailored to the post topic.
- **AI Image Generation**: Integrated Pollinations AI creates complementary 1024x1024 visuals from descriptive image prompts.
- **Direct Cloud CDN Storage**: Generated images are streamed directly to Cloudinary, ensuring permanent CDN URLs and fast loading.

### 3. Multi-Platform Social Publishing & OAuth (Zernio)
- Single integration connects and manages accounts for:
  - **Twitter / X**
  - **LinkedIn** (Personal & Organization Pages)
  - **Facebook** (Pages & Groups)
  - **Instagram** (Business Accounts)
- Full OAuth 2.0 flow with isolated user profiles and token encryption.

### 4. Automated Smart Scheduler & Cron Dispatcher
- Post scheduling with future timestamps and custom platform selection.
- Background worker (`node-cron`) checks for due posts every minute.
- Pre-publication account validation (ensures platforms remain active before sending).
- Resilient retry logic and status reconciliation for asynchronous publishing jobs.

### 5. Centralized Dashboard & Activity Auditing
- Real-time aggregation of scheduled, published, and drafted posts.
- Comprehensive activity audit trail (`/api/activity`) tracking all generation and publication events.
- Calendar view powered by `react-big-calendar`.

---

## 🛠️ Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router 7, TanStack Query v5, Axios, Lucide Icons, Simple Icons, React Big Calendar, React Hot Toast |
| **Backend** | Node.js (v20+), Express 5, TypeScript, Mongoose 9, Multer, `node-cron`, bcrypt |
| **Authentication** | Clerk (`@clerk/react`, `@clerk/backend`) |
| **AI & Media** | Google Gemini SDK (`@google/genai`), Pollinations AI, Cloudinary SDK |
| **Social API** | Zernio SDK (`@zernio/node`) |
| **Database** | MongoDB Atlas (Mongoose ODM) |
| **Testing** | Node Test Runner (`node --test`), `tsx`, Vitest |

---

## 📂 Repository Structure

```text
├── backend/                     # Express & TypeScript Backend API
│   ├── config/                  # Database, Clerk, Cloudinary, Zernio, and env setup
│   ├── controllers/             # Request handlers (auth, accounts, posts, activity, dashboard)
│   ├── middlewares/             # Clerk auth verification, multer, error handling
│   ├── models/                  # Mongoose Schemas (User, Post, Generation, Activity, Account)
│   ├── routes/                  # Express route definitions
│   ├── services/                # Business logic (scheduler, pollinations, social accounts)
│   ├── tests/                   # Backend automated test suite (168 tests)
│   ├── .env.example             # Backend environment template
│   └── server.ts                # Server entry point
│
├── frontend/                    # React 19 + TypeScript + Vite Client
│   ├── src/
│   │   ├── api/                 # Axios configuration and API client helpers
│   │   ├── components/          # Reusable UI widgets, layout, sidebar, auth boundary
│   │   ├── context/             # React Context (AuthContext)
│   │   ├── pages/               # Views (Home, Dashboard, AiComposer, Scheduler, Accounts, Billing)
│   │   └── App.tsx              # Application routes & provider setup
│   ├── .env.example             # Frontend environment template
│   └── vite.config.ts           # Vite server configuration & API proxy
│
├── docs/                        # Comprehensive Technical Documentation
│   ├── CLERK_AUTHENTICATION.md  # Detailed Clerk authentication specification
│   ├── FRONTEND_BACKEND_INTEGRATION.md # API proxy and communication notes
│   ├── INTERVIEW_QUESTIONS_AND_ANSWERS.md # 100 Q&A viva/interview guide
│   ├── LOGIN_RESILIENCE_REVIEW.md # Auth resilience and edge-case audit
│   ├── PROJECT_TECHNICAL_GUIDE.md # 38KB technical architecture manual
│   └── RESUME_PROJECT_NOTES.md  # Resume bullets and project descriptions
│
├── CONTRIBUTING.md              # Contribution guidelines, branching & PR process
├── design.md                    # Complete UI/UX design tokens and layout guide
└── package.json                 # Monorepo root scripts
```

---

## ⚙️ Quickstart Guide

### Prerequisites
- **Node.js**: `v20.x` or later
- **npm**: `v10.x` or later
- **MongoDB**: Active MongoDB Atlas cluster or local MongoDB instance
- **Accounts & API Keys**:
  - [Clerk Dashboard](https://dashboard.clerk.com) (Publishable & Secret Keys)
  - [Google AI Studio](https://aistudio.google.com) (Gemini API Key)
  - [Pollinations AI](https://pollinations.ai) (Image API Key)
  - [Zernio](https://zernio.com) (Social Media Management API Key)
  - [Cloudinary](https://cloudinary.com) (Cloud Name, API Key, Secret)

---

### Step 1: Clone and Install Dependencies

```bash
git clone <repository-url>
cd "Ai Powered Social Media Manager"

# Install Backend dependencies
cd backend && npm install

# Install Frontend dependencies
cd ../frontend && npm install
cd ..
```

---

### Step 2: Configure Environment Variables

#### Backend Configuration (`backend/.env`)
Create `backend/.env` using `backend/.env.example`:

```env
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173

# MongoDB Connection
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/SocialSync?retryWrites=true&w=majority

# Clerk Authentication
CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...

# AI Services
GEMINI_API_KEY=your_gemini_api_key
Polination_API_KEY=sk_...

# Social Media Integration
ZERNIO_API_KEY=sk_...

# Cloudinary Media Storage
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
CLOUDINARY_URL=cloudinary://<api_key>:<api_secret>@<cloud_name>
```

#### Frontend Configuration (`frontend/.env`)
Create `frontend/.env` using `frontend/.env.example`:

```env
VITE_CLERK_PUBLISHABLE_KEY=pk_test_...
VITE_API_BASE_URL=/api
```

---

### Step 3: Run Development Servers

Run backend and frontend in two separate terminals:

**Terminal 1 (Backend Server):**
```bash
cd backend
npm run dev
# Server listening at http://localhost:5000
```

**Terminal 2 (Frontend Client):**
```bash
cd frontend
npm run dev
# Vite client running at http://localhost:5173
```

Open your browser at **`http://localhost:5173`**.

---

## 🧪 Testing & Quality Assurance

Both frontend and backend are covered by comprehensive automated tests:

```bash
# Run all 168 backend unit & integration tests
cd backend && npm test

# Run frontend tests & build check
cd ../frontend && npm test
npm run build
```

---

## 🔮 Future Roadmap

- [ ] **Webhook Support**: Transition from minute-based cron polling to Zernio real-time webhooks for instantaneous publication feedback.
- [ ] **Distributed Queue Architecture**: Introduce Redis and BullMQ to handle hundreds of thousands of concurrent post dispatches across enterprise accounts.
- [ ] **Multi-Tenant Team Collaboration**: Implement organization workspaces, custom roles (Owner, Editor, Approver, Viewer), and approval workflows.
- [ ] **AI Comment Responder**: Monitor post comments across platforms and draft AI-suggested replies matching the creator's brand voice.
- [ ] **Live Stripe Billing**: Full subscription management integration for Pro, Creator, and Agency tiers.
- [ ] **Advanced Analytics Dashboard**: Track live social metrics (reach, impressions, click-through rates, and engagement ratios).

---

## 👥 Authors & Credits

- **Ritam Chatterjee** — Database Architecture, Integrations, and Backend Development
- **Rudranil** — Backend Lead, Security, and API Architecture
- **Sagnik** — Frontend Architecture and UI/UX Design System

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.
