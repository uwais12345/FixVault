# FixVault

FixVault is a team knowledge base for recording solved developer errors and sharing their root causes and fixes.

## Phase 2 authentication

The backend supports registration, login, and a protected current-user endpoint.

### New backend files

- `server/models/User.js` defines each user and keeps `passwordHash` out of ordinary database queries.
- `server/controllers/authController.js` contains registration and login logic and returns only safe user fields.
- `server/routes/authRoutes.js` validates input and connects the `/api/auth` endpoints to their controllers.
- `server/middleware/authenticate.js` verifies bearer JWTs before protected routes run.
- `server/middleware/errorHandler.js` converts expected database errors into safe JSON and hides unexpected internal details.
- `server/tests/auth.test.js` runs end-to-end authentication and health checks against MongoDB.

### Authentication dependencies

- `bcrypt` hashes passwords before they are stored and checks a login password against the saved hash.
- `jsonwebtoken` signs login tokens and verifies their signature and expiration on protected routes.
- `express-validator` checks and normalizes request fields before controller logic runs.

### Authentication flow

1. Registration validates the supplied fields, normalizes the email, hashes the password with bcrypt, and stores the hash.
2. Login looks up the user, compares the entered password with the stored hash, and returns a one-hour signed JWT on success.
3. Protected requests send `Authorization: Bearer <token>`. Middleware verifies the JWT and attaches its user ID to the request.
4. `/api/auth/me` uses that ID to load and return the safe profile. Password hashes are never sent to clients.

## Local setup

Use Node.js and npm. In PowerShell, create `server/.env` from `server/.env.example`, then set your own Atlas URI and a long random `JWT_SECRET`. Do not commit or share `server/.env`.

From the repository root:

```powershell
npm test
npm run dev
```

The health endpoint is `GET http://localhost:5000/api/health`.

## Postman checks

Set the base URL to `http://localhost:5000`.

1. `POST /api/auth/register` with JSON `{"name":"Ada Example","email":"ada@example.com","password":"correct-horse-battery"}`; expect 201 and a safe `data.user`.
2. Send the same registration again; expect 400.
3. Send missing fields, an invalid email, or a short password; expect 400.
4. `POST /api/auth/login` with the registered email and password; expect 200, `data.token`, and safe user details.
5. Try a wrong password; expect 401.
6. `GET /api/auth/me` with no Authorization header and with `Authorization: Bearer invalid-token`; each should return 401.
7. Repeat `/api/auth/me` with `Authorization: Bearer <token from login>`; expect 200 and the current safe user.
8. `GET /api/health`; expect 200 and `"database":"connected"`.

### Automated test results

Ran `npm test` against the configured MongoDB database: **21 tests passed, 0 failed**. Coverage includes authentication, Fix CRUD, validation, ownership authorization, protected-field rejection, and the health endpoint. Tests use uniquely generated users/fixes and clean up only those records.

## Phase 3 Fix API

The `Fix` model stores a solved issue's title, error message, root cause, solution, tags, environment, severity, author reference, upvote references, and creation time. `author` and `upvotes` are MongoDB references to `User` documents; the Fix API only populates safe author fields (`name` and `email`).

### CRUD endpoints

All `/api/fixes` endpoints require `Authorization: Bearer <JWT>`.

| Method and path | Purpose | Success |
| --- | --- | --- |
| `POST /api/fixes` | Create a fix; author is taken from the verified token, never the request body | 201 |
| `GET /api/fixes` | List fixes newest first | 200 |
| `GET /api/fixes/:id` | Get one fix | 200 |
| `PUT /api/fixes/:id` | Update editable fix fields; only its author may update | 200 |
| `DELETE /api/fixes/:id` | Delete a fix; only its author may delete | 200 |

Create body example:

```json
{
  "title": "CORS request blocked",
  "errorMessage": "Request blocked by CORS policy",
  "rootCause": "The frontend origin was not allowed by the API",
  "solution": "Add the frontend origin to the server allowlist.",
  "tags": ["cors", "api"],
  "environment": "dev",
  "severity": "medium"
}
```

Allowed environments are `dev`, `staging`, and `prod`; allowed severities are `low`, `medium`, and `high`. Tags must be an array of non-empty strings. Updates accept one or more editable fields (`title`, `errorMessage`, `rootCause`, `solution`, `tags`, `environment`, `severity`); protected or unknown fields such as `author`, `upvotes`, or `createdAt` are rejected with 400.

### CRUD, references, and authorization in simple terms

- **CRUD** means Create, Read, Update, and Delete: the five endpoints above cover those actions for saved fixes.
- A **Mongoose reference** stores another document's ObjectId. A fix's author points to the user who created it; the server can populate that reference to show safe author details.
- **Authentication** answers “Who is making this request?” The JWT middleware verifies the bearer token and gives the route the verified user ID.
- **Authorization** answers “Is this user allowed to do this?” The controller compares that verified ID to the fix's author ID before edits or deletes. A different user gets 403; a missing fix gets 404; invalid fields or IDs get 400.

