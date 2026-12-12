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
