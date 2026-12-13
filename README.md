# FixVault

**Fix it once, never debug it twice.**

- **Live Application:** https://fixvault.vercel.app
- **Backend Health Endpoint:** https://fixvault-backend.onrender.com/api/health
- **Frontend Proxy Health:** https://fixvault.vercel.app/api/health

A full-stack MERN developer knowledge base for recording solved bug fixes, searching past error messages, upvoting helpful solutions, discussing fixes through comments, and monitoring team knowledge metrics.

---

## Table of contents

- [1. Overview](#1-overview)
- [2. Problem statement](#2-problem-statement)
- [3. Solution](#3-solution)
- [4. Core features](#4-core-features)
- [5. Application screenshots](#5-application-screenshots)
- [6. System architecture](#6-system-architecture)
- [7. Technology stack](#7-technology-stack)
- [8. Prerequisites](#8-prerequisites)
- [9. Quick-start installation (Windows PowerShell)](#9-quick-start-installation-windows-powershell)
- [10. Environment variables](#10-environment-variables)
- [11. Project directory structure](#11-project-directory-structure)
- [12. Database design](#12-database-design)
- [13. REST API documentation](#13-rest-api-documentation)
- [14. Testing and quality assurance](#14-testing-and-quality-assurance)
- [15. AI Development Experience — Code0](#15-ai-development-experience--code0)
- [16. Security considerations](#16-security-considerations)
- [17. Known limitations](#17-known-limitations)
- [18. Future enhancements](#18-future-enhancements)
- [19. Developer information](#19-developer-information)

---

## 1. Overview

FixVault is a collaborative developer knowledge base built with MongoDB, Express.js, React (Vite), and Node.js. Developers register authenticated accounts to publish structured bug-fix entries containing error text, root causes, verified fixes, environments, severity levels, and technology tags, then rediscover and discuss those solutions across teams.

---

## 2. Problem statement

Engineering teams, interns, and students repeatedly spend hours debugging identical issues—such as CORS configuration errors, database connection issues, or environment mismatches—because working fixes are buried in old chat messages, terminal histories, or closed pull requests without searchable context.

---

## 3. Solution

FixVault centralizes debugging knowledge into a structured, searchable repository:

- Every fix captures the exact **title**, **error message**, **root cause**, **solution**, **environment** (`dev`, `staging`, `prod`), **severity** (`low`, `medium`, `high`), and **tags**.
- MongoDB native full-text indexing enables fast relevance-ranked searches across error messages, titles, and tags.
- Developers validate solutions using atomic upvote toggles, share follow-up notes via chronological comments, and inspect live community statistics on a dashboard.

---

## 4. Core features

- **JWT authentication and route protection:** Registration (`POST /api/auth/register`), login (`POST /api/auth/login`), startup session restoration (`GET /api/auth/me`), safe internal redirect handling on protected/guest routes, and local logout.
- **Community dashboard (`/dashboard`):** Live overview stat cards (`totalFixes`, `totalUsers`, `totalUpvotes`, `totalComments`), Recharts visualizations (`SeverityChart`, `EnvironmentChart`, `TopTagsChart`), Trending Fixes, Recent Fixes, and a search shortcut.
- **Explore and full-text search (`/fixes`):** MongoDB `$text` search (`GET /api/fixes/search?q=...`) synchronized with `/fixes?q=...` URL state, plus client-side filtering (severity, environment, tags) and sorting.
- **Bug fix CRUD and ownership (`/fixes/new`, `/fixes/:id`, `/fixes/:id/edit`, `/my-fixes`):** Shared `FixForm` validation, safe plain-text rendering of error messages and solutions, clipboard copy controls, `ConfirmDialog` deletion confirmation, and strict author-only update/delete permissions enforced on the server.
- **Community interactions and profile (`/fixes/:id`, `/profile`):** Concurrency-safe upvote toggling (`UpvoteButton`), chronological comments (`CommentSection`), and a read-only developer profile showing verified account details and client-derived contribution counts.
- **Responsive dark UI:** Mobile navigation drawer with `Escape`/focus handling, accessible error/status feedback, and reduced-motion CSS support.

---

## 5. Application screenshots

The following eight Chrome screenshots from the live FixVault application are stored in [docs/screenshots/](docs/screenshots/):

### Authentication

#### Login (`docs/screenshots/login.png`)
![FixVault Login page](docs/screenshots/login.png)

#### Registration (`docs/screenshots/register.png`)
![FixVault Registration page](docs/screenshots/register.png)

### Dashboard and discovery

#### Community Dashboard (`docs/screenshots/dashboard.png`)
![FixVault Dashboard page](docs/screenshots/dashboard.png)

#### Explore Fixes (`docs/screenshots/explore-fixes.png`)
![FixVault Explore Fixes page](docs/screenshots/explore-fixes.png)

### Bug fix management and profile

#### Create Fix (`docs/screenshots/create-fix.png`)
![FixVault Create Fix page](docs/screenshots/create-fix.png)

#### My Fixes (`docs/screenshots/my-fixes.png`)
![FixVault My Fixes page](docs/screenshots/my-fixes.png)

#### Profile (`docs/screenshots/profile.png`)
![FixVault Profile page](docs/screenshots/profile.png)

### Responsive mobile layout

#### Mobile Viewport (`docs/screenshots/mobile-layout.png`)
![FixVault Mobile Layout](docs/screenshots/mobile-layout.png)

---

## 6. System architecture

```mermaid
flowchart LR
  Browser["Developer Browser"] --> ReactApp["React Frontend (Vite SPA)"]
  ReactApp --> RouterAuth["React Router + AuthContext"]
  RouterAuth --> AxiosClient["Axios API Client (/api requests)"]
  AxiosClient --> ViteProxy["Vite Dev / Preview Proxy"]
  ViteProxy --> ExpressApp["Express REST API (/api/*)"]
  ExpressApp --> PublicRoutes["Public Routes (/health, /register, /login)"]
  ExpressApp --> AuthMW["JWT authenticate Middleware (Protected Routes)"]
  PublicRoutes --> Validators["express-validator + Controllers"]
  AuthMW --> Validators
  Validators --> Models["Mongoose Models (User, Fix, Comment)"]
  Validators --> ErrorMW["Centralized errorHandler"]
  Models --> Atlas["MongoDB Atlas"]
```

### Request, proxy, and production deployment architecture

- **Production cloud topology (Vercel + Render + MongoDB Atlas + UptimeRobot):**
  - **Frontend (`client/` -> Vercel Hobby):** Hosted at `https://fixvault.vercel.app` (Root Directory: `client`, Build: `npm run build`, Output: `dist`). [client/vercel.json](client/vercel.json) defines same-origin `/api/(.*)` rewrites to `https://fixvault-backend.onrender.com/api/$1` ahead of the `/(.*)` -> `/index.html` React Router SPA fallback. Static assets remain served directly, `Authorization: Bearer` headers pass through unchanged, and duplicate `/api` prefixes are avoided while keeping `VITE_API_BASE_URL=/api`.
  - **Backend (Repository root -> Render Free):** Hosted at `https://fixvault-backend.onrender.com` (Root Directory: `.`, Build: `npm ci --omit=dev && npm --prefix server ci --omit=dev`, Start: `npm start` running `node server/server.js`, Health Check: `/api/health`).
  - **Database (MongoDB Atlas):** Connected via Mongoose on startup with additive index creation (`Promise.all([Fix.createIndexes(), Comment.createIndexes()])`).
  - **Monitoring (UptimeRobot):** Pings `https://fixvault-backend.onrender.com/api/health` at 5-minute intervals (`Up` status verified).
- **Local development proxy & Axios client:** In local `vite` and `vite preview`, [client/vite.config.js](client/vite.config.js) forwards `/api/*` to `VITE_PROXY_TARGET` (default `http://localhost:5000`). [client/src/api/apiClient.js](client/src/api/apiClient.js) defaults request timeout to `10000` ms in local dev and `75000` ms in production builds (configurable via `VITE_API_TIMEOUT_MS`), attaches `Authorization: Bearer <token>` on protected routes, and guards against stale `401` overwrites using `AbortController` and a session epoch ref in [client/src/context/AuthContext.jsx](client/src/context/AuthContext.jsx).
- **Backend API & security hardening:** [server/server.js](server/server.js) applies `helmet()`, disables `x-powered-by`, enforces `express.json({ limit: '100kb' })`, validates production `MONGODB_URI` & `JWT_SECRET` on startup via [server/config/production.js](server/config/production.js), mounts auth rate limiters on `/api/auth/register` and `/api/auth/login`, checks JWTs in [server/middleware/authenticate.js](server/middleware/authenticate.js), and handles `400`/`413`/`500` errors cleanly in [server/middleware/errorHandler.js](server/middleware/errorHandler.js).

---

## 7. Technology stack

FixVault separates root/backend Express runtime dependencies (`package.json`), server auth/validation dependencies (`server/package.json`), and Vite React frontend dependencies (`client/package.json`).

### Backend & root dependencies

| Package | Where declared | `package.json` range | `package-lock.json` resolved | Role |
| --- | --- | --- | --- | --- |
| `express` | Root `package.json` | `^5.3.0` | `5.3.0` | HTTP server & REST routing |
| `mongoose` | Root `package.json` | `^9.13.4` | `9.13.4` | MongoDB ODM, schemas, indexes & aggregations |
| `dotenv` | Root `package.json` | `^18.0.10` | `18.0.10` | Loads `server/.env` variables |
| `nodemon` (dev) | Root `package.json` | `^3.1.14` | `3.1.14` | Development auto-reload (`npm run dev`) |
| `bcrypt` | `server/package.json` | `^6.0.0` | `6.0.0` | Password hashing & comparison |
| `jsonwebtoken` | `server/package.json` | `^9.0.3` | `9.0.3` | Signing & verifying 1-hour JWTs |
| `express-validator` | `server/package.json` | `^7.3.2` | `7.3.2` | Request body, param, and query validation |
| `helmet` | `server/package.json` | `^9.0.0` | `9.0.0` | HTTP security headers (`x-content-type-options`, etc.) |
| `express-rate-limit` | `server/package.json` | `^8.7.6` | `8.7.6` | In-memory rate limiting for login & registration |

### Frontend dependencies (`client/package.json`)

| Package | `package.json` range | `package-lock.json` resolved | Role |
| --- | --- | --- | --- |
| `react` / `react-dom` | `^18.3.1` | `18.3.1` | UI component library & DOM renderer |
| `react-router-dom` | `^7.18.7` | `7.18.7` | Client-side routing & protected/guest guards |
| `axios` | `^1.7.9` | `1.22.0` | Centralized HTTP client & interceptors |
| `recharts` | `^2.15.4` | `2.15.4` | Responsive SVG charts on `/dashboard` |
| `lucide-react` | `^0.474.0` | `0.474.0` | UI icon set |
| `vite` (dev) | `^6.0.11` | `6.4.6` | Dev server, `/api` proxy, and bundler |
| `@vitejs/plugin-react` (dev) | `^4.3.4` | `4.7.0` | Vite React JSX transform |
| `vitest` (dev) | `^5.1.2` | `5.1.2` | Frontend unit/component test runner |
| `@testing-library/react` (dev) | `^16.3.3` | `16.3.3` | Component rendering & query helpers |
| `@testing-library/user-event` (dev) | `^14.6.15` | `14.6.15` | Simulated user interaction events |
| `@testing-library/jest-dom` (dev) | `^6.9.1` | `6.9.1` | DOM assertion matchers |
| `@testing-library/dom` (dev) | `^10.4.2` | `10.4.2` | DOM testing peer dependency |
| `jsdom` (dev) | `^26.1.0` | `26.1.0` | Browser-like DOM test environment |
| `eslint` / `@eslint/js` (dev) | `^9.19.0` | `9.39.5` | JavaScript & JSX linting |
| `eslint-plugin-react-hooks` (dev) | `^5.1.0` | `5.2.0` | React hooks lint rules |
| `eslint-plugin-react-refresh` (dev) | `^0.4.18` | `0.4.26` | Fast-refresh component export rules |
| `globals` (dev) | `^15.14.0` | `15.15.0` | Browser/Node ESLint global definitions |

---

## 8. Prerequisites

- **Node.js:** `>=22.12.0` recommended (`vitest@5.1.2` declares `^22.12.0 || ^24.0.0 || >=26.0.0`, `mongoose@9.13.4` declares `>=20.19.0`, `react-router-dom@7.18.7` declares `>=20.0.0`, `vite@6.4.6` declares `^18.0.0 || ^20.0.0 || >=22.0.0`). Tested locally on Windows with Node `v26.13.1` and npm `11.20.0`.
- **npm:** Bundled with Node.js (tested with npm `11.20.0`).
- **MongoDB Atlas:** An Atlas cluster (or compatible MongoDB URI) with a read/write database user and your machine's IP allowlisted under Atlas **Network Access**.
- **Git:** For cloning and reviewing branch history.

---

## 9. Quick-start installation (Windows PowerShell)

### 1. Clone the repository

```powershell
git clone https://github.com/uwais12345/FixVault.git
cd FixVault
```

### 2. Install dependencies for all three package directories

Because committed lockfiles exist at the repository root, `server/`, and `client/`, prefer reproducible `npm ci` installs (or use `npm install` if needed):

```powershell
npm ci
npm --prefix server ci
npm --prefix client ci
```

*(Verified in an isolated fresh clone of `main` on Windows with Node `v26.13.1` and npm `11.20.0`: all three `npm ci` installs exited `0`.)*

### 3. Configure environment files

Copy the backend template and populate your own Atlas URI and a strong random JWT secret:

```powershell
Copy-Item server\.env.example server\.env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Edit `server/.env` and set:
- `MONGODB_URI` to your MongoDB Atlas connection string
- `JWT_SECRET` to the generated random string

Optional frontend configuration (only needed if you change the backend port or API base URL):

```powershell
Copy-Item client\.env.example client\.env
```

### 4. Start backend and frontend in two PowerShell terminals

**Terminal 1 — Express backend (`http://localhost:5000`):**

```powershell
npm run dev
```

Verify backend health and Atlas connection:

```powershell
Invoke-RestMethod -Uri "http://localhost:5000/api/health"
```

Expected response: `success: True`, `data.status: "ok"`, `data.database: "connected"`.

**Terminal 2 — Vite React frontend (`http://localhost:5173`):**

```powershell
npm --prefix client run dev
```

Open **`http://localhost:5173`** in your browser. Vite proxies `/api/*` requests to `http://localhost:5000`.

### 5. Run tests, linting, and production build

From the repository root (`FixVault/`):

```powershell
# Backend integration tests (connects to MongoDB Atlas configured in server/.env)
npm test

# Frontend checks (Vitest with mocked APIs, ESLint, production bundle)
npm --prefix client run lint
npm --prefix client test
npm --prefix client run build
```

---

## 10. Environment variables

### Backend (`server/.env` / Render environment variables)

| Variable | Template value (`server/.env.example`) | Purpose |
| --- | --- | --- |
| `PORT` | `5000` | Express server port (injected dynamically by Render) |
| `MONGODB_URI` | `mongodb+srv://<username>:<password>@<cluster-url>/fixvault?retryWrites=true&w=majority` | MongoDB Atlas connection URI (never commit real values) |
| `JWT_SECRET` | `replace_with_a_long_random_secret` | 32+ char secret key used by `jsonwebtoken` to sign/verify tokens (never commit) |
| `NODE_ENV` | `production` (optional locally) | Enables startup secret/URI validation and concise production error logging |
| `TRUST_PROXY_HOPS` | `0` (disabled by default) | Conservative default; keep `0` unless verified proxy forwarding requires finite hops (`1–5`) |

### Frontend (`client/.env` / Vercel environment variables)

| Variable | Default (`client/.env.example`) | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api` | Axios base URL matching local Vite proxy and Vercel `/api/(.*)` rewrite |
| `VITE_PROXY_TARGET` | `http://localhost:5000` | Target backend URL used by local Vite dev & preview `/api` proxy |
| `VITE_API_TIMEOUT_MS` | Empty (`10000` dev / `75000` prod) | Optional Axios timeout override (`1000–180000` ms) to accommodate Render cold starts |

> **Warning:** Never store `MONGODB_URI`, `JWT_SECRET`, or private API secrets in any `VITE_*` variable—Vite embeds `VITE_*` values into client browser JavaScript bundles.

---

## 11. Project directory structure

```text
FixVault/
├── .gitignore                        # Excludes node_modules/, .env, .env.*, dist/, coverage/, preserving !.env.example
├── package.json                      # Root scripts (start, dev, test), engines & Express/Mongoose/dotenv dependencies
├── package-lock.json
├── README.md
├── docs/
│   ├── demo-guide.md                 # Structured 3-5 minute demo script & interview walkthrough
│   └── screenshots/                  # 8 captured application screenshots
├── server/
│   ├── .env.example                  # Backend environment template
│   ├── package.json                  # Server dependencies (bcrypt, express-rate-limit, express-validator, helmet, jsonwebtoken)
│   ├── package-lock.json
│   ├── server.js                     # Express app, Helmet, 100kb limit, /api/health, route mounts, index initialization
│   ├── config/
│   │   ├── db.js                     # Mongoose connection helper
│   │   └── production.js             # Production env validation, trust proxy parser & auth rate-limiter factory
│   ├── controllers/
│   │   ├── authController.js         # register, login, getMe
│   │   ├── fixController.js          # CRUD, searchFixes, atomic toggleUpvote
│   │   ├── commentController.js      # createComment, getComments
│   │   └── statsController.js        # getStats (Promise.all + $facet/$lookup aggregations)
│   ├── middleware/
│   │   ├── authenticate.js           # Bearer JWT verification
│   │   └── errorHandler.js           # Centralized JSON error responses (400/413/500)
│   ├── models/
│   │   ├── User.js
│   │   ├── Fix.js
│   │   └── Comment.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── fixRoutes.js
│   │   └── statsRoutes.js
│   └── tests/                        # Node --test integration & production hardening suites
└── client/
    ├── .env.example                  # Public VITE_ defaults
    ├── vercel.json                   # Same-origin /api/(.*) rewrite to Render + React Router SPA fallback
    ├── eslint.config.js
    ├── index.html
    ├── package.json                  # Frontend scripts (dev, build, lint, test, preview) & UI dependencies
    ├── package-lock.json
    ├── vite.config.js                # React plugin & /api proxy configuration
    ├── public/favicon.svg
    └── src/
        ├── App.jsx / main.jsx
        ├── api/                      # apiClient.js, authApi.js, fixesApi.js, statsApi.js
        ├── components/               # common/, dashboard/, fixes/, layout/
        ├── context/                  # AuthContext.jsx, authContextInstance.js
        ├── hooks/                    # useAuth.js
        ├── pages/                    # Login, Register, Dashboard, ExploreFixes, CreateFix, FixDetails, EditFix, MyFixes, Profile, NotFound
        ├── routes/                   # ProtectedRoute.jsx, GuestRoute.jsx
        ├── styles/                   # globals.css, layout.css, components.css
        ├── test/                     # setupTests.js + 6 Vitest suites
        └── utils/                    # authHelpers.js, fixHelpers.js, formatDate.js, validation.js
```

---

## 12. Database design

```mermaid
erDiagram
  USER ||--o{ FIX : "authors (author)"
  USER }o--o{ FIX : "upvotes (upvotes[])"
  USER ||--o{ COMMENT : "writes (user)"
  FIX ||--o{ COMMENT : "receives (fix)"

  USER {
    ObjectId _id PK
    String name "required, trimmed"
    String email "required, unique, lowercase, trimmed"
    String passwordHash "required, select: false"
    Date createdAt "default: Date.now"
  }

  FIX {
    ObjectId _id PK
    String title "required, trimmed, max 160"
    String errorMessage "required, trimmed"
    String rootCause "required, trimmed"
    String solution "required, trimmed"
    String[] tags "trimmed non-empty strings"
    String environment "enum: dev | staging | prod"
    String severity "enum: low | medium | high"
    ObjectId author FK "ref: User, required"
    ObjectId[] upvotes "ref: User[]"
    Date createdAt "default: Date.now"
  }

  COMMENT {
    ObjectId _id PK
    ObjectId fix FK "ref: Fix, required"
    ObjectId user FK "ref: User, required"
    String text "required, trimmed, 1..1000 chars"
    Date createdAt "default: Date.now"
  }
```

### Indexes and MongoDB operations

- **`User`:** Unique index on normalized `email`; `passwordHash` uses `select: false` so ordinary queries never project password hashes.
- **`Fix`:**
  - `fix_text_search_idx`: Compound text index `{ errorMessage: 'text', title: 'text', tags: 'text' }` queried via `$text` + `$search`, projected with `{ $meta: 'textScore' }`, and sorted deterministically by `{ score: { $meta: 'textScore' }, createdAt: -1, _id: -1 }`.
  - `fix_recent_idx`: Compound sort index `{ createdAt: -1, _id: -1 }` used additively without dropping existing indexes (`_id_`, `fix_text_search_idx`). Verified via `.explain('executionStats')` on standalone sorted queries (`IXSCAN`). Note that sorting inside a `$facet` sub-pipeline generally cannot use a collection index directly.
  - **Atomic upvotes (`POST /api/fixes/:id/upvote`):** Single `Fix.findOneAndUpdate` aggregation pipeline (`{ returnDocument: 'after', updatePipeline: true }` for Mongoose 9) using `$setUnion` to add the authenticated `ObjectId` or `$filter` to remove it cleanly under concurrent requests.
- **`Comment`:**
  - `comment_fix_chronological_idx`: Compound index `{ fix: 1, createdAt: 1, _id: 1 }` for deterministic oldest-first retrieval per fix.
  - **Comment lifecycle cleanup:** `DELETE /api/fixes/:id` deletes the parent fix atomically (`Fix.findOneAndDelete({ _id, author })`) and then runs `Comment.deleteMany({ fix: deletedFix._id })`; `createComment` rechecks `Fix.exists` after save and deletes only the newly created comment if the parent was concurrently removed.
- **Dashboard aggregations (`GET /api/stats`):** [server/controllers/statsController.js](server/controllers/statsController.js) executes `Promise.all` across `User.countDocuments()`, `Comment.aggregate()` (`$lookup` on `fixes` projecting only `_id` + `$limit: 1` to exclude orphan comments), and `Fix.aggregate([{ $facet: ... }])` (`overview`, `bySeverity`, `byEnvironment`, deduplicated `topTags`, `topFixes`, `recentFixes`).

---

## 13. REST API documentation

All endpoints return consistent JSON (`{ success: true, data: ... }` or `{ success: false, message: ... }`). Protected routes require `Authorization: Bearer <JWT>`.

| Method | Path | Purpose | Auth | Key status codes |
| --- | --- | --- | --- | --- |
| `GET` | `/api/health` | Check Express & MongoDB connection health | Public | `200`, `503` |
| `POST` | `/api/auth/register` | Register user (`name` 1–100, `email`, `password` 8–72 chars); returns safe `user` (no JWT) | Public | `201`, `400` |
| `POST` | `/api/auth/login` | Authenticate credentials; returns 1h JWT `token` + safe `user` | Public | `200`, `400`, `401` |
| `GET` | `/api/auth/me` | Return authenticated developer profile (`id`, `name`, `email`, `createdAt`) | Bearer JWT | `200`, `401`, `404` |
| `GET` | `/api/fixes` | List all fixes newest-first with populated safe `author` (`name`, `email`) | Bearer JWT | `200`, `401` |
| `GET` | `/api/fixes/search?q=` | MongoDB `$text` search across `errorMessage`, `title`, `tags` (`q` 1–200 chars, registered before `/:id`) | Bearer JWT | `200`, `400`, `401` |
| `POST` | `/api/fixes` | Create fix (`author` derived from JWT) | Bearer JWT | `201`, `400`, `401` |
| `GET` | `/api/fixes/:id` | Get single fix by valid MongoDB ObjectId | Bearer JWT | `200`, `400`, `401`, `404` |
| `PUT` | `/api/fixes/:id` | Update editable fix fields only (rejects `author`, `upvotes`, `createdAt`) | Bearer (Owner) | `200`, `400`, `401`, `403`, `404` |
| `DELETE` | `/api/fixes/:id` | Delete fix and associated comments | Bearer (Owner) | `200`, `400`, `401`, `403`, `404` |
| `POST` | `/api/fixes/:id/upvote` | Atomic toggle upvote; returns `{ fixId, upvoteCount, hasUpvoted }` | Bearer JWT | `200`, `400`, `401`, `404` |
| `GET` | `/api/fixes/:id/comments` | List fix comments oldest-first (populates `user` `_id` + `name` only) | Bearer JWT | `200`, `400`, `401`, `404` |
| `POST` | `/api/fixes/:id/comments` | Create comment (`text` 1–1000 trimmed chars, author derived from JWT) | Bearer JWT | `201`, `400`, `401`, `404` |
| `GET` | `/api/stats` | Global community statistics (`overview`, severity/env counts, top 5 tags/fixes/recent) | Bearer JWT | `200`, `401` |

### Key request/response contracts

- **Register (`POST /api/auth/register`):** Request `{ name, email, password }` -> `201` `{ success: true, data: { user: { id, name, email, createdAt } } }` (no token is issued at registration).
- **Login (`POST /api/auth/login`):** Request `{ email, password }` -> `200` `{ success: true, data: { token, user: { id, name, email, createdAt } } }`.
- **Create / Edit Fix:** Editable fields are `title`, `errorMessage`, `rootCause`, `solution`, `environment` (`dev` | `staging` | `prod`), `severity` (`low` | `medium` | `high`), and `tags` (`string[]`). Requests trying to supply `author`, `upvotes`, or `createdAt` on `PUT` are rejected with HTTP `400`.
- **Search (`GET /api/fixes/search?q=cors%20policy`):** Registered before `/:id` in [server/routes/fixRoutes.js](server/routes/fixRoutes.js) so `"search"` is not parsed as an ObjectId. Returns `200` with `{ success: true, data: { fixes: [...] } }` (or `[]` when unmatched).

---

## 14. Testing and quality assurance

Each verification layer below is reported distinctly by scope:

### Production release verification (`feature/production-deployment` -> `main`)

- **Backend tests (`npm test`):** **58 passed, 0 failed, 0 skipped** (44 Phase 2–6 integration subtests + 8 Phase 9 security/hardening tests in [server/tests/production.test.js](server/tests/production.test.js) covering `validateProductionConfig`, `resolveTrustProxy`, Helmet headers, `400` malformed JSON, `413` >100kb payloads, and `429` auth rate limiting + 6 suite blocks).
- **Frontend unit/component tests (`npm --prefix client test`, mocked APIs in `jsdom`):** **47 passed, 0 failed, 0 skipped** across 6 Vitest suites (including `VITE_API_TIMEOUT_MS` resolution and cold-start error normalization in [client/src/test/apiClient.test.js](client/src/test/apiClient.test.js)).
- **Lint & production build (`client/`):** ESLint **0 errors, 0 warnings**; `vite build` **Passed** (`2115` modules transformed, **0 chunk-size warnings**).
- **Dependency audits:** `npm audit --omit=dev` (production dependencies), `npm --prefix server audit`, and `npm --prefix client audit` all returned **0 vulnerabilities** (`exit 0`). Full root `npm audit` retains the **2 moderate dev-only advisories** (`GHSA-g3hv-75wg-m249`, `GHSA-c859-jr93-m5j4`) in `minimatch@10.2.6` via `nodemon@3.1.14` (excluded in Render's `--omit=dev` install).
- **Live endpoints & manual browser testing (`23/23` checks reported passed by the project owner):** Verified manually against `https://fixvault.vercel.app` and `https://fixvault-backend.onrender.com` (distinct from automated browser E2E testing). Both `https://fixvault-backend.onrender.com/api/health` and `https://fixvault.vercel.app/api/health` return `200` (`database: "connected"`), unauthenticated `GET /api/auth/me` and `GET /api/fixes` via the Vercel proxy return `401`, and UptimeRobot 5-minute monitoring reports `Up`.

### Baseline verification (earlier `main` snapshot at `7634ff8`)

1. **Mocked frontend unit/component tests (`npm --prefix client test`, Vitest + jsdom):**
   - **46 passed, 0 failed, 0 skipped** across 6 suites (`apiClient.test.js`: 4, `auth.test.jsx`: 12, `dashboard.test.jsx`: 5, `exploreFixes.test.jsx`: 7, `fixManagement.test.jsx`: 11, `communityInteractions.test.jsx`: 7). These tests use mocked API modules and `jsdom`, not a real browser.
2. **Backend integration tests (`npm test`, Node built-in `node --test server/tests/*.test.js`):**
   - **49 passed, 0 failed, 0 skipped** (`44` integration subtests across `auth.test.js`, `fixes.test.js`, `interactions.test.js`, `search.test.js`, and `stats.test.js` + `5` suite blocks) run against live MongoDB Atlas. Note that `stats.test.js` isolates into a temporary `fixvault_stats_test_<uuid>` database and cleans up afterward.
3. **Live API verification through Vite proxy:**
   - Verified all **14 endpoints** end-to-end (Developer A registration/login/CRUD/search/stats/delete and Developer B search/upvote-toggle/comment/403-ownership-block) through a live Vite `/api` proxy connected to Express and MongoDB Atlas, with temporary test records cleaned up afterward.
4. **User-performed manual Chrome browser verification (`21/21` passed):**
   - Executed manually in Chrome by the developer against the running Vite dev server and Express + Atlas backend (not Playwright or Puppeteer automated E2E tests): verified Registration, Login, Dashboard data, Recharts chart rendering, Create Fix, Search, Severity & Environment filters, Fix Details, Clipboard copy, Edit Fix, My Fixes, Upvote & remove upvote, Comment submission, refresh persistence, Profile statistics, Delete confirmation, deleted fix removal, Logout, Protected route enforcement, Mobile layout, and zero unexpected browser console errors.
5. **Linting, build, and frontend audit:**
   - ESLint (`npm --prefix client run lint`): **0 errors, 0 warnings**; `vite build`: **Passed** (`2115` modules, **0 chunk-size warnings**); `npm --prefix client audit`: **0 vulnerabilities**.

### Fresh-clone isolated installation verification (Node `v26.13.1`, npm `11.20.0`)

Verified on an isolated clone of `main` (`7634ff8`) outside the main repository, connected to an isolated temporary Atlas database (`fixvault_clean_verify_<id>`):

- **Clean `npm ci` installation:** Root (`110` packages), `server/` (`21` packages), and `client/` (`293` packages) all exited `0` (npm printed non-blocking deprecation notices for `whatwg-encoding@3.1.1`, `recharts@2.15.4`, and `eslint@9.39.5`, plus an `install-scripts` allowScripts notice for `esbuild@0.25.12`).
- **Startup & health checks:** Isolated backend (port `5059`) and Vite proxy (port `5176`) started cleanly with MongoDB connected (`200` on direct `/api/health`, `200` on proxy `/api/health`, `200` on frontend `/`).
- **Regression, lint, and build on clean clone:** ESLint **0 errors, 0 warnings**; Vitest **46 passed, 0 failed, 0 skipped**; `vite build` **Passed** (`0` chunk-size warnings); backend `npm test` **49 passed, 0 failed, 0 skipped**.
- **Dependency audits across all 3 packages:** `npm audit --omit=dev` (production dependencies), `server`, and `client` all returned **0 vulnerabilities** (`exit 0`). Full root `npm audit` reports **2 moderate severity advisories** (`GHSA-g3hv-75wg-m249`, `GHSA-c859-jr93-m5j4`) in transitive dev-only `minimatch@10.2.6` via `nodemon@3.1.14` (not shipped or executed in production).
- **14-request API smoke test through isolated Vite proxy (13 unique endpoints; not automated browser E2E):** Exercised `GET /api/health` (`200`), `POST /api/auth/register` (`201`), `POST /api/auth/login` (`200`), `GET /api/auth/me` (`200`), `POST /api/fixes` (`201`), `GET /api/fixes/:id` (`200`), `GET /api/fixes/search?q=...` (`200`), `PUT /api/fixes/:id` (`200`), `POST /api/fixes/:id/upvote` (`200`), `POST /api/fixes/:id/comments` (`201`), `GET /api/fixes/:id/comments` (`200`), `GET /api/stats` (`200`), `DELETE /api/fixes/:id` (`200`), and follow-up `GET /api/fixes/:id` (`404`), followed by cleanup of the temporary database collections, processes, and clone directory. *(Note: `GET /api/fixes` was not called in this 14-request isolated smoke script, and was verified separately in the baseline Developer A/B/A proxy walkthrough, backend `fixes.test.js`, and manual Chrome verification.)*

---

## 15. AI Development Experience — Code0

FixVault was built phase-by-phase on dedicated feature branches (`code0/c-users-mohamed-uwais-code0-plans-fixvault-phase-1-step-1`, `feature/fix-crud`, `feature/fix-search`, `feature/comments-upvotes`, `feature/dashboard-stats`, `feature/react-frontend`, `docs/final-submission`, `docs/code0-experience`) and integrated into `main` via PRs #1–#3 and fast-forward documentation merges without rewriting history. **Code0** (VS Code extension) was used for Phases **1–3** until its usage allowance was exhausted; Phases **4–8** were subsequently assisted by **Antigravity**. Raw local `.code0/tasks/` plan notes are preserved outside committed Git history.

### Code0 Activity 1 — Backend foundation and MongoDB integration (Phase 1)

- **Development objective:** Establish the Express server skeleton, environment template, MongoDB Atlas connection helper, and health check endpoint (`GET /api/health`).
- **How Code0 assisted:** Generated the structured Phase 1 plan (`6b1d3a5ad7eb80308e11f9da`), created `server/server.js`, `server/config/db.js`, and `server/.env.example`, and prepared the baseline backend configuration.
- **What the developer independently verified:** Reviewed and approved the Phase 1 Code0 plan, configured private MongoDB Atlas credentials locally in untracked `server/.env`, stopped a stale Node.js process on port `5000`, and merged PR #1 (`ec4f788`) on GitHub.
- **Actual verification evidence:** Confirmed `GET /api/health` returned HTTP `200` (`status: "ok", database: "connected"`) against MongoDB Atlas prior to Phase 2.
- **Final outcome:** Working Express + MongoDB Atlas baseline preserved across all subsequent phases.
- **Relevant Git commit:** `643141d` (`feat: establish Express backend and MongoDB configuration`, merged via PR #1 `ec4f788`)

### Code0 Activity 2 — JWT authentication and protected routes (Phase 2)

- **Development objective:** Implement user registration, credential login, `bcrypt` password hashing, signed 1-hour JWT issuance, bearer middleware, centralized error handling, and `GET /api/auth/me`.
- **How Code0 assisted:** Created the Phase 2 implementation plan (`6b1dad1aa25f3964b64a1b43`), installed `bcrypt`, `jsonwebtoken`, and `express-validator` in `server/`, implemented `User.js`, `authController.js`, `authRoutes.js`, `authenticate.js`, and `errorHandler.js`, and wrote `server/tests/auth.test.js`.
- **What the developer independently verified:** Reviewed and approved the Phase 2 Code0 plan and configured a local private `JWT_SECRET` in untracked `server/.env`. Implemented security controls include `bcrypt` hashing, `select: false` on `passwordHash`, `express-validator` input validation, signed 1-hour bearer JWT verification, and centralized error handling without returning `passwordHash` in API responses (noting remaining security boundaries and tradeoffs documented in Sections 16–17).
- **Actual verification evidence:** `11` passing `node --test` checks reported after Phase 2 (`server/tests/auth.test.js` 10 subtests + 1 suite block, executed by the AI coding agent against MongoDB Atlas).
- **Final outcome:** Stateless 1-hour bearer JWT authentication and `/api/auth/me` verification integrated cleanly into `main` via PR #2 (`949cec7`).
- **Relevant Git commit:** `6d74d1b` (`feat: implement secure JWT authentication`, merged via PR #2 `949cec7`)

### Code0 Activity 3 — Bug fix CRUD, validation and authorization (Phase 3)

- **Development objective:** Implement creating, reading, updating, and deleting bug fixes with schema/request validation and server-side author-only ownership enforcement.
- **How Code0 assisted:** Drafted the Phase 3 implementation plan (`6b1db8f8cefa7ecc4366fe29`), created `Fix.js`, `fixController.js`, `fixRoutes.js`, and `server/tests/fixes.test.js`, and wrote Phase 3 API documentation before its usage allowance ran out prior to Git submission.
- **What the developer independently verified:** Reviewed and approved the Phase 3 plan; after Code0 quota exhaustion, the developer manually handled final Git staging, commit creation (`aa6bde4`, authored solely by `uwais12345` without a Copilot co-author trailer, while `[ ] Verifying and committing Fix CRUD` remains preserved unchecked in `.code0/tasks/6b1db8f8cefa7ecc4366fe29.md`), and pushing `feature/fix-crud` to GitHub.
- **Actual verification evidence:** `21` total passing `node --test` checks reported across Phases 2–3 (`server/tests/auth.test.js` + `server/tests/fixes.test.js`, executed by the AI agent against MongoDB Atlas), confirming `400` protected-field rejections and `403` non-author update/delete rejections.
- **Final outcome:** Validated, author-scoped Fix CRUD API integrated cleanly via PR #2 (`949cec7`).
- **Relevant Git commit:** `aa6bde4` (`feat: implement fix CRUD with validation and authorization`, merged via PR #2 `949cec7`)

### Subsequent Antigravity assistance and manual verification (Phases 4–8)

- **Phases 4–7 (Antigravity):** Implemented MongoDB `$text` search (`31bafd5`), comments and atomic upvotes (`8807b75`), dashboard aggregations (`efb9442`), and the Vite + React frontend (`12bf22e`), merged into `main` via PR #2 (`949cec7`) and PR #3 (`7634ff8`). Automated checks executed by Antigravity cover `46` mocked Vitest unit/component tests in `jsdom` and `49` backend `node --test` passes against MongoDB Atlas; separately, the developer independently executed **21 manual Chrome workflow checks** and captured the 8 approved screenshots in `docs/screenshots/`.
- **Phases 8–9 (Antigravity):** Clean-clone `npm ci` verification, 3-package dependency audits (`0` production vulnerabilities via `npm audit --omit=dev`; `2` moderate dev-only `minimatch` advisories via root `nodemon`), `14` HTTP requests covering `13` unique endpoints in the isolated fresh-clone smoke test (`GET /api/fixes` verified separately), documentation (`8c7b9f5`, `c14d23a`), and Phase 9 production hardening + Vercel/Render integration (`e8f2530`, `aefe9c4`).

---

## 16. Security considerations

- **Password storage:** `bcrypt` hashes passwords before saving; `User.passwordHash` uses `select: false` so it is excluded from queries.
- **JWT validation & expiry:** Signed HMAC tokens expire after 1 hour (`expiresIn: '1h'`). Invalid, missing, or expired tokens return HTTP `401`.
- **Ownership enforcement:** `PUT /api/fixes/:id` and `DELETE /api/fixes/:id` verify `fix.author === req.auth.userId` on the server (returning `403` for other users), independent of hidden UI controls.
- **Input & mass-assignment guards:** `express-validator` checks field types prior to trimming; `createFix`, `createComment`, and `toggleUpvote` derive identity exclusively from `req.auth.userId`; `updateFix` rejects unknown or protected fields (`author`, `upvotes`, `createdAt`).
- **Frontend XSS & open-redirect protection:** User-submitted titles, errors, solutions, and comments render strictly as text in JSX (no `dangerouslySetInnerHTML`), and `GuestRoute`/`Login` reject external, protocol-relative, and backslash redirect URLs.
- **Secret hygiene:** `.gitignore` excludes `.env`, `.env.*`, `node_modules/`, and `dist/` while preserving `.env.example` templates.

---

## 17. Known limitations

1. **`localStorage` JWT storage:** Storing `fixvault_token` in `localStorage` exposes tokens if an XSS vulnerability were introduced (`HttpOnly` cookies would improve defense-in-depth).
2. **One-hour JWT lifetime without revocation or refresh tokens:** Tokens expire after 1 hour; local logout clears client storage without invalidating an issued JWT on the server.
3. **`bcrypt` 72-byte UTF-8 handling:** Backend validation checks `8–72` characters while `bcrypt` silently truncates inputs exceeding 72 UTF-8 bytes.
4. **Vercel `/api` rewrites vs local Vite proxy:** Production uses Vercel same-origin `/api/(.*)` rewrites in [client/vercel.json](client/vercel.json), while local development/preview uses [client/vite.config.js](client/vite.config.js). Direct cross-origin browser access to Render without Vercel rewrites is not enabled (no Express `cors` middleware).
5. **Free hosting limits & cold starts:** Hosted on Vercel Hobby, Render Free, and MongoDB Atlas free tier subject to monthly usage quotas. Render Free sleeps after inactivity (causing 30–60s cold starts if idle, partially mitigated by 5-minute UptimeRobot `/api/health` pings and a `75000` ms production Axios timeout).
6. **Shared development & deployed database:** The live Render deployment currently reuses the existing MongoDB Atlas cluster database rather than an isolated `fixvault_prod` database.
7. **Trust proxy & in-memory rate limiting:** `TRUST_PROXY_HOPS` defaults to disabled (`0`) until Render/Vercel header forwarding is verified; in-memory `express-rate-limit` counters reset on process restart, are single-instance only, and may group requests behind shared proxy IP addresses when `trust proxy` is disabled.
8. **Client-side filtering and pagination:** `GET /api/fixes` returns all documents; `ExploreFixes` filters/sorts, `MyFixes`, and `Profile` contribution totals operate client-side.
9. **Token-based MongoDB text search:** `$text` performs stemmed word matching and ignores English stop words, rather than matching arbitrary substrings or semantic similarity.
10. **Non-transactional comment cleanup:** `DELETE /api/fixes/:id` deletes parent fix and child comments sequentially without a multi-document ACID transaction.
11. **Non-snapshot dashboard statistics:** `GET /api/stats` runs three concurrent `Promise.all` queries rather than one point-in-time snapshot transaction.
12. **No automated browser E2E test suite:** Frontend tests run in `jsdom` with mocked APIs; live verification relies on the 21 local and 23 deployed manual Chrome checks rather than Playwright or Puppeteer.

---

## 18. Future enhancements

*(Planned next improvements—none of these are implemented in the current codebase.)*

- Migrate JWT storage to `HttpOnly`, `Secure`, `SameSite` cookies with refresh-token rotation and server-side revocation.
- Add server-side pagination, filtering, and sorting parameters to `GET /api/fixes`.
- Add Express origin-restricted `cors` configuration (or unified same-origin static serving) for split production hosting.
- Support comment editing/deletion and MongoDB multi-document transactions for fix deletion cascades.
- Add automated end-to-end Playwright browser tests in CI.

---

## 19. Developer information

- **Developer:** Mohamed Uwais (`uwais12345`)
- **Project context:** Final-year engineering student project for the **Frigga Cloud Software Developer Intern** assessment.
- **Repository:** https://github.com/uwais12345/FixVault
- **Demo walkthrough script:** See [docs/demo-guide.md](docs/demo-guide.md).