### Postman CRUD checks

1. Register and log in using the Phase 2 steps, then copy the returned token.
2. Set Postman's Authorization type to Bearer Token and paste the token for all Fix requests.
3. Send `POST /api/fixes` with the JSON example above; expect 201 and a populated safe author. Supplying another `author` in the body does not change ownership.
4. Send `GET /api/fixes`, then `GET /api/fixes/<id from create>`; expect 200, with the list newest first.
5. Send `PUT /api/fixes/<id>` with `{"title":"Updated CORS fix"}` as the author; expect 200. Try protected fields such as `author` or `upvotes`; expect 400.
6. Log in as another user and attempt that update and `DELETE`; each should return 403.
7. As the author, send `DELETE /api/fixes/<id>`; expect 200. Invalid IDs return 400 and valid but nonexistent IDs return 404.
8. Remove the bearer token and request the list or create a Fix; each returns 401.

## Phase 4 MongoDB text search

FixVault supports searching saved fixes across `errorMessage`, `title`, and `tags` using MongoDB's native text search and relevance scoring.

### Search endpoint

- **Endpoint:** `GET /api/fixes/search?q=<search term>`
- **Authentication:** Required (`Authorization: Bearer <JWT>`). Missing, invalid, or expired tokens return HTTP `401`.
- **Query validation:** `q` must be a single non-empty string after trimming (max 200 characters). Missing, empty, whitespace-only, overlong, or repeated/non-string `q` parameters return HTTP `400`.
- **Route ordering:** `/search` is registered before `/:id` in `server/routes/fixRoutes.js` so Express does not treat `"search"` as a fix ObjectId.

Example request:

```http
GET /api/fixes/search?q=cors%20policy HTTP/1.1
Host: localhost:5000
Authorization: Bearer <your_jwt_token>
```

Example response (`200 OK`):

```json
{
  "success": true,
  "data": {
    "fixes": [
      {
        "_id": "691234567890abcdef123456",
        "title": "CORS error on login API",
        "errorMessage": "Access to fetch blocked by CORS policy: No Access-Control-Allow-Origin header.",
        "rootCause": "Express server did not enable CORS for the React origin.",
        "solution": "Configure Express CORS middleware to allow the frontend origin.",
        "tags": ["cors", "express", "react"],
        "environment": "dev",
        "severity": "medium",
        "author": {
          "_id": "691234567890abcdef000001",
          "name": "Ada Example",
          "email": "ada@example.com"
        },
        "upvotes": [],
        "createdAt": "2026-12-12T21:30:00.000Z",
        "score": 1.6666666666666665
      }
    ]
  }
}
```

When no documents match, the endpoint returns HTTP `200` with `{"success":true,"data":{"fixes":[]}}`.

### MongoDB text index & startup initialization

- `server/models/Fix.js` defines one compound text index (`fix_text_search_idx`) on `{ errorMessage: 'text', title: 'text', tags: 'text' }`.
- During normal server startup (`npm run dev` or `node server/server.js`), `server/server.js` calls `Fix.createIndexes()` after `connectDB()` succeeds. `createIndexes()` creates any missing schema indexes without dropping existing database indexes.
- Search queries use MongoDB `$text` and `$search`, score matches with `{ $meta: 'textScore' }`, and sort deterministically with `{ score: { $meta: 'textScore' }, createdAt: -1, _id: -1 }` so equal relevance scores break ties with newer fixes first.

### Known limitations of native MongoDB text search

- **Word-based & stemmed matching (not arbitrary substrings):** MongoDB tokenizes and stems whole words (e.g., `"policy"` matches `"policy"`, but partial substrings like `"licy"` or `"cor"` will not match).
- **Stop words & punctuation:** Common English stop words (`"the"`, `"on"`, `"for"`, `"by"`) and punctuation are ignored during tokenization.
- **Single text index per collection:** MongoDB allows only one text index per collection, so adding or changing indexed fields later requires carefully replacing that text index rather than adding a second one.

### Postman search checks

1. Register/log in and set Postman Authorization to **Bearer Token** with your JWT.
2. Create the representative fix (`POST /api/fixes`) with title `"CORS error on login API"`, error message `"Access to fetch blocked by CORS policy: No Access-Control-Allow-Origin header."`, and tags `["cors", "express", "react"]`.
3. Send `GET /api/fixes/search?q=cors%20policy`; expect `200` and the matching fix with safe `author` (`name`, `email`, no `passwordHash`).
4. Send `GET /api/fixes/search` (missing `q`), `GET /api/fixes/search?q=` (empty), `GET /api/fixes/search?q=%20%20` (whitespace), and `GET /api/fixes/search?q=cors&q=policy` (repeated key); expect `400` for each.
5. Send `GET /api/fixes/search?q=unmatchedtokenxyz`; expect `200` with `"fixes": []`.
6. Remove the Bearer token and send `GET /api/fixes/search?q=cors`; expect `401`.
7. Send `GET /api/fixes/<id>` with a valid fix ID; expect `200` (confirming `/search` and `/:id` do not conflict).

