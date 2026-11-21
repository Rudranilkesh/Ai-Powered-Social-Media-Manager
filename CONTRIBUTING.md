# Contributing to SocialSync AI

First off, thank you for considering contributing to **SocialSync AI**! 🎉  
Whether you are fixing a bug, adding a new social platform provider, refining the AI prompt generation pipeline, or enhancing the frontend UI, your contributions help make this platform better for everyone.

Please take a few moments to review this guide before submitting your pull requests.

---

## 📜 Code of Conduct

We are committed to providing a welcoming, inclusive, and harassment-free environment for everyone. Please be respectful, constructive, and collaborative in all issues, pull requests, and discussions.

---

## 🏗️ Development Workflow

### 1. Fork & Clone
Fork the repository on GitHub, then clone your fork locally:
```bash
git clone https://github.com/<your-username>/Ai-Powered-Social-Media-Manager.git
cd "Ai-Powered-Social-Media-Manager"
```

### 2. Branching Strategy
Always create a descriptive branch off `main` for your work. Never commit directly to `main`:
- `feature/<feature-name>` for new features (e.g. `feature/instagram-reels-support`)
- `fix/<bug-description>` for bug fixes (e.g. `fix/scheduler-timezone-offset`)
- `docs/<doc-topic>` for documentation changes (e.g. `docs/api-guide-update`)
- `refactor/<module-name>` for code cleanup without functional changes

```bash
git checkout -b feature/gemini-stream-generation
```

### 3. Environment Setup
Make sure you have Node.js 20+ installed.
1. Copy `.env.example` to `.env` in both `backend` and `frontend`:
   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```
2. Fill in the required local development credentials (Clerk, MongoDB, Gemini, Zernio, Cloudinary).
3. Install dependencies in both folders:
   ```bash
   cd backend && npm install
   cd ../frontend && npm install
   ```

---

## 📐 Coding Standards & Guidelines

### TypeScript & Strict Typing
- We write all code in strict **TypeScript**.
- Avoid using `any`. Define explicit interfaces or types for all request bodies, API responses, and database schemas.
- Ensure all modules pass `tsc` without errors.

### Backend Practices (Node.js & Express)
- Place business logic in `services/`, request validation and orchestration in `controllers/`, and schema definitions in `models/`.
- Every protected endpoint **must** verify Clerk authentication via `middlewares/auth.middlewares.ts`.
- Never expose sensitive credentials, provider tokens, or database error traces to the client response.
- Use parameterized queries and sanitize all external inputs.

### Frontend Practices (React 19 & Tailwind CSS v4)
- Keep components modular and reusable under `src/components/`.
- Follow the design system tokens defined in [design.md](design.md) (IBM Plex Sans, warm surface colors, wine brand accents).
- Use **TanStack Query** for server state management and caching. Do not store server data in global React state.
- Keep the UI responsive across mobile, tablet, and desktop viewports.

---

## 🧪 Testing Guidelines

Before opening a pull request, you **must** verify that all tests pass and your changes do not break existing functionality:

```bash
# 1. Run Backend Test Suite (All 168 tests must pass)
cd backend
npm test

# 2. Verify Backend Build
npm run build

# 3. Run Frontend Tests & Build
cd ../frontend
npm test
npm run build

# 4. Run Linter
npm run lint
```

If you add new endpoints or services, write corresponding unit/integration tests under `backend/tests/` or `frontend/tests/`.

---

## 💬 Commit Message Convention

We follow the **Conventional Commits** specification:

```text
<type>(<scope>): <short description>

[optional body]
```

### Common Types:
- `feat`: A new user-facing feature
- `fix`: A bug fix
- `docs`: Documentation only changes
- `refactor`: Code change that neither fixes a bug nor adds a feature
- `test`: Adding missing tests or correcting existing tests
- `chore`: Changes to build process, dependency updates, or auxiliary tools

**Examples:**
- `feat(scheduler): add retry mechanism for transient Zernio timeouts`
- `fix(auth): handle expired Clerk session tokens gracefully in axios client`
- `docs(readme): add environment setup guide for MongoDB Atlas`

---

## 🚀 Submitting a Pull Request (PR)

1. **Rebase against `main`**:
   ```bash
   git fetch origin
   git rebase origin/main
   ```
2. **Push to your fork**:
   ```bash
   git push origin feature/your-feature-name
   ```
3. **Open a PR**: Go to the original repository and click **New Pull Request**.
4. **PR Checklist**:
   - [ ] Clear title following conventional commits.
   - [ ] Description explaining what changed and why.
   - [ ] Linked related issue (e.g. `Fixes #12`).
   - [ ] All automated tests pass (`npm test` in backend and frontend).
   - [ ] Code has been linted and formatted.
   - [ ] Relevant documentation updated.

---

## 💡 Areas Where We Need Help

Check our [Future Roadmap](README.md#-future-roadmap) for inspiration:
- **Zernio Webhook Handlers**: Implementing real-time event webhooks to replace cron polling.
- **Queue Workers**: Integrating BullMQ / Redis for distributed job processing.
- **Feed Previews**: Visual preview components for LinkedIn, Twitter, and Instagram.
- **Video Optimization**: Automated transcoding and video thumbnail extraction.

Thank you for helping build SocialSync AI! ❤️
