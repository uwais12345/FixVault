const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const express = require('express');

const app = require('../server');
const {
  validateProductionConfig,
  resolveTrustProxy,
  createAuthRateLimiter,
} = require('../config/production');

let httpServer;
let baseUrl;

before(async () => {
  httpServer = app.listen(0);
  await new Promise((resolve) => httpServer.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
});

after(async () => {
  if (httpServer) {
    await new Promise((resolve, reject) => {
      httpServer.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test('Phase 9 production configuration and security hardening', async (t) => {
  await t.test('validateProductionConfig rejects missing or placeholder URIs and weak JWT secrets without leaking values', () => {
    const validUri = 'mongodb+srv://produser:prodpass@cluster.example.mongodb.net/fixvault_prod';
    const validSecret = 'a'.repeat(48);

    assert.throws(
      () => validateProductionConfig({ MONGODB_URI: '', JWT_SECRET: validSecret }),
      /MONGODB_URI/,
    );
    assert.throws(
      () => validateProductionConfig({
        MONGODB_URI: 'mongodb+srv://<username>:<password>@<cluster-url>/fixvault_prod',
        JWT_SECRET: validSecret,
      }),
      /MONGODB_URI/,
    );

    const leakedSecretAttempt = 'short-secret-do-not-print';
    assert.throws(
      () => validateProductionConfig({ MONGODB_URI: validUri, JWT_SECRET: leakedSecretAttempt }),
      (err) => err.message.includes('JWT_SECRET') && !err.message.includes(leakedSecretAttempt),
    );

    assert.throws(
      () => validateProductionConfig({ MONGODB_URI: validUri, JWT_SECRET: 'replace_with_a_long_random_secret' }),
      /JWT_SECRET/,
    );

    assert.doesNotThrow(() => validateProductionConfig({ MONGODB_URI: validUri, JWT_SECRET: validSecret }));
  });

  await t.test('resolveTrustProxy validates finite hop counts and rejects blind boolean true', () => {
    assert.equal(resolveTrustProxy(undefined), false);
    assert.equal(resolveTrustProxy(''), false);
    assert.equal(resolveTrustProxy('0'), false);
    assert.equal(resolveTrustProxy('1'), 1);
    assert.equal(resolveTrustProxy('2'), 2);
    assert.throws(() => resolveTrustProxy('true'), /TRUST_PROXY_HOPS/);
    assert.throws(() => resolveTrustProxy('-1'), /TRUST_PROXY_HOPS/);
    assert.throws(() => resolveTrustProxy('9'), /TRUST_PROXY_HOPS/);
  });

  await t.test('server fails fast on production startup with missing/weak secret without echoing it', () => {
    const serverPath = path.join(__dirname, '..', 'server.js');
    const result = spawnSync(process.execPath, [serverPath], {
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: '0',
        MONGODB_URI: 'mongodb+srv://user:secretpass@cluster.example.mongodb.net/fixvault_prod',
        JWT_SECRET: 'weak-placeholder-value-1234',
      },
      encoding: 'utf8',
    });

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Production configuration error: JWT_SECRET/);
    assert.equal(result.stderr.includes('weak-placeholder-value-1234'), false);
    assert.equal(result.stderr.includes('secretpass'), false);
  });

  await t.test('sets Helmet security headers and hides x-powered-by', async () => {
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('x-powered-by'), null);
  });

  await t.test('returns 400 JSON for malformed JSON bodies', async () => {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"email": "bad-json"',
    });

    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(body.success, false);
    assert.equal(body.message, 'Invalid JSON request body.');
  });

  await t.test('returns 413 JSON for oversized request bodies exceeding 100kb', async () => {
    const hugeText = 'x'.repeat(120 * 1024);
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'a@example.com', password: hugeText }),
    });

    assert.equal(response.status, 413);
    const body = await response.json();
    assert.equal(body.success, false);
    assert.equal(body.message, 'Request payload is too large.');
  });

  await t.test('enforces authentication rate limiting and returns 429 JSON contract', async () => {
    const limitedApp = express();
    limitedApp.use(express.json());
    limitedApp.post('/limited', createAuthRateLimiter({ windowMs: 60_000, max: 2 }), (req, res) => {
      res.status(200).json({ success: true });
    });

    const srv = limitedApp.listen(0);
    await new Promise((resolve) => srv.once('listening', resolve));
    const url = `http://127.0.0.1:${srv.address().port}/limited`;

    try {
      const r1 = await fetch(url, { method: 'POST' });
      const r2 = await fetch(url, { method: 'POST' });
      const r3 = await fetch(url, { method: 'POST' });

      assert.equal(r1.status, 200);
      assert.equal(r2.status, 200);
      assert.equal(r3.status, 429);

      const body = await r3.json();
      assert.equal(body.success, false);
      assert.match(body.message, /Too many authentication attempts/i);
    } finally {
      await new Promise((resolve, reject) => srv.close((err) => (err ? reject(err) : resolve())));
    }
  });

  await t.test('rate limits /api/auth/login on app after 20 requests with HTTP 429', async () => {
    let lastResponse;
    for (let i = 0; i < 21; i += 1) {
      lastResponse = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'invalid-email' }),
      });
    }

    assert.equal(lastResponse.status, 429);
    const body = await lastResponse.json();
    assert.equal(body.success, false);
    assert.match(body.message, /Too many login attempts/i);
  });
});
