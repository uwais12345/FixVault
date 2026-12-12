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

const runId = randomUUID().replace(/-/g, '');
const uniquePrefix = `fvsearch${runId.slice(0, 12)}`;
const passwordHashPromise = bcrypt.hash('temporary-search-test-password', 4);

let testUser;
let token;
let httpServer;
let baseUrl;
const createdFixIds = [];

const representativeFixPayload = {
  title: 'CORS error on login API',
  errorMessage: 'Access to fetch blocked by CORS policy: No Access-Control-Allow-Origin header.',
  rootCause: 'Express server did not enable CORS for the React origin.',
  solution: 'Configure Express CORS middleware to allow the frontend origin.',
  tags: ['cors', 'express', 'react'],
  environment: 'dev',
  severity: 'medium',
};

async function getSearch(queryString, authToken) {
  const headers = {};
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  const suffix = queryString === undefined ? '' : `?${queryString}`;
  return fetch(`${baseUrl}/api/fixes/search${suffix}`, { headers });
}

before(async () => {
  assert.ok(process.env.JWT_SECRET, 'JWT_SECRET must be configured for tests.');
  await connectDB();
  await User.init();
  await Fix.createIndexes();

  const indexes = await Fix.collection.indexes();
  const textIndex = indexes.find((index) => index.key?._fts === 'text');
  assert.ok(textIndex, 'Fix collection must have a MongoDB text index before search tests run.');
  assert.ok('errorMessage' in textIndex.weights);
  assert.ok('title' in textIndex.weights);
  assert.ok('tags' in textIndex.weights);

  const passwordHash = await passwordHashPromise;
  testUser = await User.create({
    name: 'Search Test User',
    email: `search-user-${runId}@example.com`,
    passwordHash,
  });
  token = jwt.sign({ sub: testUser._id.toString() }, process.env.JWT_SECRET, { expiresIn: '10m' });

  httpServer = app.listen(0);
  await new Promise((resolve) => httpServer.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
});

after(async () => {
  if (mongoose.connection.readyState === 1) {
    if (createdFixIds.length) {
      await Fix.deleteMany({ _id: { $in: createdFixIds } });
    }
    if (testUser) {
      await User.deleteOne({ _id: testUser._id });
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

test('MongoDB text search API validates input, searches fields, and ranks relevance', async (t) => {
  let representativeFix;
  let errorMatchFix;
  let titleMatchFix;
  let tagMatchFix;
  let highRelevanceFix;
  let lowRelevanceFix;
  let olderTieFix;
  let newerTieFix;

  await t.test('creates isolated test fixtures including the representative CORS fix', async () => {
    const createResponse = await fetch(`${baseUrl}/api/fixes`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(representativeFixPayload),
    });
    assert.equal(createResponse.status, 201);
    representativeFix = (await createResponse.json()).data.fix;
    createdFixIds.push(representativeFix._id);

    const errToken = `${uniquePrefix}errmsg`;
    const titleToken = `${uniquePrefix}title`;
    const tagToken = `${uniquePrefix}tag`;
    const rankToken = `${uniquePrefix}rank`;
    const tieToken = `${uniquePrefix}tie`;

    const extraFixes = await Fix.create([
      {
        title: 'Unrelated heading',
        errorMessage: `Database error ${errToken} occurred during startup.`,
        rootCause: 'Sample root cause',
        solution: 'Sample solution',
        tags: ['database'],
        environment: 'dev',
        severity: 'low',
        author: testUser._id,
      },
      {
        title: `Fix for ${titleToken} issue`,
        errorMessage: 'Generic failure message',
        rootCause: 'Sample root cause',
        solution: 'Sample solution',
        tags: ['misc'],
        environment: 'staging',
        severity: 'medium',
        author: testUser._id,
      },
      {
        title: 'General networking bug',
        errorMessage: 'Connection reset by peer',
        rootCause: 'Sample root cause',
        solution: 'Sample solution',
        tags: [tagToken, 'network'],
        environment: 'prod',
        severity: 'high',
        author: testUser._id,
      },
      {
        title: 'Single tag match',
        errorMessage: 'Minor timeout warning',
        rootCause: 'Sample root cause',
        solution: 'Sample solution',
        tags: [rankToken],
        environment: 'dev',
        severity: 'low',
        author: testUser._id,
      },
      {
        title: `${rankToken} critical crash`,
        errorMessage: `${rankToken} failed with ${rankToken} error`,
        rootCause: 'Sample root cause',
        solution: 'Sample solution',
        tags: [rankToken],
        environment: 'prod',
        severity: 'high',
        author: testUser._id,
      },
      {
        title: `Older ${tieToken} note`,
        errorMessage: 'Standard message',
        rootCause: 'Sample root cause',
        solution: 'Sample solution',
        tags: ['tie'],
        environment: 'dev',
        severity: 'low',
        author: testUser._id,
        createdAt: new Date('2020-01-01T00:00:00.000Z'),
      },
      {
        title: `Newer ${tieToken} note`,
        errorMessage: 'Standard message',
        rootCause: 'Sample root cause',
        solution: 'Sample solution',
        tags: ['tie'],
        environment: 'dev',
        severity: 'low',
        author: testUser._id,
        createdAt: new Date('2025-01-01T00:00:00.000Z'),
      },
    ]);

    [errorMatchFix, titleMatchFix, tagMatchFix, lowRelevanceFix, highRelevanceFix, olderTieFix, newerTieFix] = extraFixes;
    createdFixIds.push(...extraFixes.map((fix) => fix._id));
  });

  await t.test('rejects search without authentication with 401', async () => {
    const response = await getSearch('q=cors%20policy');
    assert.equal(response.status, 401);
    const body = await response.json();
    assert.equal(body.success, false);
  });

  await t.test('rejects missing, empty, whitespace-only, and invalid query types with 400', async () => {
    const missing = await getSearch(undefined, token);
    const empty = await getSearch('q=', token);
    const whitespace = await getSearch('q=%20%20%20', token);
    const arrayQuery = await getSearch('q=cors&q=policy', token);
    const tooLong = await getSearch(`q=${'a'.repeat(201)}`, token);

    for (const res of [missing, empty, whitespace, arrayQuery, tooLong]) {
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(body.success, false);
    }
  });

  await t.test('finds representative fix by searching "cors policy" without exposing sensitive fields', async () => {
    const response = await getSearch('q=cors%20policy', token);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.data.fixes));

    const match = body.data.fixes.find((fix) => fix._id === representativeFix._id);
    assert.ok(match, 'Representative CORS fix must be returned for query "cors policy".');
    assert.equal(match.title, representativeFixPayload.title);
    assert.equal(match.author.name, testUser.name);
    assert.equal(match.author.email, testUser.email);
    assert.equal('passwordHash' in match.author, false);
  });

  await t.test('finds fixes by errorMessage, title, and tags individually', async () => {
    const errRes = await getSearch(`q=${uniquePrefix}errmsg`, token);
    assert.equal(errRes.status, 200);
    const errFixes = (await errRes.json()).data.fixes;
    assert.equal(errFixes.length, 1);
    assert.equal(errFixes[0]._id, errorMatchFix._id.toString());

    const titleRes = await getSearch(`q=${uniquePrefix}title`, token);
    assert.equal(titleRes.status, 200);
    const titleFixes = (await titleRes.json()).data.fixes;
    assert.equal(titleFixes.length, 1);
    assert.equal(titleFixes[0]._id, titleMatchFix._id.toString());

    const tagRes = await getSearch(`q=${uniquePrefix}tag`, token);
    assert.equal(tagRes.status, 200);
    const tagFixes = (await tagRes.json()).data.fixes;
    assert.equal(tagFixes.length, 1);
    assert.equal(tagFixes[0]._id, tagMatchFix._id.toString());
  });

  await t.test('returns 200 and an empty array when no records match', async () => {
    const response = await getSearch(`q=${uniquePrefix}nomatchxyz`, token);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(body, { success: true, data: { fixes: [] } });
  });

  await t.test('orders results by descending text relevance score with deterministic tie-breaking', async () => {
    const rankRes = await getSearch(`q=${uniquePrefix}rank`, token);
    assert.equal(rankRes.status, 200);
    const rankFixes = (await rankRes.json()).data.fixes;
    assert.equal(rankFixes.length, 2);
    assert.equal(rankFixes[0]._id, highRelevanceFix._id.toString());
    assert.equal(rankFixes[1]._id, lowRelevanceFix._id.toString());
    assert.ok(rankFixes[0].score > rankFixes[1].score);

    const tieRes = await getSearch(`q=${uniquePrefix}tie`, token);
    assert.equal(tieRes.status, 200);
    const tieFixes = (await tieRes.json()).data.fixes;
    assert.equal(tieFixes.length, 2);
    assert.equal(tieFixes[0]._id, newerTieFix._id.toString());
    assert.equal(tieFixes[1]._id, olderTieFix._id.toString());
  });

  await t.test('does not conflict with GET /api/fixes/:id and keeps health endpoint at 200', async () => {
    const byIdRes = await fetch(`${baseUrl}/api/fixes/${representativeFix._id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(byIdRes.status, 200);
    assert.equal((await byIdRes.json()).data.fix._id, representativeFix._id);

    const searchRes = await getSearch('q=cors%20policy', token);
    assert.equal(searchRes.status, 200);

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.deepEqual(await healthRes.json(), {
      success: true,
      data: { status: 'ok', database: 'connected' },
    });
  });
});
