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

Ran `npm test` against the configured MongoDB database: **11 tests passed, 0 failed**. Coverage includes invalid and valid registration, duplicate email, stored bcrypt hash, successful and failed login, missing/invalid/expired/valid JWTs, and the health endpoint. The test removes its uniquely generated user after completion.