### Phase 4 automated test results

Ran `npm test` against MongoDB Atlas (`node --test server/tests/*.test.js`): **30 tests passed, 0 failed** (covering 10 authentication subtests in `server/tests/auth.test.js`, 9 Fix CRUD subtests in `server/tests/fixes.test.js`, and 8 search subtests in `server/tests/search.test.js`, plus the 3 top-level test blocks). Health check on temporary server startup also returned `200` (`{"success":true,"data":{"status":"ok","database":"connected"}}`).

## Phase 5 comments and upvotes

FixVault supports toggling upvotes on fixes and creating/reading chronological comments on saved fixes.

### Comment model structure (`server/models/Comment.js`)

| Field | Type | Rules |
| --- | --- | --- |
| `fix` | `ObjectId` (`ref: 'Fix'`) | Required; links the comment to its parent fix |
| `user` | `ObjectId` (`ref: 'User'`) | Required; derived exclusively from the verified JWT |
| `text` | `String` | Required, trimmed, 1–1000 characters (empty/whitespace-only rejected) |
| `createdAt` | `Date` | Defaults to `Date.now` |

`Comment` also defines a compound index `comment_fix_chronological_idx` on `{ fix: 1, createdAt: 1, _id: 1 }` (initialized automatically via `Comment.createIndexes()` during server startup without dropping existing indexes) so chronological comment queries per fix are fast and deterministic.

### Interaction endpoints

All endpoints require `Authorization: Bearer <JWT>` (missing, invalid, or expired tokens return HTTP `401`).

| Method and path | Purpose | Success |
| --- | --- | --- |
| `POST /api/fixes/:id/upvote` | Toggle upvote for the authenticated user | `200` |
| `POST /api/fixes/:id/comments` | Add a comment to a fix | `201` |
| `GET /api/fixes/:id/comments` | List comments for a fix (oldest first) | `200` |

#### Atomic upvote toggle (`POST /api/fixes/:id/upvote`)

- Uses a single atomic `Fix.findOneAndUpdate` aggregation pipeline (`{ returnDocument: 'after', updatePipeline: true }` for Mongoose 9) with the authenticated `req.auth.userId` converted to a MongoDB `ObjectId`.
- If the user's `ObjectId` is not in `upvotes`, `$setUnion` adds it once; if it is already present, `$filter` removes it.
- Because the check and array update execute inside one atomic MongoDB document update, concurrent votes from different users cannot overwrite each other and duplicate user IDs cannot enter `upvotes`.

Example response (`200 OK`):

```json
{
  "success": true,
  "data": {
    "fixId": "691234567890abcdef123456",
    "upvoteCount": 1,
    "hasUpvoted": true
  }
}
```

#### Comments (`POST` & `GET /api/fixes/:id/comments`)

- **Validation:** `text` is validated as a string *before* trimming (`exists` -> `isString` with `.bail()` -> `trim` -> `notEmpty` -> max `1000` chars). Missing, empty, whitespace-only, non-string, or >1000-character values return `400`. Invalid `:id` returns `400`; nonexistent parent fix returns `404`.
- **Privacy:** Comment responses populate only `user` `_id` and `name` (`populate('user', 'name')`); `email` and `passwordHash` are never exposed. Client-supplied `user` or `fix` fields in the request body are ignored.
- **Ordering:** `GET /api/fixes/:id/comments` sorts by `{ createdAt: 1, _id: 1 }` (oldest first, deterministic tie-breaking) and returns `[]` when a fix has no comments.

Example `POST /api/fixes/:id/comments` request:

```json
{
  "text": "This solution worked for my React application."
}
```

Example `201 Created` response:

```json
{
  "success": true,
  "data": {
    "comment": {
      "_id": "691234567890abcdef999999",
      "fix": "691234567890abcdef123456",
      "user": {
        "_id": "691234567890abcdef000001",
        "name": "Ada Example"
      },
      "text": "This solution worked for my React application.",
      "createdAt": "2026-12-12T21:45:00.000Z"
    }
  }
}
```

### Comment lifecycle cleanup & non-transactional limitations

- Deleting a fix (`DELETE /api/fixes/:id`) preserves author-only authorization (`403` for non-authors), deletes the parent fix atomically with `Fix.findOneAndDelete({ _id: fix._id, author: req.auth.userId })` (returning `404` if it returns `null`), and then deletes only that fix's comments with `Comment.deleteMany({ fix: deletedFix._id })`.
- After saving a new comment, `createComment` rechecks `Fix.exists({ _id: req.params.id })`. If the parent fix was concurrently deleted, it removes only that newly created comment and returns `404`.
- **Limitation (non-transactional):** Because multi-document ACID transactions are not used in Phase 5, an unexpected process crash or database disconnect occurring *between* `Fix.findOneAndDelete` and `Comment.deleteMany` would leave orphaned comments rather than rolling back automatically.

