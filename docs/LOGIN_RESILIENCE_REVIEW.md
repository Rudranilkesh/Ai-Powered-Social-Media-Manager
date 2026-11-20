# SocialSync AI login resilience review

Date: 2026-11-20. Source baseline: `e7b3504a`. Assigned role: **1 — Authentication and rate limiting**.

## Scope and authentication flow

This is a local review of the current Clerk integration and its legacy account-linking boundary. It is not an assessment of Clerk's hosted password verifier or a production penetration test. Application authentication behavior was left unchanged.

Normal sign-in and sign-up use Clerk's forms at `/login/*` and `/signup/*`. The authenticated frontend obtains a fresh session token for API requests. The backend verifies its signature, issuer, authorized frontend, session type, and session status, then resolves the MongoDB user for `GET /api/auth/me`. The application no longer performs password verification for ordinary sign-in: `/api/auth/login` and `/api/auth/register` return 410.

The remaining bcrypt path is `POST /api/auth/link`, which links a pre-Clerk workspace. Its order is: JSON parsing with a 100 KB limit; bearer-header checks; Clerk session verification; five-attempt rate limit; password type and 72-byte validation; trusted Clerk profile lookup; legacy MongoDB lookup; bcrypt comparison; atomic linking update. Consequently, invalid password payloads still consume limiter capacity, and Clerk token verification runs before rate-limit rejection. Rate-limit rejection skips the profile lookup, database lookup, bcrypt comparison, and linking update.

Evidence: [auth routes](../backend/routes/authRoutes.ts), [authentication middleware](../backend/middlewares/auth.middlewares.ts), [Clerk configuration](../backend/config/clerk.ts), [auth controller](../backend/controllers/authController.ts), and [current authentication policies](CLERK_AUTHENTICATION.md).

## Local verification

Run from the repository root with Node 24.4.0 and the installed dependencies:

```powershell
node scripts/review-login-resilience.mjs --focused
node scripts/review-login-resilience.mjs --probe
```

The runner inherits operating-system path settings only, redirects dotenv to an empty temporary file, and gives Vite an empty environment directory and temporary cache. Its network guard rejects non-loopback connections and the application's normal local service ports. Tests use synthetic sessions, generated signing keys, mocked Clerk/MongoDB operations, and ephemeral loopback fixture servers. The startup fixture mocks the database and scheduler. No actual Clerk login, developer credential, customer account, MongoDB connection, or external provider request is required.

The first command runs the existing backend auth/startup tests, eight focused backend tests, the existing frontend auth/API tests, and a frontend source type-check. The second creates a temporary, isolated frontend regression probe from the existing mocked test harness, runs only the new race scenario, and removes that temporary test in cleanup. It currently exits **1** because the finding below is reproducible; this is not a passing regression check. It does not change the normal frontend test suite or mark the failure as expected.

Final results: **41 backend tests passed; 19 frontend tests passed; frontend source type-check passed**. The separate probe ran one scenario and failed with `expected 'loading' to be 'Fictional User B'`; the ten copied baseline tests were filtered out of that probe and had already passed in the normal run. The main offline runner exited 0, and the probe exited 1. These are local test outcomes, not production login latency or capacity measurements.

## Check results

Line numbers below refer to the reviewed source baseline. Test names are stable evidence for the newly added checks.

