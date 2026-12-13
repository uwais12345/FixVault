# FixVault — Live Demo Guide

**Tagline:** *Fix it once, never debug it twice.*

This guide supports a 3–5 minute live demonstration of FixVault using **synthetic demo data only** (never use personal email addresses, real passwords, or production secrets during demos).

---

## 1. 30-second project introduction

> "FixVault is a full-stack MERN developer knowledge base I built to solve a common engineering problem: teams repeatedly lose solved bug fixes in chat logs and closed tickets. In FixVault, developers authenticate with JWTs, log structured bug fixes with exact error text, root cause, solution, severity, environment, and tags, search past errors using MongoDB full-text relevance search, upvote helpful fixes atomically, comment chronologically, and view community insights on a live dashboard."

---

## 2. Practical problem & solution summary

- **Problem:** Developers waste hours re-debugging familiar errors (CORS blocks, database lookup failures, deployment config bugs) because prior fixes lack searchable error context.
- **Solution:** A centralized React + Express + MongoDB knowledge base indexed specifically on `errorMessage`, `title`, and `tags`, paired with community validation (`upvotes` and `comments`) and aggregation analytics.

---

## 3. Prerequisites before starting the live demo

Use the live deployed application at **https://fixvault.vercel.app** (routing `/api/*` via Vercel rewrites to `https://fixvault-backend.onrender.com`, monitored every 5 minutes by UptimeRobot).

- **Live health checks:** `GET https://fixvault.vercel.app/api/health` and `GET https://fixvault-backend.onrender.com/api/health` (`200`, `"database": "connected"`).
- **Optional local fallback:** Run `npm run dev` (port `5000`) and `npm --prefix client run dev` (port `5173`) in separate PowerShell terminals to demo at `http://localhost:5173`.
- Open **https://fixvault.vercel.app** in Chrome (optionally open a second Incognito window for the second synthetic developer account).

Synthetic demo accounts for walkthroughs:
- **Developer A (Author):** Name `Alex Rivera`, Email `alex.demo@example.com`, Password `<choose a temporary 10+ char demo password>`
- **Developer B (Reviewer):** Name `Sam Patel`, Email `sam.demo@example.com`, Password `<choose a different temporary 10+ char demo password>`

---

## 4. Three-to-five-minute live walkthrough script

### Step 1 — Protected routing, registration & login (~45s)

1. Navigate directly to `https://fixvault.vercel.app/dashboard` while logged out -> highlight immediate redirect to `/login` (`ProtectedRoute`).
2. Click **Create an account** (`/register`) and register **Developer A** (`alex.demo@example.com`).
   - *Talking point:* Registration validates input (`express-validator`), hashes the password with `bcrypt`, stores the user without returning a JWT, and redirects cleanly to `/login` with a confirmation notice.
3. Log in with Developer A's credentials -> lands on `/dashboard`.

### Step 2 — Dashboard overview & Recharts analytics (~30s)

1. Point out the personalized welcome banner, the four KPI cards (**Total Fixes**, **Total Developers**, **Total Upvotes**, **Total Comments**), and the three Recharts panels (**Severity**, **Environment**, **Top Tags**).
2. Point out **Trending Fixes** and **Recent Fixes** links.
   - *Talking point:* Backed by `GET /api/stats`, which runs `User.countDocuments()`, `Comment.aggregate()` (with `$lookup` to ignore orphan comments), and a single-pass `Fix.aggregate([{ $facet: ... }])` concurrently via `Promise.all()`.

### Step 3 — Creating a structured bug fix (~45s)

1. Click **New Fix** (`/fixes/new`) and create a synthetic entry:
   - **Title:** `CORS policy error on React fetch`
   - **Error Message:** `Access to fetch at 'http://localhost:5000/api/auth/login' has been blocked by CORS policy`
   - **Root Cause:** `Browser blocked cross-origin request because API server lacked matching origin rules or local proxy configuration.`
   - **Solution:** `Route client requests through the Vite /api proxy during development or configure explicit origin allowlisting on Express.`
   - **Environment:** `dev` | **Severity:** `medium` | **Tags:** `cors, express, react`
2. Submit -> navigates directly to `/fixes/:id` using the backend-returned `_id`.

### Step 4 — Searching by error message & client-side filtering (~45s)

1. Navigate to **Explore Fixes** (`/fixes`) and search for `cors policy`.
2. Show how `/fixes?q=cors%20policy` stays synchronized in the URL bar (browser Back/Forward and page refresh preserve the query).
   - *Talking point:* `GET /api/fixes/search?q=...` uses MongoDB's native `$text` compound index across `errorMessage`, `title`, and `tags`, sorted by `$meta: 'textScore'`. Route `/search` is mounted before `/:id` in Express.
3. Demonstrate combining **Severity**, **Environment**, **Tag** dropdowns, and sorting controls, then clear filters.

### Step 5 — Viewing details, clipboard copy & editing (~30s)

1. Open the created fix (`/fixes/:id`), click **Copy Error** / **Copy Solution** to show confirmed clipboard feedback.
2. Click **Edit** (`/fixes/:id/edit`), adjust the solution or add tag `vite`, and save -> verify updated content renders safely as plain text.
3. Briefly visit **My Fixes** (`/my-fixes`) to show author-filtered entries.