### Postman interaction checks

1. Set Authorization to **Bearer Token** using a valid login JWT, and create a fix via `POST /api/fixes` (copy its `_id`).
2. Send `POST /api/fixes/<id>/upvote`; expect `200` with `upvoteCount: 1` and `hasUpvoted: true`.
3. Send `POST /api/fixes/<id>/upvote` again as the same user; expect `200` with `upvoteCount: 0` and `hasUpvoted: false`.
4. Send `POST /api/fixes/<id>/comments` with `{"text":"This solution worked for my React application."}`; expect `201` with `comment.user` containing only `_id` and `name`.
5. Try missing/empty/whitespace/non-string/`>1000`-char comment text; expect `400`.
6. Send `GET /api/fixes/<id>/comments`; expect `200` with chronological comments. Try a fix with no comments; expect `200` and `comments: []`.
7. Remove the Bearer token and call `POST /api/fixes/<id>/upvote` or `POST/GET /api/fixes/<id>/comments`; expect `401`.
8. Delete the fix as its author (`DELETE /api/fixes/<id>`); expect `200`, and subsequent `GET/POST /api/fixes/<id>/comments` should return `404`.

### Phase 5 automated test results

Ran `npm test` against MongoDB Atlas (`node --test server/tests/*.test.js`): **42 tests passed, 0 failed** across 4 test suites (10 authentication subtests in `server/tests/auth.test.js`, 9 Fix CRUD subtests in `server/tests/fixes.test.js`, 11 upvote/comment/cleanup subtests in `server/tests/interactions.test.js`, and 8 search subtests in `server/tests/search.test.js`, plus the 4 top-level suite blocks). Temporary server health check on port `5056` returned `200` (`{"success":true,"data":{"status":"ok","database":"connected"}}`).

## Phase 6 dashboard statistics and aggregation

FixVault provides a global community statistics endpoint calculated directly from MongoDB collections using database-side aggregation.

### Statistics endpoint

- **Endpoint:** `GET /api/stats`
- **Authentication:** Required (`Authorization: Bearer <JWT>`). Missing, invalid, or expired tokens return HTTP `401`.
- **Success:** Returns HTTP `200` with `{ success: true, data: { ... } }`.

Example request:

```http
GET /api/stats HTTP/1.1
Host: localhost:5000
Authorization: Bearer <your_jwt_token>
```

Example response (`200 OK`):

```json
{
  "success": true,
  "data": {
    "overview": {
      "totalUsers": 3,
      "totalFixes": 7,
      "totalUpvotes": 10,
      "totalComments": 2
    },
    "fixesBySeverity": [
      { "severity": "low", "count": 3 },
      { "severity": "medium", "count": 2 },
      { "severity": "high", "count": 2 }
    ],
    "fixesByEnvironment": [
      { "environment": "dev", "count": 3 },
      { "environment": "staging", "count": 2 },
      { "environment": "prod", "count": 2 }
    ],
    "topTags": [
      { "tag": "express", "count": 3 },
      { "tag": "mongodb", "count": 2 }
    ],
    "topFixes": [
      {
        "_id": "691234567890abcdef123456",
        "title": "Dev medium fix C",
        "severity": "medium",
        "tags": ["express", "node"],
        "upvoteCount": 3,
        "createdAt": "2025-02-01T00:00:00.000Z"
      }
    ],
    "recentFixes": [
      {
        "_id": "691234567890abcdef654321",
        "title": "MongoDB Atlas SRV lookup fix",
        "severity": "low",
        "tags": ["mongodb"],
        "createdAt": "2025-07-01T00:00:00.000Z"
      }
    ]
  }
}
```

### Dashboard metrics & aggregation pipelines

`server/controllers/statsController.js` runs three database queries concurrently via `Promise.all()`:

