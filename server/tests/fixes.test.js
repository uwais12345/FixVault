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
const Fix = require('../models/Fix');
const User = require('../models/User');

const runId = randomUUID();
const passwordHashPromise = bcrypt.hash('temporary-fix-test-password', 4);
let users = [];
let fixIds = [];
let httpServer;
let baseUrl;
let authorToken;
let otherToken;
let createdFixId;

const validFix = {
  title: 'CORS request blocked',
  errorMessage: 'Request blocked by CORS policy',
  rootCause: 'Missing allowed origin configuration',
  solution: 'Add the frontend origin to the server allowlist.',
  tags: ['cors', 'api'],
  environment: 'dev',
  severity: 'medium',
};

before(async () => {
  assert.ok(process.env.JWT_SECRET, 'JWT_SECRET must be configured for tests.');
  await connectDB();
  await Promise.all([User.init(), Fix.init()]);

  const passwordHash = await passwordHashPromise;
  users = await User.create([
    { name: 'Fix Test Author', email: `fix-author-${runId}@example.com`, passwordHash },
    { name: 'Fix Test Other', email: `fix-other-${runId}@example.com`, passwordHash },
  ]);
  authorToken = jwt.sign({ sub: users[0]._id.toString() }, process.env.JWT_SECRET, { expiresIn: '10m' });
  otherToken = jwt.sign({ sub: users[1]._id.toString() }, process.env.JWT_SECRET, { expiresIn: '10m' });

  httpServer = app.listen(0);
  await new Promise((resolve) => httpServer.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
});

after(async () => {
  if (mongoose.connection.readyState === 1) {
    if (fixIds.length) {
      await Fix.deleteMany({ _id: { $in: fixIds } });
    }
    if (users.length) {
      await User.deleteMany({ _id: { $in: users.map((user) => user._id) } });
    }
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

async function request(method, route, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(`${baseUrl}${route}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

test('authenticated Fix CRUD validates input and enforces author ownership', async (t) => {
  await t.test('rejects listing and creation without a token', async () => {
    assert.equal((await request('GET', '/api/fixes')).status, 401);
    assert.equal((await request('POST', '/api/fixes', { body: validFix })).status, 401);
  });

  await t.test('rejects missing title', async () => {
    const { title, ...missingTitle } = validFix;
    const response = await request('POST', '/api/fixes', {
      token: authorToken,
      body: missingTitle,
    });
    assert.equal(response.status, 400);
  });

  await t.test('rejects invalid environment, severity, and tags', async () => {
    for (const body of [
      { ...validFix, environment: 'production' },
      { ...validFix, severity: 'critical' },
      { ...validFix, tags: 'cors' },
      { ...validFix, tags: ['cors', 5] },
    ]) {
      const response = await request('POST', '/api/fixes', { token: authorToken, body });
      assert.equal(response.status, 400);
    }
  });

  await t.test('creates and persists a fix with server-derived author', async () => {
    const response = await request('POST', '/api/fixes', {
      token: authorToken,
      body: { ...validFix, author: users[1]._id.toString(), upvotes: [users[1]._id.toString()] },
    });
    assert.equal(response.status, 201);
    const { data } = await response.json();
    createdFixId = data.fix._id;
    fixIds.push(createdFixId);
    assert.equal(data.fix.author._id, users[0]._id.toString());
    assert.deepEqual(data.fix.upvotes, []);
    assert.equal((await Fix.findById(createdFixId).lean()).author.toString(), users[0]._id.toString());
  });

  await t.test('lists fixes and gets one fix with safe author data', async () => {
    const olderFix = await Fix.create({
      ...validFix,
      title: 'Older fix',
      author: users[0]._id,
      createdAt: new Date('2000-01-01T00:00:00.000Z'),
    });
    fixIds.push(olderFix._id);

    const listResponse = await request('GET', '/api/fixes', { token: authorToken });
    assert.equal(listResponse.status, 200);
    const { fixes } = (await listResponse.json()).data;
    assert.ok(fixes.findIndex((fix) => fix._id === createdFixId) < fixes.findIndex((fix) => fix._id === olderFix._id.toString()));

    const detailResponse = await request('GET', `/api/fixes/${createdFixId}`, { token: authorToken });
    assert.equal(detailResponse.status, 200);
    const { fix } = (await detailResponse.json()).data;
    assert.equal(fix._id, createdFixId);
    assert.equal(fix.author.name, 'Fix Test Author');
    assert.equal('passwordHash' in fix.author, false);
  });

  await t.test('rejects protected-field overwrite in update body', async () => {
    const response = await request('PUT', `/api/fixes/${createdFixId}`, {
      token: authorToken,
      body: {
        title: 'Changed title',
        author: users[1]._id.toString(),
        upvotes: [users[1]._id.toString()],
        createdAt: new Date().toISOString(),
      },
    });
    assert.equal(response.status, 400);
    const unchanged = await Fix.findById(createdFixId).lean();
    assert.equal(unchanged.title, validFix.title);
    assert.equal(unchanged.author.toString(), users[0]._id.toString());
  });

  await t.test('allows author update and rejects non-author update', async () => {
    const updateResponse = await request('PUT', `/api/fixes/${createdFixId}`, {
      token: authorToken,
      body: { title: 'Updated CORS fix', tags: ['cors', 'browser'] },
    });
    assert.equal(updateResponse.status, 200);
    assert.equal((await updateResponse.json()).data.fix.title, 'Updated CORS fix');

    const forbiddenResponse = await request('PUT', `/api/fixes/${createdFixId}`, {
      token: otherToken,
      body: { title: 'Unauthorized edit' },
    });
    assert.equal(forbiddenResponse.status, 403);
  });

  await t.test('returns 400 for invalid IDs and 404 for nonexistent fixes', async () => {
    assert.equal((await request('GET', '/api/fixes/not-an-object-id', { token: authorToken })).status, 400);
    const missingId = new mongoose.Types.ObjectId().toString();
    assert.equal((await request('GET', `/api/fixes/${missingId}`, { token: authorToken })).status, 404);
  });

  await t.test('rejects non-author delete and allows author delete', async () => {
    const forbiddenResponse = await request('DELETE', `/api/fixes/${createdFixId}`, { token: otherToken });
    assert.equal(forbiddenResponse.status, 403);

    const deleteResponse = await request('DELETE', `/api/fixes/${createdFixId}`, { token: authorToken });
    assert.equal(deleteResponse.status, 200);
    assert.equal(await Fix.findById(createdFixId), null);
    fixIds = fixIds.filter((id) => id !== createdFixId);
  });
});
