# FixVault — Live Demo & Assessment Walkthrough Guide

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

## 5. Technical architecture talking points (interview summary)

- **Why Vite `/api` proxy?** Keeps Express free of permissive wildcard CORS in local dev/preview while cleanly separating `client/` and `server/`.
- **Why Axios + `AuthContext` epoch refs?** Prevents an in-flight `401` from an older session from wiping out a newer login token, and preserves stored tokens during temporary network outages (with a retry option).
- **Why `$facet` + `Promise.all()` in `GET /api/stats`?** Computes six Fix aggregations in one database pass while counting Users and non-orphan Comments concurrently, trading multi-collection snapshot isolation for low latency.
- **Why non-transactional comment cleanup?** Simple sequential `Fix.findOneAndDelete` followed by `Comment.deleteMany` plus post-save `Fix.exists` recheck works without requiring a multi-document transaction setup, with `Comment.aggregate()` `$lookup` guarding dashboard counts if an edge crash ever leaves an orphan.

---

## 6. Verified testing & quality baseline

- **Backend integration & production hardening tests (`npm test`):** `58` passed, `0` failed, `0` skipped (`44` Phase 2–6 subtests + `8` Phase 9 hardening subtests + `6` suite blocks) against MongoDB Atlas.
- **Frontend unit/component tests (`npm --prefix client test`):** `47` passed, `0` failed, `0` skipped (`6` Vitest suites using `jsdom` and mocked APIs).
- **Live proxy API walkthroughs:** Baseline walkthrough exercised all `14` REST endpoints across Developer A and Developer B; isolated fresh-clone smoke test ran `14` HTTP requests across `13` unique endpoints (`GET /api/fixes` verified separately); live Render/Vercel proxy health (`200`) and unauthenticated `/api/auth/me` & `/api/fixes` (`401`) verified.
- **User-performed manual Chrome checks:** `21/21` local checks and `23/23` live production checks passed against `https://fixvault.vercel.app` (no Playwright or Puppeteer automated browser E2E suite).
- **Code quality & audits:** ESLint `0` errors / `0` warnings; `vite build` passed with `0` chunk-size warnings; `npm audit --omit=dev`, `server`, and `client` audits `0` vulnerabilities (root full audit retains `2` moderate dev-only `minimatch@10.2.6` advisories via `nodemon@3.1.14`).

---

## 7. AI-assisted development workflow

- **Phases 1–3 (Code0):** Built backend foundation and MongoDB connectivity (`643141d`), JWT authentication (`6d74d1b`), and Fix CRUD + authorization (`aa6bde4`) with Code0 until its quota expired prior to final Phase 3 Git submission (the developer manually verified, staged, committed `aa6bde4`, and pushed; `.code0/tasks/*.md` records remain untouched).
- **Phases 4–9 (Antigravity + manual QA):** Antigravity assisted with `$text` search, comments/upvotes, dashboard statistics, the React UI, isolated verification, production hardening, and Vercel/Render integration, paired with the developer's **21 local** and **23 live** manual Chrome checks.

---

## 8. Known limitations & future improvements

- **Current limitations:** `localStorage` JWT storage; 1-hour JWT lifetime without refresh tokens or server-side revocation; `bcrypt` 72-byte UTF-8 truncation vs 72-character check; Vercel same-origin `/api` rewrites only (no split-origin CORS setup); free-tier cold starts & usage limits (Render/Vercel/Atlas); shared development/deployed database; conservative `TRUST_PROXY_HOPS=0` & in-memory rate limiting (resets on restart and may group shared proxy IPs); client-side filtering/pagination over loaded fixes; token-based MongoDB `$text` matching; sequential (non-transactional) comment cleanup; non-snapshot `Promise.all` dashboard queries; mocked Vitest + manual Chrome verification rather than automated browser E2E.
- **Future improvements (not yet implemented):** `HttpOnly` cookie sessions with refresh rotation, server-side pagination/filters, Express origin-restricted CORS or same-origin deployment bundle, MongoDB transactions for deletion cascades, comment edit/delete, and Playwright CI browser tests.

---

## 9. Assessment compliance & submission checklist

| Item | Status | Verified Details |
| --- | --- | --- |
| Practical problem & MERN architecture | **Verified** | Documented in [README.md](../README.md) with architecture & ER diagrams |
| Backend test suite (`npm test`) | **Verified** | **58 reported passes** (`44` Phase 2–6 subtests + `8` Phase 9 hardening subtests + `6` suite blocks) |
| Frontend automated tests (`npm --prefix client test`) | **Verified** | **47 passed** across 6 Vitest suites using mocked APIs in `jsdom` |
| Local manual Chrome testing | **Verified** | **21/21 passed** against local Vite + Express + Atlas |
| Live manual Chrome testing (`https://fixvault.vercel.app`) | **Verified** | **23/23 passed** against Vercel + Render + Atlas |
| Public GitHub repository | **Verified** | Publicly accessible without auth at https://github.com/uwais12345/FixVault |
| Code0 development activities | **Verified** | **3 genuine activities documented** in [README.md](../README.md#15-ai-development-experience--code0) (local `.code0/tasks/` preserved) |
| Live deployment | **Completed** | https://fixvault.vercel.app & https://fixvault-backend.onrender.com/api/health (+ 5-min UptimeRobot monitor) |
| Screenshots & demo walkthrough | **Verified** | `8` Chrome PNG captures in `docs/screenshots/` + walkthrough in this guide |
| Assessment email submission | **Pending** | Manual email submission of public repo link due by **14 December 2026, 8:15 PM IST** |