1. **`User.countDocuments()` (`overview.totalUsers`):** Counts registered developers in MongoDB (`0` when empty). Note that `countDocuments()` is not a guaranteed `O(1)` metadata-only operation; it scans the relevant index/collection for exact accuracy.
2. **`Comment.aggregate()` (`overview.totalComments`):** Joins each comment against `fixes` using `$lookup` (with an inner `$project: { _id: 1 }` and `$limit: 1` pipeline so full parent documents are not materialized), filters with `$match` on `'parentFix.0': { $exists: true }` to exclude any orphan comments left by non-transactional deletions, and counts with `$count`.
3. **`Fix.aggregate([{ $facet: ... }])`:** Computes six statistics over `fixes` in a single pass:
   - `overview`: `$group` sums fixes (`$sum: 1`) and total upvote counts (`$sum: { $size: { $ifNull: ['$upvotes', []] } }`).
   - `bySeverity` & `byEnvironment`: `$group` by `$severity` / `$environment`, then normalized in JavaScript so `low`, `medium`, `high` and `dev`, `staging`, `prod` always appear with `0` when missing.
   - `topTags`: `$unwind` on `$tags`, `$project` trimming strings and filtering non-strings/empty strings (`$match`), `$group` by `{ fixId: '$_id', tag: '$tag' }` to deduplicate repeated tags within one fix, `$group` by tag with `$sum: 1`, `$sort` (`count: -1, _id: 1`), `$limit: 5`, and `$project` (`{ _id: 0, tag: '$_id', count: 1 }`).
   - `topFixes`: projects safe fields + `upvoteCount`, sorts `{ upvoteCount: -1, createdAt: -1, _id: -1 }`, limits to `5`.
   - `recentFixes`: sorts `{ createdAt: -1, _id: -1 }`, limits to `5`, projects safe fields only (`_id`, `title`, `severity`, `tags`, `createdAt`).

### Database index details (`fix_recent_idx`)

- `server/models/Fix.js` adds compound index `{ createdAt: -1, _id: -1 }` named `fix_recent_idx`, initialized additively at startup via `Fix.createIndexes()` without dropping existing indexes (`_id_` and `fix_text_search_idx`).
- Verified with `.explain('executionStats')` on a standalone sorted query (`Fix.find().sort({ createdAt: -1, _id: -1 }).limit(5)`), which produced an `IXSCAN` on `fix_recent_idx`.
- **Important nuance:** Sorting inside a `$facet` sub-pipeline generally cannot directly use a collection index; `fix_recent_idx` directly accelerates standalone top-level sorted queries such as `GET /api/fixes`.
- **Tradeoff:** Adding an index consumes additional RAM/disk storage and adds minor write overhead because MongoDB updates `fix_recent_idx` on every fix insert or indexed-field update.

### Known performance & consistency limitations

- **Concurrent snapshot consistency:** Running `User.countDocuments()`, `Comment.aggregate()`, and `Fix.aggregate()` concurrently with `Promise.all()` lowers response latency, but the three queries do not execute inside a single point-in-time snapshot transaction—if new fixes or comments are created mid-request, `totalFixes` and `totalComments` may reflect slightly different instants.
- **Orphan comment lookup cost:** Using `$lookup` inside `Comment.aggregate()` guarantees orphan comments are excluded from `totalComments`, at the cost of checking each comment against `fixes._id` instead of a simpler collection count.

### Test database isolation strategy

- `server/tests/stats.test.js` connects Mongoose in its isolated process using an explicit `dbName` override (`fixvault_stats_test_<uuid>`) without modifying `server/.env` or touching the `fixvault` database.
- This allows testing an empty database (`0` totals and `[]` lists), exact global counts, missing categories, and orphan comment exclusion without race conditions from other test suites.
- Cleanup verifies both the exact generated database name and the `fixvault_stats_test_` prefix before calling `dropDatabase()` (falling back to dropping the verified test collections if Atlas RBAC restricts `dropDatabase`).

### Postman stats checks

1. Log in via `POST /api/auth/login` and copy the JWT.
2. Send `GET /api/stats` without an Authorization header or with `Bearer invalid`; expect `401`.
3. Send `GET /api/stats` with `Authorization: Bearer <token>`; expect `200` with `overview`, `fixesBySeverity`, `fixesByEnvironment`, `topTags`, `topFixes`, and `recentFixes`.
4. Create a new fix, upvote it, and add a comment, then resend `GET /api/stats`; expect `totalFixes`, `totalUpvotes`, and `totalComments` to increment and the new fix to appear first in `recentFixes`.

### Phase 6 files & automated test results

- **Created:** `server/controllers/statsController.js`, `server/routes/statsRoutes.js`, `server/tests/stats.test.js`
- **Modified:** `server/models/Fix.js`, `server/server.js`, `README.md`
- **Test run (`npm test`):** **49 tests passed, 0 failed** across all 5 suites (`auth.test.js`: 10 subtests, `fixes.test.js`: 9 subtests, `interactions.test.js`: 11 subtests, `search.test.js`: 8 subtests, `stats.test.js`: 6 subtests, plus 5 suite-level blocks). Temporary health check on port `5057` returned `200` (`{"success":true,"data":{"status":"ok","database":"connected"}}`).

---

## Phase 7: React frontend & full-stack reference

**FixVault** — *Fix it once, never debug it twice.*

### Problem & solution

Software teams and students frequently re-solve the same bugs because solutions get lost across chat threads, commit messages, and browser tabs. FixVault provides a collaborative developer knowledge base where engineers log structured bug fixes (error message, root cause, solution, severity, environment, and tags), search past errors with MongoDB full-text search, upvote helpful fixes, and discuss solutions via comments.

### Key features

