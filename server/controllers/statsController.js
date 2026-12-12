const User = require('../models/User');
const Fix = require('../models/Fix');
const Comment = require('../models/Comment');

const severityOrder = ['low', 'medium', 'high'];
const environmentOrder = ['dev', 'staging', 'prod'];

function countByCategory(entries, categories, keyName) {
  const counts = new Map(entries.map((entry) => [entry._id, entry.count]));
  return categories.map((category) => ({
    [keyName]: category,
    count: counts.get(category) ?? 0,
  }));
}

async function getStats(req, res) {
  const [totalUsers, commentAggregation, fixAggregation] = await Promise.all([
    User.countDocuments(),
    Comment.aggregate([
      {
        $lookup: {
          from: Fix.collection.name,
          let: { fixId: '$fix' },
          pipeline: [
            { $match: { $expr: { $eq: ['$_id', '$$fixId'] } } },
            { $project: { _id: 1 } },
            { $limit: 1 },
          ],
          as: 'parentFix',
        },
      },
      { $match: { 'parentFix.0': { $exists: true } } },
      { $count: 'totalComments' },
    ]),
    Fix.aggregate([
      {
        $facet: {
          overview: [
            {
              $group: {
                _id: null,
                totalFixes: { $sum: 1 },
                totalUpvotes: {
                  $sum: { $size: { $ifNull: ['$upvotes', []] } },
                },
              },
            },
          ],
          bySeverity: [
            {
              $group: {
                _id: '$severity',
                count: { $sum: 1 },
              },
            },
          ],
          byEnvironment: [
            {
              $group: {
                _id: '$environment',
                count: { $sum: 1 },
              },
            },
          ],
          topTags: [
            { $unwind: '$tags' },
            {
              $project: {
                tag: {
                  $trim: {
                    input: {
                      $cond: [
                        { $eq: [{ $type: '$tags' }, 'string'] },
                        '$tags',
                        '',
                      ],
                    },
                  },
                },
              },
            },
            { $match: { tag: { $ne: '' } } },
            { $group: { _id: { fixId: '$_id', tag: '$tag' } } },
            { $group: { _id: '$_id.tag', count: { $sum: 1 } } },
            { $sort: { count: -1, _id: 1 } },
            { $limit: 5 },
            { $project: { _id: 0, tag: '$_id', count: 1 } },
          ],
          topFixes: [
            {
              $project: {
                title: 1,
                severity: 1,
                tags: { $ifNull: ['$tags', []] },
                upvoteCount: { $size: { $ifNull: ['$upvotes', []] } },
                createdAt: 1,
              },
            },
            { $sort: { upvoteCount: -1, createdAt: -1, _id: -1 } },
            { $limit: 5 },
          ],
          recentFixes: [
            { $sort: { createdAt: -1, _id: -1 } },
            { $limit: 5 },
            {
              $project: {
                title: 1,
                severity: 1,
                tags: { $ifNull: ['$tags', []] },
                createdAt: 1,
              },
            },
          ],
        },
      },
    ]),
  ]);

  const fixStats = fixAggregation[0] ?? {};
  const overviewStats = fixStats.overview?.[0] ?? {};

  return res.status(200).json({
    success: true,
    data: {
      overview: {
        totalUsers: totalUsers ?? 0,
        totalFixes: overviewStats.totalFixes ?? 0,
        totalUpvotes: overviewStats.totalUpvotes ?? 0,
        totalComments: commentAggregation[0]?.totalComments ?? 0,
      },
      fixesBySeverity: countByCategory(fixStats.bySeverity ?? [], severityOrder, 'severity'),
      fixesByEnvironment: countByCategory(fixStats.byEnvironment ?? [], environmentOrder, 'environment'),
      topTags: fixStats.topTags ?? [],
      topFixes: fixStats.topFixes ?? [],
      recentFixes: fixStats.recentFixes ?? [],
    },
  });
}

module.exports = { getStats };