| Check | Expected | Observed | Pass / Fail / Unverified |
| --- | --- | --- | --- |
| Authentication owner and retired routes | Clerk owns ordinary sign-in; legacy endpoints cannot issue application JWTs. | `/login` and `/register` return 410, no session cookie or token, and no bcrypt call. `authController.ts:40`; focused test `retired password login and registration never call a password verifier or create a session`. | Pass |
| Invalid sessions before account access | Reject forged, expired, wrong-issuer/frontend, pending, machine, and template tokens before looking up user data. | Existing `clerk-auth.test.mjs` cases reject these inputs; cookie-only and oversized bearer headers also skip token verification. `auth.middlewares.ts:11`; `config/clerk.ts:38`. | Pass |
| Linking input validation before expensive account work | Password must be a nonempty string no longer than 72 UTF-8 bytes. | Missing, null, non-string, empty, 73-byte ASCII, and 74-byte multibyte inputs return 400 with zero profile/DB/bcrypt calls; 72-byte ASCII and multibyte inputs reach the mocked verifier. `authController.ts:15`; focused test `linking validates password type and UTF-8 byte length before provider, database, or bcrypt`. | Pass |
| Five-attempt linking limit | Five attempts per verified Clerk user per 15 minutes, as documented. | First five wrong-password requests return 401; sixth returns 429 with `Retry-After` in 1–900 seconds. Profile/DB/bcrypt spies remain at five calls; update remains zero. `authRoutes.ts:13`; focused test `the sixth linking attempt returns 429 without invoking profile, database, or bcrypt`. | Pass |
| Legitimate users sharing a source | The documented per-user key should not exhaust another user's linking allowance. | After one fictional user reaches the limit, another fictional user on the same loopback source can still attempt linking. This is a limiter-key check, not an abuse-detector accuracy measurement. Focused test `fictional users on the same loopback network have independent linking budgets`. | Pass |
| Shared rate-limit state across instances | The docs explicitly describe a process-local limiter. A distributed acceptance threshold is undefined. | Two separately initialized real routers each admit five comparisons for the same fictional identity: ten total. No shared store is configured. Documented local behavior is confirmed; a global acceptance policy remains undefined. `authRoutes.ts:13`; `CLERK_AUTHENTICATION.md:86`; focused test `two router instances each allow five attempts for the same fictional user`. | Unverified |
| Limiter-store failure | Rejected requests must not reach the password verifier. An application-level outage policy is not explicitly documented. | Mocked `MemoryStore.increment` failure returns 500 through the actual error handler; profile/DB/bcrypt/update calls remain zero; no cookie is issued. Installed limiter defaults to `passOnStoreError: false`. Focused test `a limiter-store failure blocks linking before bcrypt and omits secrets from logs and response`. This passes the defensive check; outage acceptance policy is undefined. | Pass |
| Access after the window expires | A legitimate attempt can proceed after the documented 15-minute window. | A Date-only test clock advances 900,001 ms, then a matching mocked password links successfully with one atomic update and a public user DTO. Focused test `a fictional user can link after the 15-minute window expires`. | Pass |
| Legacy workspace ownership | A verified email match alone must not adopt an existing workspace. | Existing tests require explicit password proof, reject wrong passwords without updates, and verify atomic linking preserves the original MongoDB ID. `authService.ts:31`; `authController.ts:21`. | Pass |
| Backend/provider outages and stale profile requests | Safe, retryable failures; obsolete profile responses must not authenticate the wrong workspace. | Existing tests verify safe 503 provider/JWKS failures, frontend retry without sign-out, cancellation on unmount, and stale profile/token rejection. `auth-context.test.tsx`; `clerk-auth.test.mjs`; `AuthContext.tsx:46`. | Pass |
| Delayed linking response after an account switch | The completed profile of the new active session must remain usable. | The isolated probe first displays fictional user B, then resolves user A's old linking POST. The UI becomes `loading` instead of keeping B. `AuthContext.tsx:74`. Probe: `keeps the new workspace when a late linking response belongs to the old session`. | Fail |
| Recovery after losing the legacy password | A legitimate user should have an actionable, verified recovery path. | Docs mention administrative recovery but provide no contact, ownership-verification procedure, or runbook; the linking screen provides only password entry and sign-out. `CLERK_AUTHENTICATION.md:78`; `LinkAccount.tsx:25`. An external process may exist but was not available for review. | Unverified |
| Sensitive data in tested error output | Do not disclose passwords, bearer tokens, or provider/store exception details. | The mocked store failure logs status/name only and returns `Server Error`; synthetic secret markers appear in neither logs nor response. Provider and frontend sign-out failures also use safe messages. `error.middlewares.ts:13`; existing and focused error tests. | Pass |
| Clerk MFA, hosted throttling, recovery, and initialization failure at runtime | Use the application's configured provider policy. | Provider settings are not exported in this repository; no third-party login was exercised. `AuthBoundary.tsx:8` provides separate failure/reload, loading, and loaded states; frontend type-check passes, but provider runtime transitions were not exercised in this review. | Unverified |
| Distributed detection and missing signals | Evaluate an actual local risk evaluator if one exists. | No local authentication risk evaluator or event-consumption interface was found in the reviewed source. No 10,000-event workload was sent anywhere. Detection counts, false challenges, and detection delay cannot be measured. | Unverified |
| Login performance and observability | Apply documented latency/error/queue targets. | No auth latency SLO, password-verification benchmark, queue-depth metric, or auth decision metric was found in the reviewed source/configuration. Axios's 150,000 ms timeout (`api/axios.ts:15`) is a transport timeout, not an authentication latency target. No capacity or latency acceptance threshold is defined. | Unverified |

## Findings ordered by impact

### F1 — Medium: a stale linking response can strand a newly authenticated workspace