- **JWT authentication & session management:** Registration (`/register`), login (`/login`), safe internal redirect handling, startup session verification (`GET /api/auth/me`), and local sign-out.
- **Community Dashboard (`/dashboard`):** Live overview cards (`totalFixes`, `totalUsers`, `totalUpvotes`, `totalComments`), Recharts visualizations (`SeverityChart`, `EnvironmentChart`, `TopTagsChart`), Trending Fixes, Recent Fixes, and a search shortcut.
- **Explore & MongoDB text search (`/fixes`):** Native `$text` relevance search (`GET /api/fixes/search?q=...`) synchronized with `/fixes?q=...`, plus client-side filtering (severity, environment, tags) and sorting.
- **Bug Fix management (`/fixes/new`, `/fixes/:id`, `/fixes/:id/edit`, `/my-fixes`):** Shared `FixForm` validation, safe plain-text rendering of error messages and solutions with clipboard copy controls, `ConfirmDialog` delete confirmation, and author-only edit/delete actions.
- **Community interactions & profile (`/fixes/:id`, `/profile`):** Atomic upvote toggling (`UpvoteButton`), chronological comments (`CommentSection`), and a read-only developer profile showing verified account details and client-derived contribution counts.

### Technology stack

| Layer | Technologies & verified versions |
| --- | --- |
| **Backend** | Node.js (`v26.13.1`), Express (`^5.3.0`), Mongoose (`^9.13.4`), MongoDB Atlas, `bcrypt` (`^6.0.0`), `jsonwebtoken` (`^9.0.3`), `express-validator` (`^7.3.2`), `dotenv` (`^18.0.10`), `nodemon` (`^3.1.14` dev) |
| **Frontend** | React (`18.3.1`), React DOM (`18.3.1`), Vite (`6.4.6`), React Router DOM (`7.18.7`), Axios (`1.22.0`), Recharts (`2.15.4`), Lucide React (`0.474.0`), Plain CSS (design tokens in CSS custom properties) |
| **Testing & linting** | Node built-in test runner (`node --test`), Vitest (`5.1.2`), React Testing Library (`16.3.3`), `user-event` (`14.6.15`), `jest-dom` (`6.9.1`), `jsdom` (`26.1.0`), ESLint (`9.39.5`) |

### Architecture & request flow

- **Frontend (`client/`):** React SPA bootstrapped with Vite. Requests to `/api/...` go through `client/src/api/apiClient.js`, which attaches `Authorization: Bearer <token>` from `localStorage` (`fixvault_token`) on protected requests, normalizes HTTP/network errors, and guards against stale `401` responses using `AuthContext` (`AbortController` + session epoch ref).
- **Development proxy:** `client/vite.config.js` loads `VITE_PROXY_TARGET` (default `http://localhost:5000`) via Vite `loadEnv` and proxies `/api` requests to Express during `vite` and `vite preview`, preserving the `/api` path prefix.
- **Backend (`server/`):** Express routes forward validated requests (`express-validator`) through JWT `authenticate` middleware to Mongoose models (`User`, `Fix`, `Comment`) and centralized `errorHandler`.

### MongoDB data model

- **Users (`server/models/User.js`):** `name`, `email` (unique, normalized), `passwordHash` (`select: false`), `createdAt`.
- **Fixes (`server/models/Fix.js`):** `title`, `errorMessage`, `rootCause`, `solution`, `environment` (`dev` | `staging` | `prod`), `severity` (`low` | `medium` | `high`), `tags` (`[String]`), `author` (`ObjectId -> User`), `upvotes` (`[ObjectId -> User]`), `createdAt`. Indexes: compound text index `fix_text_search_idx` (`errorMessage`, `title`, `tags`) and compound sort index `fix_recent_idx` (`createdAt: -1, _id: -1`).
- **Comments (`server/models/Comment.js`):** `fix` (`ObjectId -> Fix`), `user` (`ObjectId -> User`), `text` (trimmed, max 1000 chars), `createdAt`. Indexed by `{ fix: 1, createdAt: 1, _id: 1 }` for chronological retrieval.

### Folder structure