### Step 6 — Secondary user: upvoting, commenting & author-only permissions (~45s)

1. In an Incognito browser window, register/log in as **Developer B** (`sam.demo@example.com`).
2. Search for `cors policy` and open Developer A's fix (`/fixes/:id`).
3. Click **Upvote** (`POST /api/fixes/:id/upvote`), refresh the page (`F5`) to show MongoDB persistence, click again to remove, and click once more to upvote.
   - *Talking point:* Uses a single atomic `Fix.findOneAndUpdate` aggregation pipeline (`$setUnion` / `$filter`) so concurrent votes never duplicate or drop updates.
4. Post a short comment (`"Verified with Vite proxy in dev environment."`) and refresh to show deterministic chronological ordering (`Comment` index `{ fix: 1, createdAt: 1, _id: 1 }`).
5. Confirm **Edit** and **Delete** controls are **not** shown to Developer B, and mention that direct `PUT`/`DELETE` API requests as Developer B return HTTP `403`.

### Step 7 — Developer A cleanup, Profile & Logout (~30s)

1. Switch back to Developer A, open **Profile** (`/profile`) to show read-only identity details and live contribution counts (`GET /api/auth/me` + fixes list).
2. Return to the demo fix, click **Delete**, confirm inside the accessible `ConfirmDialog` modal, and show that the fix and its comments disappear cleanly from `/my-fixes` and `/fixes`.
3. Click **Sign out**, confirming `fixvault_token` is cleared and `/dashboard` requires login again.

---

## 5. Technical architecture highlights

- **Same-origin API routing:** Local development uses Vite's `/api` proxy, and production uses Vercel rewrites in `client/vercel.json`, keeping the backend clean without permissive CORS rules while forwarding `Authorization: Bearer` headers.
- **Session & stale-response protection:** `AuthContext` pairs `AbortController` cancellations with a session epoch check in Axios interceptors so an older `401` cannot overwrite a newer login, and network timeouts (`75s` in production builds for Render free-tier cold starts) display recovery guidance without retrying mutations.
- **Database aggregations (`GET /api/stats`):** Combines `User.countDocuments()`, `Comment.aggregate()` (`$lookup` excluding any orphaned comments), and a single-pass `Fix.aggregate([{ $facet: ... }])` concurrently via `Promise.all()`.
- **Non-transactional comment cleanup:** `DELETE /api/fixes/:id` deletes the parent fix atomically (`Fix.findOneAndDelete`) followed by `Comment.deleteMany({ fix })`, while `createComment` rechecks parent existence after save to keep comment deletion simple without requiring multi-document transactions.

---

## 6. Testing & quality summary

- **Automated backend tests (`npm test`):** `58` passed (`44` integration subtests covering auth, CRUD, text search, comments/upvotes, and dashboard stats + `8` production security/hardening tests + `6` suite blocks against MongoDB Atlas).
- **Automated frontend unit/component tests (`npm --prefix client test`):** `47` passed across `6` Vitest suites using `jsdom` and mocked API modules (not browser E2E).
- **Manual browser testing:** `21` local checks (`http://localhost:5173`) and `23` live production checks (`https://fixvault.vercel.app`) verified manually in Chrome across registration, login, dashboard charts, CRUD, text search, upvotes, comments, ownership enforcement, and mobile responsiveness.
- **Live endpoints, lint, build & audits:** Deployed health endpoints (`https://fixvault.vercel.app/api/health` and `https://fixvault-backend.onrender.com/api/health`) return `200`, unauthenticated protected proxy requests return `401`, ESLint reports `0` errors/warnings, `vite build` succeeds cleanly, and production dependency audits (`npm audit --omit=dev`, `server`, `client`) report `0` vulnerabilities (root full `npm audit` lists `2` moderate dev-only `minimatch` advisories via `nodemon`).

---

## 7. Development workflow

The three core Code0 engineering activities (backend foundation, JWT authentication, and Fix CRUD/authorization) are documented in detail in the [AI Development Experience — Code0](../README.md#15-ai-development-experience--code0) section of `README.md`. After Code0's usage quota was reached at the end of Fix CRUD, subsequent backend search, community interactions, dashboard aggregation, React UI, verification, and deployment configuration were completed with Antigravity assistance alongside manual browser testing and Git review.

---

## 8. Known limitations & future improvements

- **Current limitations:** `localStorage` JWT storage; 1-hour JWT lifetime without refresh tokens or server-side revocation; `bcrypt` 72-byte UTF-8 truncation vs 72-character check; Vercel same-origin `/api` rewrites only (no split-origin CORS setup); free-tier cold starts & usage limits (Render/Vercel/Atlas); shared development/deployed database; conservative `TRUST_PROXY_HOPS=0` & in-memory rate limiting (resets on restart and may group shared proxy IPs); client-side filtering/pagination over loaded fixes; token-based MongoDB `$text` matching; sequential (non-transactional) comment cleanup; non-snapshot `Promise.all` dashboard queries; mocked Vitest + manual Chrome verification rather than automated browser E2E.
- **Future improvements (not yet implemented):** `HttpOnly` cookie sessions with refresh rotation, server-side pagination/filters, Express origin-restricted CORS or same-origin deployment bundle, MongoDB transactions for deletion cascades, comment edit/delete, and Playwright CI browser tests.
