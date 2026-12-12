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
const Comment = require('../models/Comment');
const User = require('../models/User');

const runId = randomUUID();
const passwordHashPromise = bcrypt.hash('temporary-interaction-test-password', 4);

let users = [];
let tokens = [];
const createdFixIds = [];
const createdCommentIds = [];
let httpServer;
let baseUrl;

function authHeaders(token, hasJson = false) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (hasJson) headers['Content-Type'] = 'application/json';
  return headers;
}

async function request(method, route, { token, body } = {}) {
  return fetch(`${baseUrl}${route}`, {
    method,
    headers: authHeaders(token, body !== undefined),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

before(async () => {
  assert.ok(process.env.JWT_SECRET, 'JWT_SECRET must be configured for tests.');
  await connectDB();
  await Promise.all([User.init(), Fix.createIndexes(), Comment.createIndexes()]);

  const commentIndexes = await Comment.collection.indexes();
  assert.ok(
    commentIndexes.some((idx) => idx.key?.fix === 1 && idx.key?.createdAt === 1),
    'Comment collection must have chronological fix index.',
  );

  const passwordHash = await passwordHashPromise;
  users = await User.create([
    { name: 'Interaction Author', email: `interaction-a-${runId}@example.com`, passwordHash },
    { name: 'Interaction User Two', email: `interaction-b-${runId}@example.com`, passwordHash },
    { name: 'Interaction User Three', email: `interaction-c-${runId}@example.com`, passwordHash },
  ]);
  tokens = users.map((user) =>
    jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: '10m' }),
  );

  httpServer = app.listen(0);
  await new Promise((resolve) => httpServer.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
});

after(async () => {
  if (mongoose.connection.readyState === 1) {
    if (createdCommentIds.length) {
      await Comment.deleteMany({ _id: { $in: createdCommentIds } });
    }
    if (createdFixIds.length) {
      await Comment.deleteMany({ fix: { $in: createdFixIds } });
      await Fix.deleteMany({ _id: { $in: createdFixIds } });
    }
    if (users.length) {
      await User.deleteMany({ _id: { $in: users.map((u) => u._id) } });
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

test('Phase 5 upvotes, comments, lifecycle cleanup, and health endpoint', async (t) => {
  let primaryFix;
  let secondaryFix;
  let emptyFix;
  let deletableFix;

  await t.test('creates isolated test fixes', async () => {
    const fixtures = await Fix.create([
      {
        title: `Primary fix ${runId}`,
        errorMessage: 'Unhandled promise rejection in Express handler',
        rootCause: 'Missing async error handling',
        solution: 'Upgrade to Express 5 or pass errors to next()',
        tags: ['express', 'async'],
        environment: 'dev',
        severity: 'medium',
        author: users[0]._id,
      },
      {
        title: `Secondary fix ${runId}`,
        errorMessage: 'Cannot read properties of undefined',
        rootCause: 'Missing null guard',
        solution: 'Validate payload before access',
        tags: ['javascript'],
        environment: 'staging',
        severity: 'low',
        author: users[0]._id,
      },
      {
        title: `Empty comments fix ${runId}`,
        errorMessage: 'Port 5000 already in use',
        rootCause: 'Stale Node process running',
        solution: 'Stop stale process on port 5000',
        tags: ['node'],
        environment: 'dev',
        severity: 'low',
        author: users[0]._id,
      },
      {
        title: `Deletable fix ${runId}`,
        errorMessage: 'Temporary fix for deletion cleanup test',
        rootCause: 'Test cause',
        solution: 'Test solution',
        tags: ['cleanup'],
        environment: 'dev',
        severity: 'low',
        author: users[0]._id,
      },
    ]);

    [primaryFix, secondaryFix, emptyFix, deletableFix] = fixtures;
    createdFixIds.push(...fixtures.map((f) => f._id));
  });

  await t.test('upvote rejects unauthenticated, invalid ID, and nonexistent fix requests', async () => {
    assert.equal((await request('POST', `/api/fixes/${primaryFix._id}/upvote`)).status, 401);
    assert.equal((await request('POST', '/api/fixes/not-a-valid-id/upvote', { token: tokens[0] })).status, 400);
    const missingId = new mongoose.Types.ObjectId().toString();
    assert.equal((await request('POST', `/api/fixes/${missingId}/upvote`, { token: tokens[0] })).status, 404);
  });

  await t.test('upvote toggles cleanly, prevents duplicates, ignores client body userId, and persists in MongoDB', async () => {
    const first = await request('POST', `/api/fixes/${primaryFix._id}/upvote`, {
      token: tokens[0],
      body: { userId: users[1]._id.toString(), author: users[1]._id.toString() },
    });
    assert.equal(first.status, 200);
    const firstBody = await first.json();
    assert.deepEqual(firstBody, {
      success: true,
      data: {
        fixId: primaryFix._id.toString(),
        upvoteCount: 1,
        hasUpvoted: true,
      },
    });

    const persistedAfterFirst = await Fix.findById(primaryFix._id).lean();
    assert.deepEqual(
      persistedAfterFirst.upvotes.map((id) => id.toString()),
      [users[0]._id.toString()],
    );

    const second = await request('POST', `/api/fixes/${primaryFix._id}/upvote`, { token: tokens[0] });
    assert.equal(second.status, 200);
    assert.deepEqual(await second.json(), {
      success: true,
      data: {
        fixId: primaryFix._id.toString(),
        upvoteCount: 0,
        hasUpvoted: false,
      },
    });

    const persistedAfterToggleOff = await Fix.findById(primaryFix._id).lean();
    assert.equal(persistedAfterToggleOff.upvotes.length, 0);
  });

  await t.test('concurrent upvotes from different users and same user preserve all votes without duplicates', async () => {
    const multiUserResponses = await Promise.all([
      request('POST', `/api/fixes/${primaryFix._id}/upvote`, { token: tokens[0] }),
      request('POST', `/api/fixes/${primaryFix._id}/upvote`, { token: tokens[1] }),
      request('POST', `/api/fixes/${primaryFix._id}/upvote`, { token: tokens[2] }),
    ]);
    for (const res of multiUserResponses) {
      assert.equal(res.status, 200);
    }

    const afterMulti = await Fix.findById(primaryFix._id).lean();
    const multiVoterIds = afterMulti.upvotes.map((id) => id.toString()).sort();
    const expectedIds = users.map((u) => u._id.toString()).sort();
    assert.deepEqual(multiVoterIds, expectedIds);

    const sameUserResponses = await Promise.all([
      request('POST', `/api/fixes/${primaryFix._id}/upvote`, { token: tokens[0] }),
      request('POST', `/api/fixes/${primaryFix._id}/upvote`, { token: tokens[0] }),
    ]);
    for (const res of sameUserResponses) {
      assert.equal(res.status, 200);
    }

    const afterSameUser = await Fix.findById(primaryFix._id).lean();
    const finalVoterIds = afterSameUser.upvotes.map((id) => id.toString());
    assert.equal(new Set(finalVoterIds).size, finalVoterIds.length);
    assert.ok(finalVoterIds.includes(users[1]._id.toString()));
    assert.ok(finalVoterIds.includes(users[2]._id.toString()));
  });

  await t.test('comment endpoints reject unauthenticated, invalid ID, and nonexistent fix requests', async () => {
    assert.equal(
      (await request('POST', `/api/fixes/${primaryFix._id}/comments`, { body: { text: 'Hello' } })).status,
      401,
    );
    assert.equal((await request('GET', `/api/fixes/${primaryFix._id}/comments`)).status, 401);

    assert.equal(
      (await request('POST', '/api/fixes/bad-id/comments', { token: tokens[0], body: { text: 'Hello' } })).status,
      400,
    );
    assert.equal((await request('GET', '/api/fixes/bad-id/comments', { token: tokens[0] })).status, 400);

    const missingId = new mongoose.Types.ObjectId().toString();
    assert.equal(
      (await request('POST', `/api/fixes/${missingId}/comments`, { token: tokens[0], body: { text: 'Hello' } })).status,
      404,
    );
    assert.equal((await request('GET', `/api/fixes/${missingId}/comments`, { token: tokens[0] })).status, 404);
  });

  await t.test('createComment rejects missing, empty, whitespace, non-string, and >1000 char text with 400', async () => {
    const invalidPayloads = [
      {},
      { text: '' },
      { text: '    ' },
      { text: 12345 },
      { text: true },
      { text: ['not', 'a', 'string'] },
      { text: { nested: 'object' } },
      { text: null },
      { text: 'x'.repeat(1001) },
    ];

    for (const body of invalidPayloads) {
      const res = await request('POST', `/api/fixes/${primaryFix._id}/comments`, {
        token: tokens[0],
        body,
      });
      assert.equal(res.status, 400);
      assert.equal((await res.json()).success, false);
    }
  });

  await t.test('creates comments safely, ignores client-supplied user/fix, hides email/passwordHash, and persists', async () => {
    const res = await request('POST', `/api/fixes/${primaryFix._id}/comments`, {
      token: tokens[1],
      body: {
        text: '  This solution worked for my React application.  ',
        user: users[0]._id.toString(),
        fix: secondaryFix._id.toString(),
      },
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.success, true);

    const { comment } = body.data;
    createdCommentIds.push(comment._id);
    assert.equal(comment.text, 'This solution worked for my React application.');
    assert.equal(comment.fix, primaryFix._id.toString());
    assert.equal(comment.user._id, users[1]._id.toString());
    assert.equal(comment.user.name, users[1].name);
    assert.equal('email' in comment.user, false);
    assert.equal('passwordHash' in comment.user, false);

    const persisted = await Comment.findById(comment._id).lean();
    assert.ok(persisted);
    assert.equal(persisted.user.toString(), users[1]._id.toString());
    assert.equal(persisted.fix.toString(), primaryFix._id.toString());
  });

  await t.test('retrieves comments chronologically, isolates per fix, and returns empty array when none exist', async () => {
    const emptyRes = await request('GET', `/api/fixes/${emptyFix._id}/comments`, { token: tokens[0] });
    assert.equal(emptyRes.status, 200);
    assert.deepEqual(await emptyRes.json(), { success: true, data: { comments: [] } });

    const sharedTime = new Date('2025-06-01T00:00:00.000Z');
    const [olderComment, tieFirst, tieSecond, otherFixComment] = await Comment.create([
      {
        fix: secondaryFix._id,
        user: users[0]._id,
        text: 'First chronological comment',
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
      },
      {
        fix: secondaryFix._id,
        user: users[1]._id,
        text: 'Same timestamp comment A',
        createdAt: sharedTime,
      },
      {
        fix: secondaryFix._id,
        user: users[2]._id,
        text: 'Same timestamp comment B',
        createdAt: sharedTime,
      },
      {
        fix: primaryFix._id,
        user: users[0]._id,
        text: 'Comment belonging only to primary fix',
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
      },
    ]);
    createdCommentIds.push(olderComment._id, tieFirst._id, tieSecond._id, otherFixComment._id);

    const listRes = await request('GET', `/api/fixes/${secondaryFix._id}/comments`, { token: tokens[0] });
    assert.equal(listRes.status, 200);
    const { comments } = (await listRes.json()).data;

    assert.equal(comments.length, 3);
    assert.deepEqual(
      comments.map((c) => c._id),
      [olderComment._id.toString(), tieFirst._id.toString(), tieSecond._id.toString()],
    );
    for (const comment of comments) {
      assert.equal(comment.fix, secondaryFix._id.toString());
      assert.equal('email' in comment.user, false);
      assert.equal('passwordHash' in comment.user, false);
    }
  });

  await t.test('unauthorized fix deletion keeps comments; authorized deletion removes only target fix comments', async () => {
    const deleteTargetCommentRes = await request('POST', `/api/fixes/${deletableFix._id}/comments`, {
      token: tokens[1],
      body: { text: 'Comment on deletable fix' },
    });
    assert.equal(deleteTargetCommentRes.status, 201);
    const deletableCommentId = (await deleteTargetCommentRes.json()).data.comment._id;
    createdCommentIds.push(deletableCommentId);

    const unauthorizedDelete = await request('DELETE', `/api/fixes/${deletableFix._id}`, {
      token: tokens[1],
    });
    assert.equal(unauthorizedDelete.status, 403);
    assert.ok(await Fix.findById(deletableFix._id));
    assert.ok(await Comment.findById(deletableCommentId));

    const authorizedDelete = await request('DELETE', `/api/fixes/${deletableFix._id}`, {
      token: tokens[0],
    });
    assert.equal(authorizedDelete.status, 200);
    assert.equal(await Fix.findById(deletableFix._id), null);
    assert.equal(await Comment.findById(deletableCommentId), null);

    // Comments on unrelated fixes remain intact
    const unrelatedRemaining = await Comment.find({ fix: secondaryFix._id }).lean();
    assert.equal(unrelatedRemaining.length, 3);

    // Subsequent comment on deleted fix returns 404
    const postAfterDelete = await request('POST', `/api/fixes/${deletableFix._id}/comments`, {
      token: tokens[0],
      body: { text: 'Should fail with 404' },
    });
    assert.equal(postAfterDelete.status, 404);
  });

  await t.test('concurrent comment creation and fix deletion leaves zero orphaned comments', async () => {
    const raceFix = await Fix.create({
      title: `Race fix ${runId}`,
      errorMessage: 'Concurrent delete and comment race test',
      rootCause: 'Race condition test',
      solution: 'Recheck parent after insert',
      tags: ['concurrency'],
      environment: 'dev',
      severity: 'low',
      author: users[0]._id,
    });
    createdFixIds.push(raceFix._id);

    const [commentRes, deleteRes] = await Promise.all([
      request('POST', `/api/fixes/${raceFix._id}/comments`, {
        token: tokens[1],
        body: { text: 'Concurrent comment during delete' },
      }),
      request('DELETE', `/api/fixes/${raceFix._id}`, {
        token: tokens[0],
      }),
    ]);

    assert.equal(deleteRes.status, 200);
    assert.ok([201, 404].includes(commentRes.status));
    assert.equal(await Fix.findById(raceFix._id), null);
    assert.equal((await Comment.find({ fix: raceFix._id }).lean()).length, 0);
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