```text
FixVault/
├── package.json                  # Backend scripts (dev, test) & server runtime deps
├── server/
│   ├── server.js                 # Express app, routes, health check, index startup
│   ├── .env.example              # Backend environment template
│   ├── package.json              # Server auth/validation dependencies
│   ├── config/db.js              # MongoDB Atlas connection
│   ├── controllers/              # authController, fixController, commentController, statsController
│   ├── middleware/               # authenticate.js, errorHandler.js
│   ├── models/                   # User.js, Fix.js, Comment.js
│   ├── routes/                   # authRoutes.js, fixRoutes.js, statsRoutes.js
│   └── tests/                    # auth.test.js, fixes.test.js, interactions.test.js, search.test.js, stats.test.js
└── client/
    ├── package.json              # Frontend scripts (dev, build, lint, test, preview)
    ├── vite.config.js            # React plugin + /api proxy configuration
    ├── eslint.config.js          # ESLint 9 configuration
    ├── .env.example              # Public VITE_ variables template
    ├── index.html
    ├── public/favicon.svg
    └── src/
        ├── App.jsx / main.jsx    # Router configuration & root mount
        ├── api/                  # apiClient.js, authApi.js, fixesApi.js, statsApi.js
        ├── components/           # common/, dashboard/, fixes/, layout/
        ├── context/              # AuthContext.jsx, authContextInstance.js
        ├── hooks/                # useAuth.js
        ├── pages/                # Login, Register, Dashboard, ExploreFixes, CreateFix, FixDetails, EditFix, MyFixes, Profile, NotFound
        ├── routes/               # ProtectedRoute.jsx, GuestRoute.jsx
        ├── styles/               # globals.css, layout.css, components.css
        ├── utils/                # authHelpers.js, fixHelpers.js, formatDate.js, validation.js
        └── test/                 # setupTests.js + 6 automated frontend test suites
```

### Prerequisites & installation (Windows PowerShell)

- **Prerequisites:** Node.js (tested on `v26.13.1`), npm (tested on `11.20.0`), and a MongoDB Atlas cluster (or compatible MongoDB URI).
- **Clone & install backend dependencies** (from `FixVault/`):

```powershell
npm install
npm --prefix server install
```

- **Install frontend dependencies** (from `FixVault/`):

```powershell
npm --prefix client install
```

### Environment variables & MongoDB Atlas setup

1. **Backend (`server/.env`):** Copy `server/.env.example` to `server/.env` and configure:
   - `PORT=5000`
   - `MONGODB_URI=<your_mongodb_atlas_connection_string>`
   - `JWT_SECRET=<your_long_random_jwt_secret>`
   - In MongoDB Atlas, ensure your database user has read/write access and your current IP address is allowed under Network Access.
2. **Frontend (`client/.env` optional for overrides):** `client/.env.example` provides safe public defaults:
   - `VITE_API_BASE_URL=/api`
   - `VITE_PROXY_TARGET=http://localhost:5000`
   - **Security note:** Never put `MONGODB_URI`, `JWT_SECRET`, or private credentials in any `VITE_` variable—Vite embeds `VITE_*` values into client browser bundles.

### Running locally (Windows PowerShell)

Start the backend and frontend in **two separate PowerShell terminals** inside `FixVault/`:

- **Terminal 1 — Express backend (`http://localhost:5000`):**

```powershell
npm run dev
```

- **Terminal 2 — Vite React frontend (`http://localhost:5173`):**

```powershell
npm --prefix client run dev
```

Open `http://localhost:5173` in your browser. Requests to `/api/...` are proxied to `http://localhost:5000`.

### Complete backend API reference (14 endpoints)

| Method & path | Auth | Purpose |
| --- | --- | --- |
| `GET /api/health` | Public | Server & MongoDB connection health check (`200`) |
| `POST /api/auth/register` | Public | Create user (`name`, `email`, `password` 8–72 chars); returns safe `user` (`201`, no JWT) |
| `POST /api/auth/login` | Public | Authenticate user (`email`, `password`); returns `token` (1h expiry) + safe `user` (`200`) |
| `GET /api/auth/me` | Bearer | Verify token and return current safe `user` (`200`) |
| `GET /api/fixes` | Bearer | List all fixes populated with safe `author` (`200`) |
| `GET /api/fixes/search?q=` | Bearer | MongoDB `$text` search ranked by `textScore` (`200`; `q` max 200 chars) |
| `POST /api/fixes` | Bearer | Create fix; `author` derived from verified JWT (`201`) |
| `GET /api/fixes/:id` | Bearer | Fetch single fix details (`200` / `400` / `404`) |
| `PUT /api/fixes/:id` | Bearer (Owner) | Update editable fix fields (`200` / `403` if non-owner) |
| `DELETE /api/fixes/:id` | Bearer (Owner) | Delete fix and clean up its comments (`200` / `403` if non-owner) |
| `POST /api/fixes/:id/upvote` | Bearer | Atomic toggle upvote for authenticated user; returns `fixId`, `upvoteCount`, `hasUpvoted` (`200`) |
| `GET /api/fixes/:id/comments` | Bearer | List chronological comments for fix (`200`, safe `user` name + `_id` only) |
| `POST /api/fixes/:id/comments` | Bearer | Add comment (`text` 1–1000 chars); returns created comment (`201`) |
| `GET /api/stats` | Bearer | Community dashboard stats via `Promise.all` (`countDocuments` + aggregations, `200`) |

### Authentication & user workflows

