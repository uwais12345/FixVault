const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const path = require('path');
const { randomUUID } = require('crypto');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const app = require('../server');
const connectDB = require('../config/db');
const User = require('../models/User');

const email = `fixvault-test-${randomUUID()}@example.com`;
const password = 'temporary-test-password';
let httpServer;
let baseUrl;

before(async () => {
  assert.ok(process.env.JWT_SECRET, 'JWT_SECRET must be configured for tests.');
  await connectDB();
  await User.init();
  httpServer = app.listen(0);
  await new Promise((resolve) => httpServer.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
});

after(async () => {
  if (mongoose.connection.readyState === 1) {
    await User.deleteOne({ email });
  }
  if (httpServer) {
    await new Promise((resolve, reject) => {
      httpServer.close((error) => (error ? reject(error) : resolve()));
    });
  }
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
});

async function postJson(route, body) {
  return fetch(`${baseUrl}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('authentication endpoints and health check work end to end', async (t) => {
  await t.test('rejects invalid registration input with 400', async () => {
    const response = await postJson('/api/auth/register', {
      email: 'not-an-email',
      password: 'short',
    });
    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(body.success, false);
  });

  await t.test('registers a user without returning passwordHash', async () => {
    const response = await postJson('/api/auth/register', {
      name: ' FixVault Test ',
      email,
      password,
    });
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.success, true);
    assert.equal(body.data.user.name, 'FixVault Test');
    assert.equal(body.data.user.email, email);
    assert.equal('passwordHash' in body.data.user, false);
  });

  await t.test('stores a bcrypt hash, not the submitted password', async () => {
    const user = await User.findOne({ email }).select('+passwordHash');
    assert.ok(user);
    assert.notEqual(user.passwordHash, password);
    assert.equal(await bcrypt.compare(password, user.passwordHash), true);
    assert.equal(await User.findOne({ email }).then((normalUser) => normalUser.passwordHash), undefined);
  });

  await t.test('rejects duplicate email with 400', async () => {
    const response = await postJson('/api/auth/register', {
      name: 'Duplicate',
      email,
      password,
    });
    assert.equal(response.status, 400);
  });

  await t.test('logs in with correct credentials and returns a JWT', async () => {
    const response = await postJson('/api/auth/login', { email, password });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.success, true);
    assert.equal(typeof body.data.token, 'string');
    assert.equal('passwordHash' in body.data.user, false);
    jwt.verify(body.data.token, process.env.JWT_SECRET);
  });

  await t.test('rejects incorrect password with 401', async () => {
    const response = await postJson('/api/auth/login', {
      email,
      password: 'incorrect-password',
    });
    assert.equal(response.status, 401);
  });

  await t.test('rejects missing and invalid bearer tokens with 401', async () => {
    const missing = await fetch(`${baseUrl}/api/auth/me`);
    const invalid = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: 'Bearer invalid-token' },
    });
    assert.equal(missing.status, 401);
    assert.equal(invalid.status, 401);
  });

  await t.test('accepts a valid token and returns the current user', async () => {
    const login = await postJson('/api/auth/login', { email, password });
    const { data } = await login.json();
    const response = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${data.token}` },
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.data.user.email, email);
    assert.equal('passwordHash' in body.data.user, false);
  });

  await t.test('rejects an expired token with 401', async () => {
    const expiredToken = jwt.sign(
      { sub: new mongoose.Types.ObjectId().toString() },
      process.env.JWT_SECRET,
      { expiresIn: '-1s' },
    );
    const response = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${expiredToken}` },
    });
    assert.equal(response.status, 401);
  });

  await t.test('keeps the existing database health endpoint healthy', async () => {
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      success: true,
      data: { status: 'ok', database: 'connected' },
    });
  });
});
