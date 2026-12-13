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
const User = require('../models/User');
const Fix = require('../models/Fix');
const Comment = require('../models/Comment');

const tempDbName = `fixvault_stats_test_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
const passwordHashPromise = bcrypt.hash('temporary-stats-test-password', 4);

let httpServer;
let baseUrl;
let authToken;

async function getStats(token) {
  const headers = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return fetch(`${baseUrl}/api/stats`, { headers });
}

before(async () => {
  assert.ok(process.env.MONGODB_URI, 'MONGODB_URI must be configured for tests.');
  assert.ok(process.env.JWT_SECRET, 'JWT_SECRET must be configured for tests.');
  assert.ok(tempDbName.startsWith('fixvault_stats_test_'));

  await mongoose.connect(process.env.MONGODB_URI, { dbName: tempDbName });
  assert.equal(mongoose.connection.name, tempDbName);
  assert.ok(mongoose.connection.name.startsWith('fixvault_stats_test_'));

  await Promise.all([User.init(), Fix.createIndexes(), Comment.createIndexes()]);

  authToken = jwt.sign(
    { sub: new mongoose.Types.ObjectId().toString() },
    process.env.JWT_SECRET,
    { expiresIn: '10m' },
  );

  httpServer = app.listen(0);
  await new Promise((resolve) => httpServer.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
});

after(async () => {
  try {
    if (
      mongoose.connection.readyState === 1 &&
      mongoose.connection.name === tempDbName &&
      mongoose.connection.name.startsWith('fixvault_stats_test_')
    ) {
      try {
        await mongoose.connection.dropDatabase();
      } catch (error) {
        if (error?.code !== 8000) {
          throw error;
        }
        const collections = await mongoose.connection.db.listCollections().toArray();
        for (const collection of collections) {
          await mongoose.connection.db.dropCollection(collection.name);
        }
      }
    }
  } finally {
    if (httpServer) {
      await new Promise((resolve, reject) => {
        httpServer.close((error) => (error ? reject(error) : resolve()));
      });
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
});

test('Phase 6 dashboard statistics endpoint aggregates accurately with strict isolation', async (t) => {
  await t.test('rejects missing, invalid, and expired JWTs with 401', async () => {
    assert.equal((await getStats()).status, 401);
    assert.equal((await getStats('invalid-token')).status, 401);

    const expiredToken = jwt.sign(
      { sub: new mongoose.Types.ObjectId().toString() },
      process.env.JWT_SECRET,
      { expiresIn: '-1s' },
    );
    assert.equal((await getStats(expiredToken)).status, 401);
  });

  await t.test('returns zero totals and empty lists on empty collections', async () => {
    const response = await getStats(authToken);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      success: true,
      data: {
        overview: {
          totalUsers: 0,
          totalFixes: 0,
          totalUpvotes: 0,
          totalComments: 0,
        },
        fixesBySeverity: [
          { severity: 'low', count: 0 },
          { severity: 'medium', count: 0 },
          { severity: 'high', count: 0 },
        ],
        fixesByEnvironment: [
          { environment: 'dev', count: 0 },
          { environment: 'staging', count: 0 },
          { environment: 'prod', count: 0 },
        ],
        topTags: [],
        topFixes: [],
        recentFixes: [],
      },
    });
  });

  let user1;
  let user2;
  let user3;

  await t.test('returns zero for missing severity/environment categories and excludes orphan comments', async () => {
    assert.equal(mongoose.connection.name, tempDbName);

    const passwordHash = await passwordHashPromise;
    [user1, user2, user3] = await User.create([
      { name: 'Stats Dev One', email: 'stats-dev-1@example.com', passwordHash },
      { name: 'Stats Dev Two', email: 'stats-dev-2@example.com', passwordHash },
      { name: 'Stats Dev Three', email: 'stats-dev-3@example.com', passwordHash },
    ]);
    authToken = jwt.sign({ sub: user1._id.toString() }, process.env.JWT_SECRET, { expiresIn: '10m' });

    const [fixA, fixB] = await Fix.create([
      {
        title: 'Prod high fix A',
        errorMessage: 'Error A',
        rootCause: 'Cause A',
        solution: 'Solution A',
        tags: ['react', 'react', ' react '],
        environment: 'prod',
        severity: 'high',
        author: user1._id,
        upvotes: [user1._id, user2._id],
        createdAt: new Date('2025-01-01T00:00:00.000Z'),
      },
      {
        title: 'Prod high fix B',
        errorMessage: 'Error B',
        rootCause: 'Cause B',
        solution: 'Solution B',
        tags: ['mongodb', 'react'],
        environment: 'prod',
        severity: 'high',
        author: user2._id,
        upvotes: [user1._id],
        createdAt: new Date('2025-01-02T00:00:00.000Z'),
      },
    ]);

    const missingParentFixId = new mongoose.Types.ObjectId();
    await Comment.create([
      { fix: fixA._id, user: user2._id, text: 'Valid comment 1' },
      { fix: fixB._id, user: user3._id, text: 'Valid comment 2' },
      { fix: missingParentFixId, user: user1._id, text: 'Orphan comment excluded from total' },
    ]);

    const response = await getStats(authToken);
    assert.equal(response.status, 200);
    const { data } = await response.json();

    assert.deepEqual(data.overview, {
      totalUsers: 3,
      totalFixes: 2,
      totalUpvotes: 3,
      totalComments: 2,
    });
    assert.deepEqual(data.fixesBySeverity, [
      { severity: 'low', count: 0 },
      { severity: 'medium', count: 0 },
      { severity: 'high', count: 2 },
    ]);
    assert.deepEqual(data.fixesByEnvironment, [
      { environment: 'dev', count: 0 },
      { environment: 'staging', count: 0 },
      { environment: 'prod', count: 2 },
    ]);
    assert.deepEqual(data.topTags, [
      { tag: 'react', count: 2 },
      { tag: 'mongodb', count: 1 },
    ]);
  });

  await t.test('calculates global totals, top-5 limits, tie-breakers, dirty tag safety, and field privacy', async () => {
    const tieDate = new Date('2025-05-01T00:00:00.000Z');
    const [fixC, fixD, fixE, fixF] = await Fix.create([
      {
        title: 'Dev medium fix C',
        errorMessage: 'Error C',
        rootCause: 'Cause C',
        solution: 'Solution C',
        tags: ['express', 'node'],
        environment: 'dev',
        severity: 'medium',
        author: user1._id,
        upvotes: [user1._id, user2._id, user3._id],
        createdAt: new Date('2025-02-01T00:00:00.000Z'),
      },
      {
        title: 'Staging low fix D (tie older)',
        errorMessage: 'Error D',
        rootCause: 'Cause D',
        solution: 'Solution D',
        tags: ['alpha', 'node'],
        environment: 'staging',
        severity: 'low',
        author: user2._id,
        upvotes: [user1._id, user2._id],
        createdAt: tieDate,
      },
      {
        title: 'Dev low fix E (tie newer)',
        errorMessage: 'Error E',
        rootCause: 'Cause E',
        solution: 'Solution E',
        tags: ['beta', 'docker', 'express'],
        environment: 'dev',
        severity: 'low',
        author: user3._id,
        upvotes: [user1._id, user2._id],
        createdAt: tieDate,
      },
      {
        title: 'Staging medium fix F',
        errorMessage: 'Error F',
        rootCause: 'Cause F',
        solution: 'Solution F',
        tags: ['zeta', 'express'],
        environment: 'staging',
        severity: 'medium',
        author: user1._id,
        upvotes: [],
        createdAt: new Date('2025-06-01T00:00:00.000Z'),
      },
    ]);

    // Insert a legacy-style document with missing upvotes and invalid/empty tags directly into collection
    const legacyInsert = await Fix.collection.insertOne({
      title: 'Legacy fix G',
      errorMessage: 'Legacy error',
      rootCause: 'Legacy cause',
      solution: 'Legacy solution',
      tags: ['', '   ', 42, 'mongodb'],
      environment: 'dev',
      severity: 'low',
      author: user2._id,
      createdAt: new Date('2025-07-01T00:00:00.000Z'),
    });

    const response = await getStats(authToken);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.success, true);

    const { data } = body;
    assert.deepEqual(data.overview, {
      totalUsers: 3,
      totalFixes: 7,
      totalUpvotes: 10,
      totalComments: 2,
    });

    assert.deepEqual(data.fixesBySeverity, [
      { severity: 'low', count: 3 },
      { severity: 'medium', count: 2 },
      { severity: 'high', count: 2 },
    ]);
    assert.deepEqual(data.fixesByEnvironment, [
      { environment: 'dev', count: 3 },
      { environment: 'staging', count: 2 },
      { environment: 'prod', count: 2 },
    ]);

    // Tag counts across the 7 fixes:
    // express: 3 (C, E, F)
    // mongodb: 2 (B, G), node: 2 (C, D), react: 2 (A, B) -> alphabetical tie-break: mongodb, node, react
    // alpha: 1 (D), beta: 1 (E), docker: 1 (E), zeta: 1 (F) -> alphabetical tie-break: alpha
    assert.equal(data.topTags.length, 5);
    assert.deepEqual(data.topTags, [
      { tag: 'express', count: 3 },
      { tag: 'mongodb', count: 2 },
      { tag: 'node', count: 2 },
      { tag: 'react', count: 2 },
      { tag: 'alpha', count: 1 },
    ]);

    // Top 5 fixes ranked by upvoteCount desc, createdAt desc, _id desc:
    // fixC (3), fixE (2, tieDate, higher _id), fixD (2, tieDate, lower _id), fixA (2, Jan 1), fixB (1)
    assert.equal(data.topFixes.length, 5);
    assert.deepEqual(
      data.topFixes.map((f) => ({ id: f._id, upvoteCount: f.upvoteCount })),
      [
        { id: fixC._id.toString(), upvoteCount: 3 },
        { id: fixE._id.toString(), upvoteCount: 2 },
        { id: fixD._id.toString(), upvoteCount: 2 },
        { id: data.topFixes[3]._id, upvoteCount: 2 },
        { id: data.topFixes[4]._id, upvoteCount: 1 },
      ],
    );
    for (const item of data.topFixes) {
      assert.deepEqual(Object.keys(item).sort(), ['_id', 'createdAt', 'severity', 'tags', 'title', 'upvoteCount']);
      assert.equal('upvotes' in item, false);
      assert.equal('author' in item, false);
      assert.equal('passwordHash' in item, false);
    }

    // Top 5 recent fixes sorted by createdAt desc, _id desc:
    // Legacy G (Jul 1), F (Jun 1), E (May 1, higher _id), D (May 1, lower _id), C (Feb 1)
    assert.equal(data.recentFixes.length, 5);
    assert.deepEqual(
      data.recentFixes.map((f) => f._id),
      [
        legacyInsert.insertedId.toString(),
        fixF._id.toString(),
        fixE._id.toString(),
        fixD._id.toString(),
        fixC._id.toString(),
      ],
    );
    for (const item of data.recentFixes) {
      assert.deepEqual(Object.keys(item).sort(), ['_id', 'createdAt', 'severity', 'tags', 'title']);
      assert.equal('upvotes' in item, false);
      assert.equal('author' in item, false);
      assert.equal('passwordHash' in item, false);
    }
  });

  await t.test('reflects newly created fix, upvote, and comment in live statistics', async () => {
    const createRes = await fetch(`${baseUrl}/api/fixes`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Freshly created stats fix',
        errorMessage: 'Live stats check',
        rootCause: 'Test cause',
        solution: 'Test solution',
        tags: ['express'],
        environment: 'dev',
        severity: 'high',
      }),
    });
    assert.equal(createRes.status, 201);
    const createdFixId = (await createRes.json()).data.fix._id;

    const upvoteRes = await fetch(`${baseUrl}/api/fixes/${createdFixId}/upvote`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(upvoteRes.status, 200);

    const commentRes = await fetch(`${baseUrl}/api/fixes/${createdFixId}/comments`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: 'Helpful fresh fix!' }),
    });
    assert.equal(commentRes.status, 201);

    const statsRes = await getStats(authToken);
    assert.equal(statsRes.status, 200);
    const { data } = await statsRes.json();

    assert.deepEqual(data.overview, {
      totalUsers: 3,
      totalFixes: 8,
      totalUpvotes: 11,
      totalComments: 3,
    });
    assert.equal(data.recentFixes[0]._id, createdFixId);
  });

  await t.test('health endpoint returns 200 with MongoDB connected', async () => {
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      success: true,
      data: { status: 'ok', database: 'connected' },
    });
  });
});