1. **Register & Sign In:** Registration creates the account (`POST /api/auth/register`) without issuing a JWT, then redirects to `/login` with a success notice. Signing in (`POST /api/auth/login`) stores the 1-hour JWT under `fixvault_token` and redirects to the safe intended route or `/dashboard`.
2. **Create, Discover & Maintain Fixes:** Developers create fixes on `/fixes/new`, inspect solutions and copy snippets on `/fixes/:id`, search with MongoDB `$text` or filter/sort client-side on `/fixes`, manage personal fixes on `/my-fixes`, and edit/delete only their own fixes.
3. **Collaborate:** Other authenticated developers can search for fixes, toggle upvotes, post comments, and remain blocked (HTTP `403`, with Edit/Delete UI hidden) from altering someone else's fix.

### Testing, linting, security audit & build commands (PowerShell)

Run all verification commands from `FixVault/`:

```powershell
# Backend integration tests (MongoDB Atlas required)
npm test

# Frontend lint, unit tests, production build, and dependency audit
npm --prefix client run lint
npm --prefix client test
npm --prefix client run build
npm --prefix client audit
```

**Verified Milestone F results (grouped by verification type):**

- **Backend integration tests (`npm test`, live MongoDB Atlas):** `49` passed, `0` failed, `0` skipped (`44` subtests across `auth.test.js`, `fixes.test.js`, `interactions.test.js`, `search.test.js`, and `stats.test.js` + `5` suite blocks).
- **Mocked frontend unit/component tests (`npm --prefix client test`, Vitest + jsdom):** `46` passed, `0` failed, `0` skipped across `6` suites (`apiClient.test.js`: 4, `auth.test.jsx`: 12, `dashboard.test.jsx`: 5, `exploreFixes.test.jsx`: 7, `fixManagement.test.jsx`: 11, `communityInteractions.test.jsx`: 7 — all using mocked APIs, not a live browser).
- **Real API verification through Vite proxy:** Exercised all `14` backend endpoints end-to-end (Developer A registration/login/CRUD/search/stats/delete and Developer B search/upvote-toggle/comment/403-ownership-block) through a live Vite `/api` proxy connected to Express and MongoDB Atlas, cleaning up temporary records afterward.
- **User-performed manual Chrome browser verification (`21/21` passed):** Manually verified by the developer in Chrome against the running Vite frontend and Express + MongoDB Atlas backend (not automated Playwright/Puppeteer E2E tests), covering registration, login, dashboard data, chart rendering, create fix, search, severity/environment filtering, fix details, clipboard copy, edit fix, My Fixes, upvote and remove upvote, comment submission, refresh persistence, profile statistics, delete confirmation, deleted fix removal, logout, protected route enforcement, mobile layout, and zero unexpected browser console errors (with screenshots captured locally outside the Git repository).
- **ESLint (`npm --prefix client run lint`):** `0` errors, `0` warnings.
- **Production build (`npm --prefix client run build`):** Succeeded cleanly with `0` Vite chunk-size warnings (`dist/assets/Dashboard-*.js` `434.19 kB`, `dist/assets/index-*.js` `278.15 kB`).
- **Dependency audit (`npm --prefix client audit`):** `0` reported vulnerabilities.

### Known security & scalability limitations

- **`localStorage` JWT storage:** Storing `fixvault_token` in `localStorage` is simple for an SPA, but exposes tokens if XSS ever occurred; production hardening should migrate to `HttpOnly`, `Secure`, `SameSite` cookies.
- **No server-side JWT revocation or refresh tokens:** Tokens expire after 1 hour (`expiresIn: '1h'`). Local logout clears browser state without invalidating an issued JWT on the server.
- **Password validation vs `bcrypt` 72-byte limit:** Backend `express-validator` checks `8–72` characters while `bcrypt` silently truncates passwords exceeding 72 UTF-8 bytes.
- **No Express CORS middleware / static deployment proxy:** The backend intentionally relies on Vite's `/api` proxy in local development/preview; deploying frontend static files on a separate origin requires either a reverse proxy or explicit Express CORS configuration.
- **Client-side filtering & pagination:** `GET /api/fixes` returns all fixes; `ExploreFixes` filters/sorts, `MyFixes`, and `Profile` contribution stats operate on the fetched list and do not scale indefinitely without server-side pagination and filtering.
- **Non-transactional deletion & multi-query stats:** `DELETE /api/fixes/:id` deletes comments sequentially (risking rare orphan comments on crash), and `GET /api/stats` executes three concurrent queries (`Promise.all`) rather than one point-in-time snapshot transaction.
- **Token-based text search:** MongoDB `$text` matches whole stemmed tokens, not partial substrings or semantic similarity.

### Future improvements

- Migrate session tokens to `HttpOnly` cookies with refresh-token rotation and token revocation.
- Add server-side pagination, sorting, and filter query parameters to `GET /api/fixes`.
- Support comment editing/deletion and multi-document MongoDB transactions for cascading fix deletion.
- Configure explicit Express CORS allowlisting or unified reverse-proxy deployment for production hosting.
- Add automated end-to-end browser tests (e.g., Playwright) in CI alongside the existing Vitest and `node:test` suites.