**Evidence:** `frontend/src/context/AuthContext.tsx:74–75` awaits the linking POST and then unconditionally replaces `result` using the session ID and attempt captured before the request. Unlike the profile GET at lines 46–55, it has no cancellation/obsolescence guard. At lines 57–60 the stale result does not match the active session, so the context becomes loading. Replacing `result` does not change the profile effect's dependencies, so it does not trigger a replacement GET. The offline regression probe reproduces this after a valid new-session profile has already loaded.

**Impact:** legitimate access can remain stuck until the user reloads or another synchronization is triggered. The session guard prevents user A's workspace from being shown to user B; this test did not demonstrate cross-account data access or an authentication bypass.

**Smallest recommended fix:** discard linking results when the originating session or synchronization attempt is no longer current, using a current request/session guard like the profile path. Apply the same guard when handling completion feedback. Do not relax the session check to hide the loading state.

**Regression check:** rerun `node scripts/review-login-resilience.mjs --probe` and require it to exit 0 and retain B's workspace after A's delayed response. Also cover a synchronization retry that occurs while linking is pending.

### F2 — Medium when scaled: linking budgets multiply across instances

**Evidence:** `backend/routes/authRoutes.ts:13–20` supplies no shared store. The installed `express-rate-limit` defaults to `MemoryStore`. The two-router fixture reaches ten bcrypt calls for the same fictional identity within one window, with each router enforcing its own five-attempt allowance. Restarting a process also loses its in-memory state.

**Impact:** a deployment with multiple independent stores cannot enforce a deployment-wide five-attempt policy. This is an existing documented limitation (`CLERK_AUTHENTICATION.md:86`), not a newly discovered violation of the documented single-process behavior. No evidence of an actual multi-instance production deployment was available.

**Smallest recommended fix:** before scaling, explicitly define the deployment-wide policy and configure a shared atomic limiter store or an equivalent gateway rule keyed by a trusted authenticated identity. Preserve the pre-bcrypt placement and document the outage behavior. A shared store is not necessary to satisfy the current single-process development policy.

**Regression check:** share a mocked store across two actual routers and require the sixth combined attempt to return 429 without a sixth bcrypt call. Simulate a store outage and verify the chosen failure policy explicitly.

### F3 — Low, operational: legacy password recovery is not actionable in the repository

**Evidence:** `docs/CLERK_AUTHENTICATION.md:78` refers to a separately verified administrative recovery process, but no procedure or recovery destination is provided. `frontend/src/components/LinkAccount.tsx:25–32` offers the original-password input and sign-out only.

**Impact:** someone who controls the correct verified Clerk identity but has forgotten the old workspace password has no documented next step. Resetting a Clerk password does not prove the original legacy password required by this endpoint. An out-of-repository support procedure could reduce this finding.

**Smallest recommended fix:** document the actual support destination, ownership checks, authorization, and audit steps for administrative recovery, then expose that help from the linking screen. Keep password failures and email-only matches from silently linking accounts.

**Regression check:** verify a fictional user can find the recovery instructions; mocked denied/pending recovery must leave account ownership unchanged and must not grant workspace access.

## Coverage limits and assumptions

- This role verifies the application's local boundary. Hosted Clerk password verification, MFA challenges, CAPTCHA, hosted login throttling, session administration, and recovery configuration remain outside scope. No claim is made that those controls are missing at Clerk.
- No application risk evaluator exists in the reviewed TypeScript source, so detector sensitivity, missing-signal behavior, a 10,000-event evaluation, false-positive counts, and time-to-detection are unmeasured. A loopback shared-network fixture establishes only per-user limiter isolation.
- There is no defined login latency/capacity target in the reviewed authentication documentation or configuration. Bcrypt is mocked in the new policy-order tests, so their durations cannot measure password-verification performance. Existing password-proof tests use generated test hashes; their test work factor does not establish a production password-hash policy.
- The actual deployment replica count, reverse-proxy rate policies, external recovery procedures, access logs, and provider settings were not inspected. These could change the operational conclusions.
- A blocked linking request begins with an already authenticated Clerk session. It must not link MongoDB ownership or issue a new application session; it is not expected to revoke the pre-existing Clerk session.
- Reviewed sources include the current authentication Markdown documentation, TypeScript auth/frontend integration, installed limiter behavior, and scoped tests. This review is not a whole-application security certification or a review of every historical design document.

## Changes made for this review

- Added `backend/tests/login-resilience.test.mjs`: eight focused local tests of the actual router and limiter with mocked account dependencies.
- Added `scripts/review-login-resilience.mjs`: isolated offline test runner and an opt-in reproduction probe.
- Added this report. No production authentication implementation, environment file, dependency, or provider setting was changed.
